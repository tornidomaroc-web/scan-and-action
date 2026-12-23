import { describe, expect, it } from 'vitest';
import { createAppleTestAuthority, transactionClaims } from '../../../testSupport/appleTestAuthority';
import { appleRootCertificate } from './appleRootCertificate';
import { APPLE_PRO_YEARLY_PRODUCT_ID } from './products';
import { createAppleTransactionVerifier, verifyAppleTransaction } from './verifyTransaction';

const authority = createAppleTestAuthority();
const trusting = createAppleTransactionVerifier([authority.root], false);
const NOW = new Date();
const HOUR = 60 * 60 * 1000;

const refusal = (kind: string, reason?: string) =>
  expect.objectContaining({ name: 'AppleTransactionError', kind, ...(reason ? { reason } : {}) });

describe('who signed it', () => {
  it('a test authority is refused by the production verifier, and passes when its root is trusted', async () => {
    const signed = authority.sign(transactionClaims());
    await expect(verifyAppleTransaction(signed)).rejects.toEqual(refusal('invalid', 'verification_failure'));
    await expect(createAppleTransactionVerifier([appleRootCertificate()], false)(signed)).rejects.toEqual(
      refusal('invalid', 'verification_failure')
    );
    await expect(trusting(signed)).resolves.toMatchObject({ environment: 'PRODUCTION' });
  });

  it('a payload changed after signing is refused', async () => {
    const [header, , signature] = authority.sign(transactionClaims()).split('.');
    const payload = Buffer.from(JSON.stringify(transactionClaims({ productId: APPLE_PRO_YEARLY_PRODUCT_ID }))).toString('base64url');
    await expect(trusting(`${header}.${payload}.${signature}`)).rejects.toEqual(refusal('invalid'));
  });

  it('an unsigned token (alg none) carrying a genuine chain is refused', async () => {
    const [header, payload] = authority.sign(transactionClaims()).split('.');
    const { x5c } = JSON.parse(Buffer.from(header, 'base64url').toString());
    const none = Buffer.from(JSON.stringify({ alg: 'none', x5c })).toString('base64url');
    await expect(trusting(`${none}.${payload}.`)).rejects.toEqual(refusal('invalid'));
  });

  it('a trusted chain without Apple’s marker extensions is refused', async () => {
    const plain = createAppleTestAuthority({ markers: false });
    const verify = createAppleTransactionVerifier([plain.root], false);
    await expect(verify(plain.sign(transactionClaims()))).rejects.toEqual(refusal('invalid', 'verification_failure'));
  });

  for (const environment of ['Xcode', 'LocalTesting', 'nonsense', undefined]) {
    it(`environment ${environment} is refused, signed or not`, async () => {
      const signed = authority.sign(transactionClaims({ environment }));
      await expect(trusting(signed)).rejects.toEqual(refusal('invalid'));
      await expect(trusting(signed.slice(0, signed.lastIndexOf('.') + 1) + 'AAAA')).rejects.toEqual(refusal('invalid'));
    });
  }

  it('another app’s transaction is refused', async () => {
    await expect(trusting(authority.sign(transactionClaims({ bundleId: 'com.example.other' })))).rejects.toEqual(
      refusal('invalid', 'invalid_app_identifier')
    );
  });

  // With typ JWT the decoder parses the payload itself, and throws on this one.
  const typedJunk = `${Buffer.from('{"alg":"ES256","typ":"JWT"}').toString('base64url')}.${Buffer.from('zz').toString('base64url')}.AAAA`;
  for (const junk of ['', 'x', 'a.b.c', '{}', '..', typedJunk]) {
    it(`junk ${JSON.stringify(junk)} is refused without crashing`, async () => {
      await expect(trusting(junk)).rejects.toEqual(refusal('invalid'));
    });
  }
});

describe('what it grants', () => {
  const cases: Array<[string, Record<string, unknown>, string]> = [
    ['a product we do not sell', { productId: 'com.scanaction.app.pro.lifetime' }, 'unknown_product'],
    ['a one-off purchase', { type: 'Non-Consumable' }, 'not_a_subscription'],
    ['no original transaction id', { originalTransactionId: undefined }, 'incomplete'],
    ['no end date', { expiresDate: undefined }, 'incomplete'],
    ['no signing date', { signedDate: undefined }, 'incomplete'],
    ['a refunded purchase', { revocationDate: NOW.getTime() }, 'revoked'],
    ['a purchase replaced by an upgrade', { isUpgraded: true }, 'superseded'],
  ];
  for (const [label, claims, reason] of cases) {
    it(`${label} is refused as ${reason}`, async () => {
      await expect(trusting(authority.sign(transactionClaims(claims)))).rejects.toEqual(refusal('ineligible', reason));
    });
  }

  it('Sandbox ends exactly at the signed expiry; Production 24 hours later', async () => {
    const at = (environment: string, msAgo: number) =>
      trusting(authority.sign(transactionClaims({ environment, expiresDate: NOW.getTime() - msAgo })), NOW);
    await expect(at('Sandbox', -1000)).resolves.toMatchObject({ environment: 'SANDBOX' });
    await expect(at('Sandbox', 0)).rejects.toEqual(refusal('ineligible', 'expired'));
    await expect(at('Production', 24 * HOUR - 1000)).resolves.toMatchObject({ environment: 'PRODUCTION' });
    await expect(at('Production', 24 * HOUR)).rejects.toEqual(refusal('ineligible', 'expired'));
  });

  it('the account token is lowered, and anything that is not a UUID reads as none', async () => {
    const token = '3F2504E0-4F89-41D3-9A0C-0305E82C3301';
    const read = async (appAccountToken: unknown) =>
      (await trusting(authority.sign(transactionClaims({ appAccountToken })))).appAccountToken;
    expect(await read(token)).toBe(token.toLowerCase());
    expect(await read(undefined)).toBeNull();
    expect(await read("x' OR 1=1")).toBeNull();
  });
});
