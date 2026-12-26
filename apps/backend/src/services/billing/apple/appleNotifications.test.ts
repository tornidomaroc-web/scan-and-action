import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================================================
// WHAT CI CAN HOLD OF THE NOTIFICATION ROUTE WITHOUT A DATABASE.
// ============================================================================
// The mount on the real app, the switch, the verifier, and the pure rules. What
// a notification does to stored rows is proven only against Postgres, in
// appleNotifications.db.test.ts, which CI runs on a throwaway Postgres.
// ============================================================================

const h = vi.hoisted(() => {
  process.env.SUPABASE_URL ||= 'http://localhost/supabase-not-used-in-this-test';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'service-role-key-not-used-in-this-test';
  const state = { asked: 0 };
  // Any use of the database is counted, and fails.
  const prisma = new Proxy({}, { get: () => { state.asked++; throw new Error('no database in this test'); } });
  return { state, prisma, alert: vi.fn(async () => {}) };
});
vi.mock('../../../prismaClient', () => ({ prisma: h.prisma }));
vi.mock('../../discordAlert', () => ({ sendDiscordAlert: h.alert }));

import app from '../../../app';
import { createAppleNotificationHandler } from '../../../controllers/appleNotificationController';
import { createAppleTestAuthority, signNotification, transactionClaims } from '../../../testSupport/appleTestAuthority';
import { notificationEffect } from './notificationEffect';
import { isBlockedByRefund, refundCovering } from './refunds';
import { createAppleNotificationVerifier } from './verifyNotification';
import { AppleTransactionError } from './verifyTransaction';

const authority = createAppleTestAuthority();
const verify = createAppleNotificationVerifier([authority.root], false);

beforeEach(() => { h.state.asked = 0; h.alert.mockClear(); });

describe('the route on the real app', () => {
  let server: Server;
  let base: string;
  beforeAll(async () => {
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise((resolve) => server.close(resolve)));
  afterEach(() => { vi.unstubAllEnvs(); });

  // No Authorization header anywhere here: Apple sends none.
  const send = async (body: unknown, path = '/api/webhook/apple') => {
    const res = await fetch(base + path, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  const signedPayload = () => signNotification(authority, 'SUBSCRIBED', transactionClaims());

  for (const value of [undefined, '', 'false', '1']) {
    it(`APPLE_IAP_ENABLED=${JSON.stringify(value)}: 503, and the database is never asked`, async () => {
      vi.stubEnv('APPLE_IAP_ENABLED', value as any);
      expect(await send({ signedPayload: signedPayload() })).toMatchObject({ status: 503, body: { error: 'APPLE_IAP_DISABLED' } });
      expect(h.state.asked).toBe(0);
    });
  }
  it('switched on, it is reached with no sign-in, and trusts only Apple', async () => {
    vi.stubEnv('APPLE_IAP_ENABLED', 'true');
    expect(await send({ signedPayload: signedPayload() })).toEqual({
      status: 401, body: { error: 'APPLE_NOTIFICATION_INVALID', reason: 'verification_failure' },
    });
    expect(h.state.asked).toBe(0);
  });
  it('CONTROL: a neighbouring address does stop at authentication', async () => {
    const r = await send({}, '/api/webhook/apple-x');
    expect(r.status).toBe(401);
    expect(r.body.error).not.toBe('APPLE_NOTIFICATION_INVALID');
  });
  it('a body without a signed payload is 400', async () => {
    vi.stubEnv('APPLE_IAP_ENABLED', 'true');
    for (const bad of [{}, { signedPayload: '' }, { signedPayload: 5 }, { signedPayload: 'x'.repeat(200_001) }]) {
      expect((await send(bad)).status).toBe(400);
    }
  });
});

describe('the verifier', () => {
  const refusal = (payload: string) => verify(payload).then(() => 'accepted', (e: AppleTransactionError) => e.reason);

  it('accepts both environments and says which one signed', async () => {
    expect(await verify(signNotification(authority, 'DID_RENEW', transactionClaims()))).toMatchObject({ environment: 'PRODUCTION', effect: 'grant' });
    expect(await verify(signNotification(authority, 'DID_RENEW', transactionClaims({ environment: 'Sandbox' })))).toMatchObject({ environment: 'SANDBOX' });
  });
  it('refuses another app, another app id, and an environment it does not know', async () => {
    const t = transactionClaims();
    expect(await refusal(signNotification(authority, 'DID_RENEW', t))).toBe('accepted'); // CONTROL
    expect(await refusal(signNotification(authority, 'DID_RENEW', t, { data: { bundleId: 'com.example.other' } }))).toBe('invalid_app_identifier');
    expect(await refusal(signNotification(authority, 'DID_RENEW', t, { data: { appAppleId: 1 } }))).toBe('invalid_app_identifier');
    for (const environment of ['Xcode', 'LocalTesting']) {
      expect(await refusal(signNotification(authority, 'DID_RENEW', t, { data: { environment } }))).toBe('invalid_environment');
    }
  });
  it('refuses a genuine wrapper around a transaction of another app, environment or signer', async () => {
    const wrap = (inner: string) => signNotification(authority, 'DID_RENEW', transactionClaims(), { data: { signedTransactionInfo: inner } });
    expect(await refusal(wrap(authority.sign(transactionClaims({ bundleId: 'com.example.other' }))))).toBe('invalid_app_identifier');
    expect(await refusal(wrap(authority.sign(transactionClaims({ environment: 'Sandbox' }))))).toBe('invalid_environment');
    expect(await refusal(wrap(createAppleTestAuthority().sign(transactionClaims())))).toBe('verification_failure');
  });
  it('refuses text that is not signed data, and a payload with no notificationUUID', async () => {
    expect(await refusal('not.a.jws')).toBe('verification_failure');
    expect(await refusal(signNotification(authority, 'DID_RENEW', transactionClaims(), { notificationUUID: undefined }))).toBe('incomplete');
  });
  it('a type that changes nothing needs no transaction', async () => {
    expect(await verify(signNotification(authority, 'TEST', null))).toMatchObject({ type: 'TEST', effect: null, transaction: null });
  });
});

describe('the handler', () => {
  const run = async (reject: Error) => {
    const res: any = {};
    res.status = vi.fn().mockReturnValue(res);
    res.json = vi.fn().mockReturnValue(res);
    await (createAppleNotificationHandler(async () => { throw reject; }) as any)({ body: { signedPayload: 'x' } }, res, vi.fn());
    return [res.status.mock.calls[0][0], res.json.mock.calls[0][0].error];
  };
  it('Apple’s certificate service unreachable is 503, so that Apple sends it again; a bad signature is 401', async () => {
    expect(await run(new AppleTransactionError('unavailable', 'x'))).toEqual([503, 'APPLE_VERIFICATION_UNAVAILABLE']);
    expect(await run(new AppleTransactionError('invalid', 'x'))).toEqual([401, 'APPLE_NOTIFICATION_INVALID']);
  });
});

describe('the pure rules', () => {
  it('each type and its effect', () => {
    const effects = Object.fromEntries([
      'SUBSCRIBED', 'DID_RENEW', 'OFFER_REDEEMED', 'EXPIRED', 'GRACE_PERIOD_EXPIRED', 'REFUND', 'REVOKE',
      'REFUND_REVERSED', 'DID_FAIL_TO_RENEW', 'TEST', 'SOMETHING_NEW', 'constructor',
    ].map((type) => [type, notificationEffect(type)]));
    expect(effects).toEqual({
      SUBSCRIBED: 'grant', DID_RENEW: 'grant', OFFER_REDEEMED: 'grant', EXPIRED: 'end', GRACE_PERIOD_EXPIRED: 'end',
      REFUND: 'refund', REVOKE: 'refund', REFUND_REVERSED: 'reverse_refund', DID_FAIL_TO_RENEW: 'billing_failure',
      TEST: null, SOMETHING_NEW: null, constructor: null,
    });
  });
  it('only a transaction signed after the refund passes, and a reversal lifts it', () => {
    const at = (ms: number) => new Date(1_800_000_000_000 + ms);
    expect([at(-1), at(0), at(1)].map((d) => isBlockedByRefund(at(0), d))).toEqual([true, true, false]);
    expect(isBlockedByRefund(null, at(-1))).toBe(false);
    const refund = { refundedAt: at(0), reversedAt: null, periodEnd: at(100) };
    const covering = (...records: Parameters<typeof refundCovering>[0]) => refundCovering(records, at(100), 'PRODUCTION');
    expect(covering()).toBeNull();
    expect(covering({ ...refund, reversedAt: at(5) })).toBeNull();
    expect(covering({ ...refund, reversedAt: at(-5) })).toEqual(at(0)); // refunded again since
    expect(covering({ ...refund, refundedAt: null, reversedAt: at(5) })).toBeNull();
    // One reversed, one not; and the latest of two that stand.
    expect(covering(refund, { ...refund, refundedAt: at(3), reversedAt: at(5) })).toEqual(at(0));
    expect(covering({ ...refund, refundedAt: at(3) }, refund)).toEqual(at(3));
  });
  it('a refund covers its own period and earlier ones, never a later one', () => {
    const at = (ms: number) => new Date(1_800_000_000_000 + ms);
    const days = (n: number) => at(n * 24 * 60 * 60 * 1000);
    const refund = { refundedAt: at(0), reversedAt: null, periodEnd: days(0) };
    const covered = (end: Date, environment: 'PRODUCTION' | 'SANDBOX') => refundCovering([refund], end, environment) !== null;
    // Nearer than the shortest month it is taken for the grace period of the refunded one.
    expect([days(-30), days(0), days(16), days(28 - 1 / 24), days(31)].map((d) => covered(d, 'PRODUCTION'))).toEqual([true, true, true, false, false]);
    expect([days(0), at(1)].map((d) => covered(d, 'SANDBOX'))).toEqual([true, false]);
    // Without a date it cannot be told apart, so it covers.
    expect(refundCovering([{ ...refund, periodEnd: null }], days(31), 'PRODUCTION')).toEqual(at(0));
    expect(refundCovering([refund], null, 'PRODUCTION')).toEqual(at(0));
  });
});
