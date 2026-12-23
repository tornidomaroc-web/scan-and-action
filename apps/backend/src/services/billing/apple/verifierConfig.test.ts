import { beforeEach, describe, expect, it, vi } from 'vitest';

// How the PRODUCTION verifier is built, and what an outage at Apple becomes.
// The library is replaced here, so nothing in this file says a signature is good.

const lib = vi.hoisted(() => ({ built: [] as unknown[][], verify: vi.fn() }));
vi.mock('@apple/app-store-server-library', async (original) => ({
  ...(await original<typeof import('@apple/app-store-server-library')>()),
  SignedDataVerifier: class {
    constructor(...args: unknown[]) { lib.built.push(args); }
    verifyAndDecodeTransaction = lib.verify;
  },
}));

import { VerificationException, VerificationStatus } from '@apple/app-store-server-library';
import { createAppleTransactionHandler } from '../../../controllers/appleBillingController';
import { createAppleTestAuthority, transactionClaims } from '../../../testSupport/appleTestAuthority';
import { appleRootCertificate } from './appleRootCertificate';
import { verifyAppleTransaction } from './verifyTransaction';

// Only has to be decodable: the replaced library decides everything else.
const signed = createAppleTestAuthority().sign(transactionClaims());

beforeEach(() => { lib.verify.mockReset(); }); // braces: vitest calls a returned function as cleanup

async function post() {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  await (createAppleTransactionHandler(verifyAppleTransaction) as any)(
    { headers: {}, user: { id: 'u', organizationId: 'o' }, body: { signedTransaction: signed } }, res, vi.fn()
  );
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

describe('the production verifier', () => {
  it('trusts Apple’s root only, with online checks on, for this app, in two environments', async () => {
    lib.verify.mockRejectedValue(new VerificationException(VerificationStatus.VERIFICATION_FAILURE));
    await post();
    await post();
    expect(lib.built).toEqual([
      [[appleRootCertificate()], true, 'Production', 'com.scanaction.app', 6816574766],
      [[appleRootCertificate()], true, 'Sandbox', 'com.scanaction.app'],
    ]);
  });

  it('Apple’s status service unreachable is 503, to be retried, and never 401', async () => {
    lib.verify.mockRejectedValue(new VerificationException(VerificationStatus.RETRYABLE_VERIFICATION_FAILURE));
    expect(await post()).toEqual({ status: 503, body: { error: 'APPLE_VERIFICATION_UNAVAILABLE' } });
  });

  it('CONTROL: a refused certificate is 401 and says which refusal it was', async () => {
    lib.verify.mockRejectedValue(new VerificationException(VerificationStatus.INVALID_CERTIFICATE));
    expect(await post()).toEqual({ status: 401, body: { error: 'APPLE_TRANSACTION_INVALID', reason: 'invalid_certificate' } });
  });
});
