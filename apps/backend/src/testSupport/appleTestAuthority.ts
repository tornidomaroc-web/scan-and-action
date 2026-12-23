import { generateKeyPairSync, randomBytes, randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import { KEYUTIL, KJUR } from 'jsrsasign';
import { APPLE_APP_ID, APPLE_BUNDLE_ID, APPLE_PRO_MONTHLY_PRODUCT_ID } from '../services/billing/apple/products';

// ============================================================================
// A CERTIFICATE AUTHORITY FOR TESTS, SHAPED LIKE APPLE'S.
// ============================================================================
// Root -> intermediate -> leaf, on EC keys, with the two marker extensions the
// verifier insists on. It signs transactions the way the App Store does: ES256
// with the chain in the x5c header. Keys are made fresh in memory on every run,
// so no private key is committed.
//
// It lives under src/ for the reason paddleAdjustment.ts gives. jsrsasign and
// its types come with @apple/app-store-server-library, which depends on them.
// ============================================================================

const APPLE_LEAF_MARKER = '1.2.840.113635.100.6.11.1';
const APPLE_INTERMEDIATE_MARKER = '1.2.840.113635.100.6.2.1';

function ecKeyPair() {
  return generateKeyPairSync('ec', {
    namedCurve: 'P-256',
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}

function certificate(o: {
  subject: string;
  issuer: string;
  publicKey: string;
  issuerKey: string;
  ca: boolean;
  marker?: string;
}): Buffer {
  const ext: Array<Record<string, unknown>> = [{ extname: 'basicConstraints', critical: true, cA: o.ca }];
  if (o.marker) ext.push({ extname: o.marker, extn: '0500' });
  const cert = new (KJUR.asn1.x509 as any).Certificate({
    version: 3,
    serial: { hex: '01' + randomBytes(8).toString('hex') },
    issuer: { str: o.issuer },
    subject: { str: o.subject },
    notbefore: '20200101000000Z',
    notafter: '20450101000000Z',
    sbjpubkey: KEYUTIL.getKey(o.publicKey),
    ext,
    sigalg: 'SHA256withECDSA',
    cakey: KEYUTIL.getKey(o.issuerKey),
  });
  return Buffer.from(cert.getEncodedHex(), 'hex');
}

export interface AppleTestAuthority {
  root: Buffer;
  sign(claims: Record<string, unknown>): string;
}

/** `markers: false` builds a chain that is trusted but is not Apple-shaped. */
export function createAppleTestAuthority(options: { markers?: boolean } = {}): AppleTestAuthority {
  const markers = options.markers ?? true;
  const [root, intermediate, leaf] = [ecKeyPair(), ecKeyPair(), ecKeyPair()];
  const rootName = '/CN=Test Root/O=Test';
  const intermediateName = '/CN=Test Intermediate/O=Test';
  const rootCert = certificate({
    subject: rootName, issuer: rootName, publicKey: root.publicKey, issuerKey: root.privateKey, ca: true,
  });
  const intermediateCert = certificate({
    subject: intermediateName, issuer: rootName, publicKey: intermediate.publicKey, issuerKey: root.privateKey,
    ca: true, marker: markers ? APPLE_INTERMEDIATE_MARKER : undefined,
  });
  const leafCert = certificate({
    subject: '/CN=Test Leaf/O=Test', issuer: intermediateName, publicKey: leaf.publicKey,
    issuerKey: intermediate.privateKey, ca: false, marker: markers ? APPLE_LEAF_MARKER : undefined,
  });
  const x5c = [leafCert, intermediateCert, rootCert].map((c) => c.toString('base64'));
  return {
    root: rootCert,
    sign: (claims) =>
      jwt.sign(claims, leaf.privateKey, { algorithm: 'ES256', noTimestamp: true, header: { alg: 'ES256', x5c } }),
  };
}

/** A monthly transaction as the App Store describes one, live for 30 days. */
export function transactionClaims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const now = Date.now();
  const id = '2' + randomBytes(7).readUIntBE(0, 6).toString().padStart(15, '0');
  return {
    transactionId: id,
    originalTransactionId: id,
    bundleId: APPLE_BUNDLE_ID,
    productId: APPLE_PRO_MONTHLY_PRODUCT_ID,
    purchaseDate: now,
    originalPurchaseDate: now,
    expiresDate: now + 30 * 24 * 60 * 60 * 1000,
    quantity: 1,
    type: 'Auto-Renewable Subscription',
    inAppOwnershipType: 'PURCHASED',
    signedDate: now,
    environment: 'Production',
    ...overrides,
  };
}

/**
 * A notification as the App Store sends one: a signed payload around a signed
 * transaction and signed renewal info. `data` overrides fields of its data
 * object; Sandbox carries no appAppleId, as Apple documents.
 */
export function signNotification(
  authority: AppleTestAuthority,
  notificationType: string,
  transaction: Record<string, unknown> | null,
  over: { data?: Record<string, unknown>; renewal?: Record<string, unknown>; [claim: string]: unknown } = {}
): string {
  const { data, renewal, ...claims } = over;
  const environment = transaction?.environment ?? 'Production';
  const now = Date.now();
  return authority.sign({
    notificationType,
    notificationUUID: randomUUID(),
    version: '2.0',
    signedDate: now,
    data: {
      environment,
      bundleId: APPLE_BUNDLE_ID,
      ...(environment === 'Production' ? { appAppleId: APPLE_APP_ID } : {}),
      ...(transaction ? { signedTransactionInfo: authority.sign(transaction) } : {}),
      ...(renewal ? {
        signedRenewalInfo: authority.sign({
          originalTransactionId: transaction?.originalTransactionId, environment, signedDate: now, ...renewal,
        }),
      } : {}),
      ...data,
    },
    ...claims,
  });
}
