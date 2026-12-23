import type { BillingEnvironment } from '@prisma/client';
import {
  Environment,
  JWSTransactionDecodedPayload,
  SignedDataVerifier,
  Type,
  VerificationException,
  VerificationStatus,
} from '@apple/app-store-server-library';
import jwt from 'jsonwebtoken';
import { appStoreAccessEndsAt } from '../../entitlement/derivePlan';
import { appleRootCertificate } from './appleRootCertificate';
import { APPLE_APP_ID, APPLE_BUNDLE_ID, APPLE_PRO_PRODUCT_IDS } from './products';

/** A transaction Apple signed for this app, reduced to what billing needs. */
export interface VerifiedAppleTransaction {
  originalTransactionId: string;
  productId: string;
  environment: BillingEnvironment;
  /** Lowercase UUID, or null when the purchase carried none we can read. */
  appAccountToken: string | null;
  expiresAt: Date;
  signedAt: Date;
}

/**
 *   invalid      not signed by Apple for this app
 *   unavailable  Apple's certificate status service could not be asked; retry
 *   ineligible   genuine, and grants nothing; `reason` says why
 */
export class AppleTransactionError extends Error {
  constructor(
    public readonly kind: 'invalid' | 'unavailable' | 'ineligible',
    public readonly reason: string
  ) {
    super(`${kind}: ${reason}`);
    this.name = 'AppleTransactionError';
  }
}

/** Only a failure to reach Apple's certificate service is worth a retry. */
export function toVerificationError(error: unknown): AppleTransactionError {
  const status = error instanceof VerificationException ? error.status : undefined;
  if (status === VerificationStatus.RETRYABLE_VERIFICATION_FAILURE) {
    return new AppleTransactionError('unavailable', 'certificate_status_unreachable');
  }
  return new AppleTransactionError(
    'invalid',
    status === undefined ? 'unreadable' : VerificationStatus[status].toLowerCase()
  );
}

export type VerifyAppleTransaction = (signedTransaction: string, now?: Date) => Promise<VerifiedAppleTransaction>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * StoreKit returns the token in capitals and Postgres prints a uuid in lower
 * case, so both sides are lowered before they are compared.
 */
export function normalizeAccountToken(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const token = raw.trim().toLowerCase();
  return UUID.test(token) ? token : null;
}

/** The eligibility rules, applied to a payload whose signature is already proven. */
export function readVerifiedPayload(
  payload: JWSTransactionDecodedPayload,
  environment: BillingEnvironment,
  now: Date
): VerifiedAppleTransaction {
  const refuse = (reason: string): never => {
    throw new AppleTransactionError('ineligible', reason);
  };

  const { productId, originalTransactionId, expiresDate, signedDate } = payload;
  if (!productId || !APPLE_PRO_PRODUCT_IDS.has(productId)) return refuse('unknown_product');
  if (payload.type !== Type.AUTO_RENEWABLE_SUBSCRIPTION) return refuse('not_a_subscription');
  if (!originalTransactionId || !Number.isFinite(expiresDate) || !Number.isFinite(signedDate)) {
    return refuse('incomplete');
  }
  if (payload.revocationDate !== undefined) return refuse('revoked');
  if (payload.isUpgraded === true) return refuse('superseded');

  // One definition of "over" for the purchase and for the stored row.
  const expiresAt = new Date(expiresDate as number);
  if (now.getTime() >= appStoreAccessEndsAt(environment, expiresAt).getTime()) return refuse('expired');

  return {
    originalTransactionId,
    productId,
    environment,
    appAccountToken: normalizeAccountToken(payload.appAccountToken),
    expiresAt,
    signedAt: new Date(signedDate as number),
  };
}

export interface AppleVerifiers {
  production: SignedDataVerifier;
  sandbox: SignedDataVerifier;
}

/**
 * The library's verifiers for a set of trusted roots.
 *
 * `onlineChecks` asks Apple whether the signing certificates were revoked, and
 * judges their dates by today rather than by the date inside the payload. It is
 * on in production. A test authority publishes no such service, so tests turn
 * it off; the library reaches that step only after the chain has been proven.
 *
 * ONLY Production and Sandbox verifiers exist. The library skips the signature
 * for its Xcode and LocalTesting environments, so neither may ever be built.
 */
export function createAppleVerifiers(rootCertificates: Buffer[], onlineChecks: boolean): AppleVerifiers {
  return {
    production: new SignedDataVerifier(
      rootCertificates, onlineChecks, Environment.PRODUCTION, APPLE_BUNDLE_ID, APPLE_APP_ID
    ),
    sandbox: new SignedDataVerifier(rootCertificates, onlineChecks, Environment.SANDBOX, APPLE_BUNDLE_ID),
  };
}

let sharedVerifiers: AppleVerifiers | undefined;

/** The ones the server uses: Apple's root only, online checks on. */
export function appleVerifiers(): AppleVerifiers {
  sharedVerifiers ??= createAppleVerifiers([appleRootCertificate()], true);
  return sharedVerifiers;
}

export function createAppleTransactionVerifier(
  rootCertificates: Buffer[],
  onlineChecks: boolean
): VerifyAppleTransaction {
  return transactionVerifier(createAppleVerifiers(rootCertificates, onlineChecks));
}

function transactionVerifier({ production, sandbox }: AppleVerifiers): VerifyAppleTransaction {
  return async (signedTransaction, now = new Date()) => {
    // Unverified, and used only to pick which verifier to ask. That verifier
    // then insists that the SIGNED environment is its own.
    // jwt.decode throws on some malformed tokens, so it stays inside the try.
    let isSandbox = false;
    let payload: JWSTransactionDecodedPayload;
    try {
      const claimed = jwt.decode(signedTransaction) as { environment?: unknown } | null;
      isSandbox = claimed?.environment === Environment.SANDBOX;
      payload = await (isSandbox ? sandbox : production).verifyAndDecodeTransaction(signedTransaction);
    } catch (error) {
      throw toVerificationError(error);
    }
    return readVerifiedPayload(payload, isSandbox ? 'SANDBOX' : 'PRODUCTION', now);
  };
}

/** The production verifier. Built on first use, not on import. */
export const verifyAppleTransaction: VerifyAppleTransaction = (signedTransaction, now) =>
  transactionVerifier(appleVerifiers())(signedTransaction, now);
