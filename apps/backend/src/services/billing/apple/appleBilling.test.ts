import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Prisma } from '@prisma/client';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================================================
// WHAT CI CAN HOLD OF THE APP STORE ROUTE WITHOUT A DATABASE.
// ============================================================================
// 1. The mount: the real app, the real authMiddleware, the real switch.
// 2. The owner rules, on a double that keeps rows and enforces nothing. The
//    lock, the unique index and the scan charge are proven only against
//    Postgres, in appleBilling.db.test.ts.
// ============================================================================

const h = vi.hoisted(() => {
  process.env.SUPABASE_URL ||= 'http://localhost/supabase-not-used-in-this-test';
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= 'service-role-key-not-used-in-this-test';
  const state = { orgs: new Map<string, any>(), subs: [] as any[], calls: 0, upsertError: null as unknown };
  const counted = (fn: (a: any) => unknown) => async (a: any) => { state.calls++; return fn(a); };
  const bySource = ({ organizationId, source }: any) =>
    state.subs.find((s) => s.organizationId === organizationId && s.source === source) ?? null;
  const db: any = {
    organization: {
      findUnique: counted(({ where, select }) => {
        const org = state.orgs.get(where.id);
        return org ? { ...org, ...(select?.subscriptions ? { subscriptions: state.subs.filter((s) => s.organizationId === where.id) } : {}) } : null;
      }),
      update: counted(({ where, data }) => Object.assign(state.orgs.get(where.id), data)),
    },
    subscription: {
      findFirst: counted(({ where }) => state.subs.find((s) => s.source === where.source && s.externalId === where.externalId) ?? null),
      findUnique: counted(({ where }) => bySource(where.organizationId_source)),
      upsert: counted(({ where, create, update }) => {
        if (state.upsertError) throw state.upsertError;
        const row = bySource(where.organizationId_source);
        return row ? Object.assign(row, update) : state.subs.push({ ...create });
      }),
    },
    $queryRaw: counted((sql) => (state.orgs.has(sql.values[0]) ? [{ id: sql.values[0] }] : [])),
    $transaction: async (cb: any) => cb(db),
  };
  return { state, db, alert: vi.fn(async () => {}) };
});
vi.mock('../../../prismaClient', () => ({ prisma: h.db }));
vi.mock('../../discordAlert', () => ({ sendDiscordAlert: h.alert }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { getUser: vi.fn(async () => ({ data: { user: null }, error: new Error('bad token') })) } }),
}));

import app from '../../../app';
import { createAppleTransactionHandler } from '../../../controllers/appleBillingController';
import { cacheAuthContext, clearAuthContextCache } from '../../../middleware/authContextCache';
import { createAppleTestAuthority, transactionClaims } from '../../../testSupport/appleTestAuthority';
import { createAppleTransactionVerifier } from './verifyTransaction';

const A = '11111111-1111-4111-8111-11111111111a';
const B = '22222222-2222-4222-8222-22222222222b';
const GONE = '33333333-3333-4333-8333-33333333333c';
const authority = createAppleTestAuthority();
const handler: any = createAppleTransactionHandler(createAppleTransactionVerifier([authority.root], false));
const sign = (token: unknown, over: object = {}) => authority.sign(transactionClaims({ appAccountToken: token, ...over }));

async function post(organizationId: string, signedTransaction: string) {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  const next = vi.fn();
  await handler({ headers: {}, user: { id: 'u', organizationId }, body: { signedTransaction } }, res, next);
  expect(next).not.toHaveBeenCalled();
  return { status: res.status.mock.calls[0][0], body: res.json.mock.calls[0][0] };
}

beforeEach(() => {
  h.state.orgs = new Map([A, B].map((id) => [id, { id, plan: 'FREE', planOverride: null }]));
  h.state.subs = [];
  h.state.calls = 0;
  h.state.upsertError = null;
  h.alert.mockClear();
});

describe('the route on the real app', () => {
  let server: Server;
  let url: string;
  beforeAll(async () => {
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/billing/apple/transaction`;
    cacheAuthContext('good-token', { id: 'u-1', email: 'u@example.test', organizationId: A });
  });
  afterAll(async () => {
    clearAuthContextCache();
    await new Promise((resolve) => server.close(resolve));
  });
  afterEach(() => { vi.unstubAllEnvs(); });

  const send = async (token?: string) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ signedTransaction: sign(A) }),
    });
    return { status: res.status, body: (await res.json()) as any };
  };

  for (const value of [undefined, '', 'false', '1']) {
    it(`signed in, APPLE_IAP_ENABLED=${JSON.stringify(value)}: 503, and the database is never asked`, async () => {
      vi.stubEnv('APPLE_IAP_ENABLED', value as any);
      expect(await send('good-token')).toMatchObject({ status: 503, body: { error: 'APPLE_IAP_DISABLED' } });
      expect(h.state.calls).toBe(0);
    });
  }
  it('CONTROL: switched on, the same request reaches the verifier, which trusts only Apple', async () => {
    vi.stubEnv('APPLE_IAP_ENABLED', 'true');
    expect(await send('good-token')).toMatchObject({ status: 401, body: { error: 'APPLE_TRANSACTION_INVALID' } });
  });
  it('without a token, or with a bad one, the request stops at authentication', async () => {
    vi.stubEnv('APPLE_IAP_ENABLED', 'true');
    for (const token of [undefined, 'bad']) {
      const r = await send(token);
      expect(r.status).toBe(401);
      expect(r.body.error).not.toBe('APPLE_TRANSACTION_INVALID');
    }
  });
});

describe('who may have a subscription', () => {
  it('A binds it with a token in capitals, B gets 409 and stays FREE, A repeats', async () => {
    const signed = sign(A.toUpperCase());
    expect(await post(A, signed)).toMatchObject({ status: 200, body: { plan: 'PRO', applied: true } });
    expect((await post(B, signed)).status).toBe(409);
    expect(h.state.orgs.get(B).plan).toBe('FREE');
    expect((await post(A, signed)).status).toBe(200);
  });
  it('B is refused before A ever posts it, and refused again if the index says another workspace won', async () => {
    expect((await post(B, sign(A))).status).toBe(409);
    h.state.upsertError = new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: 'x' });
    expect((await post(B, sign(GONE))).status).toBe(409);
  });
  it('a token whose workspace is gone lets the caller have it', async () => {
    expect((await post(B, sign(GONE))).status).toBe(200);
  });
  it('no token: 403, nothing stored', async () => {
    expect((await post(A, sign(undefined))).status).toBe(403);
    expect(h.state.subs).toEqual([]);
  });
  it('bought for B but held by A: 409, and one alert however often it is repeated', async () => {
    await post(A, sign(A, { originalTransactionId: '77' }));
    const forB = sign(B, { originalTransactionId: '77' });
    expect((await post(B, forB)).status).toBe(409);
    expect((await post(B, forB)).status).toBe(409);
    expect(h.alert).toHaveBeenCalledTimes(1);
  });
});

describe('what is stored', () => {
  it('a renewal moves the end date; Sandbox does not overwrite live Production', async () => {
    const end = Date.now() + 40 * 24 * 60 * 60 * 1000;
    await post(A, sign(A, { originalTransactionId: '88' }));
    await post(A, sign(A, { originalTransactionId: '88', expiresDate: end, signedDate: Date.now() - 60_000 }));
    expect(h.state.subs[0]).toMatchObject({ externalId: '88', environment: 'PRODUCTION', currentPeriodEnd: new Date(end) });
    expect((await post(A, sign(A, { environment: 'Sandbox', expiresDate: end + 1 }))).body.applied).toBe(false);
    expect(h.state.subs[0].environment).toBe('PRODUCTION');
  });
  it('an ACTIVE Paddle workspace is accepted and one alert names no person', async () => {
    h.state.subs.push({ organizationId: A, source: 'PADDLE', status: 'ACTIVE' });
    const signed = sign(A);
    expect((await post(A, signed)).status).toBe(200);
    expect((await post(A, signed)).status).toBe(200);
    expect(h.alert.mock.calls).toEqual([[expect.any(String), { organization_id: A, environment: 'PRODUCTION' }]]);
  });
});
