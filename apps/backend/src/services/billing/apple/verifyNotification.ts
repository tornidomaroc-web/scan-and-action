import type { BillingEnvironment } from '@prisma/client';
import {
  Environment,
  JWSRenewalInfoDecodedPayload,
  JWSTransactionDecodedPayload,
  ResponseBodyV2DecodedPayload,
} from '@apple/app-store-server-library';
import jwt from 'jsonwebtoken';
import { NotificationEffect, notificationEffect } from './notificationEffect';
import { AppleTransactionError, appleVerifiers, AppleVerifiers, createAppleVerifiers, toVerificationError } from './verifyTransaction';

/** A notification Apple signed for this app. */
export interface VerifiedAppleNotification {
  uuid: string;
  type: string;
  subtype: string | null;
  environment: BillingEnvironment;
  /** When Apple signed the notification: the order of events is judged by it. */
  signedAt: Date;
  /** null for a type that changes nothing; then `transaction` is null too. */
  effect: NotificationEffect | null;
  transaction: JWSTransactionDecodedPayload | null;
  renewalInfo: JWSRenewalInfoDecodedPayload | null;
}

export type VerifyAppleNotification = (signedPayload: string) => Promise<VerifiedAppleNotification>;

/** Unverified, and used only to pick which verifier to ask. */
function claimsSandbox(signedPayload: string): boolean {
  const claimed = jwt.decode(signedPayload) as ResponseBodyV2DecodedPayload | null;
  const part = claimed?.data ?? claimed?.summary ?? claimed?.appData;
  if (part) return part.environment === Environment.SANDBOX;
  return claimed?.externalPurchaseToken?.externalPurchaseId?.startsWith('SANDBOX') === true;
}

function notificationVerifier({ production, sandbox }: AppleVerifiers): VerifyAppleNotification {
  return async (signedPayload) => {
    try {
      const isSandbox = claimsSandbox(signedPayload);
      const verifier = isSandbox ? sandbox : production;
      const payload = await verifier.verifyAndDecodeNotification(signedPayload);
      const { notificationUUID, notificationType, signedDate, data } = payload;
      if (!notificationUUID || !notificationType || !Number.isFinite(signedDate)) {
        throw new AppleTransactionError('invalid', 'incomplete');
      }
      // The inner parts are signed on their own and are checked on their own:
      // same root, same app, same environment.
      const effect = notificationEffect(notificationType);
      const transaction = effect && data?.signedTransactionInfo
        ? await verifier.verifyAndDecodeTransaction(data.signedTransactionInfo) : null;
      const renewalInfo = effect && data?.signedRenewalInfo
        ? await verifier.verifyAndDecodeRenewalInfo(data.signedRenewalInfo) : null;
      return {
        uuid: notificationUUID,
        type: notificationType,
        subtype: payload.subtype ?? null,
        environment: isSandbox ? 'SANDBOX' : 'PRODUCTION',
        signedAt: new Date(signedDate as number),
        effect,
        transaction,
        renewalInfo,
      };
    } catch (error) {
      if (error instanceof AppleTransactionError) throw error;
      throw toVerificationError(error);
    }
  };
}

/** For tests, which trust their own authority. See createAppleVerifiers for `onlineChecks`. */
export function createAppleNotificationVerifier(rootCertificates: Buffer[], onlineChecks: boolean): VerifyAppleNotification {
  return notificationVerifier(createAppleVerifiers(rootCertificates, onlineChecks));
}

/** The production verifier. It shares its certificate cache with verifyAppleTransaction. */
export const verifyAppleNotification: VerifyAppleNotification = (signedPayload) =>
  notificationVerifier(appleVerifiers())(signedPayload);
