import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { randomUUID } from 'crypto';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================================================
// APP STORE BILLING AGAINST A REAL POSTGRES.
// ============================================================================
// The rules here are made of row locks, a partial unique index and a stored
// plan that another file reads. A mock would agree with whatever it was told,
// so these run on the real routes, the real scan charge and a real database.
//
// They are SKIPPED unless BILLING_TEST_DATABASE_URL is set, and refuse any host
// but this machine. CI sets it (ci.yml, backend job); what can be checked
// without a database is in appleBilling.test.ts. The variable is not TEST_DATABASE_URL
// on purpose: accountController.integration.test.ts empties every table of that
// database while it runs. To run these:
//
//   docker run -d --name sa-test-pg -e POSTGRES_HOST_AUTH_METHOD=trust \
//     -p 127.0.0.1:55432:5432 postgres:17-alpine
//   export BILLING_TEST_DATABASE_URL=postgresql://postgres@127.0.0.1:55432/postgres
//   DATABASE_URL=$BILLING_TEST_DATABASE_URL DIRECT_URL=$BILLING_TEST_DATABASE_URL npx prisma migrate deploy
//   npx vitest run src/services/billing/apple/appleBilling.db.test.ts
// ============================================================================

const h = vi.hoisted(() => {
  const url = process.env.BILLING_TEST_DATABASE_URL;
  if (url) {
    const { hostname, searchParams } = new URL(url);
    // Prisma lets a ?host= parameter override the host in front of it.
    if ((hostname !== '127.0.0.1' && hostname !== 'localhost') || searchParams.has('host')) {
      throw new Error('BILLING_TEST_DATABASE_URL must point at this machine; these tests write.');
    }
    // Set before prismaClient is imported, and over anything a .env supplied.
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
  }
  return { enabled: !!url, alert: vi.fn(async () => {}), charges: [] as Promise<unknown>[] };
});

vi.mock('../../discordAlert', () => ({ sendDiscordAlert: h.alert }));
vi.mock('../../storage/supabaseStorage', () => ({
  uploadToSupabase: vi.fn(async () => 'uploads/test.jpg'),
  downloadFromSupabase: vi.fn(),
}));
vi.mock('../../storage/getSignedFileUrl', () => ({ getSignedFileUrl: vi.fn() }));
// The extraction is replaced; the scan charge it ends in is the real one.
vi.mock('../../ingestion/ingestionService', async () => {
  const { PersistenceService } = await import('../../ingestion/persistence');
  const { prisma } = await import('../../../prismaClient');
  return {
    IngestionService: class {
      processUploadAsync(documentId: string, userId: string, organizationId: string) {
        const charge = new PersistenceService(prisma).updateDocumentWithExtraction(
          documentId, userId, organizationId, 'uploads/test.jpg', 'r.jpg',
          { documentType: 'RECEIPT', detectedLanguage: 'en', rawText: 'Coffee 4.00', overallConfidence: 0.9, facts: [], entities: [] } as any
        );
        h.charges.push(charge.then(() => 'charged', (e: Error) => e.message));
        return charge;
      }
    },
  };
});

import { prisma } from '../../../prismaClient';
import billingRoutes, { createBillingRouter } from '../../../routes/billingRoutes';
import documentRoutes from '../../../routes/documentRoutes';
import userRoutes from '../../../routes/userRoutes';
import { createAppleTestAuthority, transactionClaims } from '../../../testSupport/appleTestAuthority';
import { createAppleTransactionVerifier } from './verifyTransaction';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe.skipIf(!h.enabled)('App Store billing on Postgres', () => {
  const authority = createAppleTestAuthority();
  let server: Server;
  let base: string;

  interface Workspace { id: string; userId: string }

  async function workspace(over: Record<string, unknown> = {}): Promise<Workspace> {
    const id = randomUUID();
    const userId = randomUUID();
    await prisma.organization.create({ data: { id, name: 'Test', slug: id, ...over } as any });
    await prisma.user.create({ data: { id: userId, email: `${userId}@example.test` } as any });
    await prisma.membership.create({ data: { userId, organizationId: id, role: 'OWNER' } });
    return { id, userId };
  }

  const call = async (path: string, ws: Workspace, init: RequestInit = {}) => {
    const res = await fetch(base + path, {
      ...init,
      headers: { 'x-test-org': ws.id, 'x-test-user': ws.userId, ...(init.headers ?? {}) },
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  const post = (ws: Workspace, signedTransaction: unknown, trusted = true) =>
    call(trusted ? '/api/billing/apple/transaction' : '/apple-only/billing/apple/transaction', ws, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ signedTransaction }),
    });
  const me = (ws: Workspace) => call('/api/user/me', ws);
  const stats = (ws: Workspace) => call('/api/documents/stats', ws);
  const upload = (ws: Workspace) => {
    const form = new FormData();
    form.append('file', new Blob([Buffer.from('x')], { type: 'image/jpeg' }), 'r.jpg');
    return call('/api/documents/upload', ws, { method: 'POST', body: form });
  };
  const org = (ws: Workspace) => prisma.organization.findUniqueOrThrow({ where: { id: ws.id } });
  const appleRow = (ws: Workspace) =>
    prisma.subscription.findUnique({ where: { organizationId_source: { organizationId: ws.id, source: 'APP_STORE' } } });
  const sign = (ws: Workspace | string, over: Record<string, unknown> = {}) =>
    authority.sign(transactionClaims({ appAccountToken: typeof ws === 'string' ? ws : ws.id.toUpperCase(), ...over }));
  const counts = async () => ({
    organizations: await prisma.organization.count(),
    users: await prisma.user.count(),
    memberships: await prisma.membership.count(),
    subscriptions: await prisma.subscription.count(),
    webhookEvents: await prisma.webhookEvent.count(),
    documents: await prisma.document.count(),
  });

  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use((req: any, _res, next) => {
      req.user = { id: req.get('x-test-user'), email: 'x@example.test', organizationId: req.get('x-test-org') };
      next();
    });
    app.use('/api/billing', createBillingRouter(createAppleTransactionVerifier([authority.root], false)));
    // The router the server really mounts: Apple's root and nothing else.
    app.use('/apple-only/billing', billingRoutes);
    app.use('/api/user', userRoutes);
    app.use('/api/documents', documentRoutes);
    await new Promise<void>((resolve) => { server = app.listen(0, '127.0.0.1', () => resolve()); });
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise((resolve) => server?.close(resolve));
    await prisma.$disconnect();
  });
  beforeEach(() => {
    vi.stubEnv('APPLE_IAP_ENABLED', 'true');
    h.alert.mockClear();
    h.charges.length = 0;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('CONTROL 1: a test authority gets 401; the same transaction passes where that authority is trusted', async () => {
    const a = await workspace();
    const signed = sign(a);
    expect(await post(a, signed, false)).toEqual({ status: 401, body: { error: 'APPLE_TRANSACTION_INVALID', reason: 'verification_failure' } });
    expect(await appleRow(a)).toBeNull();
    expect(await post(a, signed)).toMatchObject({ status: 200, body: { plan: 'PRO', applied: true, environment: 'PRODUCTION' } });
    expect((await org(a)).plan).toBe('PRO');
  });

  it('CONTROL 2: A binds it, B gets 409 and stays FREE, A repeats and gets 200', async () => {
    const [a, b] = [await workspace(), await workspace()];
    const signed = sign(a);
    expect((await post(a, signed)).status).toBe(200);
    expect(await post(b, signed)).toMatchObject({ status: 409, body: { error: 'APPLE_SUBSCRIPTION_OWNED' } });
    expect((await org(b)).plan).toBe('FREE');
    expect(await appleRow(b)).toBeNull();
    expect((await post(a, signed)).status).toBe(200);
    expect((await org(a)).plan).toBe('PRO');
  });

  it('B is refused even before A ever posted it, by the token alone', async () => {
    const [a, b] = [await workspace(), await workspace()];
    expect((await post(b, sign(a))).status).toBe(409);
    expect((await org(b)).plan).toBe('FREE');
  });

  it('B is refused a subscription A holds even when the token names B', async () => {
    const [a, b] = [await workspace(), await workspace()];
    const id = String(Date.now()) + '01';
    expect((await post(a, sign(a, { originalTransactionId: id }))).status).toBe(200);
    expect((await post(b, sign(b, { originalTransactionId: id }))).status).toBe(409);
    expect((await org(b)).plan).toBe('FREE');
    expect(h.alert).toHaveBeenCalledTimes(1); // B paid: a person is told
  });

  it('a deleted workspace gives it up: the person’s new workspace can restore, once', async () => {
    const [old, fresh, other] = [await workspace(), await workspace(), await workspace()];
    const signed = sign(old);
    expect((await post(old, signed)).status).toBe(200);
    expect((await post(fresh, signed)).status).toBe(409); // CONTROL: while it lives, no
    await prisma.organization.delete({ where: { id: old.id } });
    expect((await post(fresh, signed)).status).toBe(200);
    expect((await org(fresh)).plan).toBe('PRO');
    expect((await post(other, signed)).status).toBe(409);
    expect((await org(other)).plan).toBe('FREE');
  });

  it('two workspaces racing for one orphaned subscription: exactly one wins', async () => {
    const racers = await Promise.all(Array.from({ length: 6 }, () => workspace()));
    const signed = sign(randomUUID());
    const statuses = (await Promise.all(racers.map((r) => post(r, signed)))).map((r) => r.status).sort();
    expect(statuses).toEqual([200, 409, 409, 409, 409, 409]);
    const plans = await Promise.all(racers.map(async (r) => (await org(r)).plan));
    expect(plans.filter((p) => p === 'PRO')).toHaveLength(1);
  });

  it('a purchase that names no workspace is refused and a person is told', async () => {
    const a = await workspace();
    expect((await post(a, sign(a, { appAccountToken: undefined }))).status).toBe(403);
    expect((await post(a, sign('not-a-uuid'))).status).toBe(403);
    expect(await appleRow(a)).toBeNull();
    expect(h.alert).toHaveBeenCalledTimes(2);
  });

  it('a repeated refusal alerts once', async () => {
    const a = await workspace();
    const signed = sign(a, { appAccountToken: undefined });
    for (let i = 0; i < 3; i++) expect((await post(a, signed)).status).toBe(403);
    expect(h.alert).toHaveBeenCalledTimes(1);
  });

  it('a renewal moves the stored end date, even when it was signed before the last post', async () => {
    const a = await workspace();
    const id = `${Date.now()}21`;
    const [first, second] = [Date.now() + DAY, Date.now() + 31 * DAY];
    await post(a, sign(a, { originalTransactionId: id, expiresDate: first }));
    expect((await appleRow(a))?.currentPeriodEnd?.getTime()).toBe(first);
    const renewal = sign(a, { originalTransactionId: id, expiresDate: second, signedDate: Date.now() - HOUR });
    expect((await post(a, renewal)).body).toMatchObject({ applied: true, plan: 'PRO' });
    expect(await appleRow(a)).toMatchObject({ externalId: id, currentPeriodEnd: new Date(second) });
    // The old period posted again does not take it back.
    expect((await post(a, sign(a, { originalTransactionId: id, expiresDate: first }))).body.applied).toBe(false);
    expect((await appleRow(a))?.currentPeriodEnd?.getTime()).toBe(second);
  });

  it('a second subscription signed long ago replaces a lapsed one, id and all', async () => {
    const a = await workspace();
    const [x, y] = [`${Date.now()}31`, `${Date.now()}32`];
    await post(a, sign(a, { originalTransactionId: x }));
    await prisma.subscription.updateMany({ where: { organizationId: a.id }, data: { currentPeriodEnd: new Date(Date.now() - 2 * DAY) } });
    expect((await me(a)).body.plan).toBe('FREE');
    expect((await post(a, sign(a, { originalTransactionId: y, signedDate: Date.now() - 40 * DAY }))).body).toMatchObject({ applied: true, plan: 'PRO' });
    expect((await appleRow(a))?.externalId).toBe(y);
  });

  it('Production keeps PRO for 24 hours after the signed end, then FREE, read back from the database', async () => {
    const end = new Date('2027-04-01T10:00:00.000Z');
    const ws = await workspace({ plan: 'PRO', scanCount: 10 });
    await prisma.subscription.create({
      data: { organizationId: ws.id, source: 'APP_STORE', status: 'ACTIVE', environment: 'PRODUCTION', externalId: randomUUID(), currentPeriodEnd: end },
    });
    vi.useFakeTimers({ toFake: ['Date'], now: end.getTime() + DAY - 1000 });
    expect((await me(ws)).body).toMatchObject({ plan: 'PRO', activeSources: ['APP_STORE'], hasActiveBilling: true });
    expect((await stats(ws)).body.plan).toBe('PRO');
    expect((await org(ws)).plan).toBe('PRO');
    vi.setSystemTime(end.getTime() + DAY + 1000);
    // Billing stays true: nobody has said the subscription ended.
    expect((await me(ws)).body).toMatchObject({ plan: 'FREE', activeSources: [], hasActiveBilling: true });
    expect((await org(ws)).plan).toBe('FREE');
    expect((await upload(ws)).status).toBe(403);
  });

  describe('CONTROL 3: the end of a Sandbox period', () => {
    const expiry = new Date('2027-03-01T10:00:00.000Z');
    const sandboxWorkspace = async () => {
      const ws = await workspace({ plan: 'PRO', scanCount: 10 });
      await prisma.subscription.create({
        data: {
          organizationId: ws.id, source: 'APP_STORE', status: 'ACTIVE', environment: 'SANDBOX',
          externalId: randomUUID(), currentPeriodEnd: expiry,
        },
      });
      return ws;
    };
    const clock = (ms: number) => vi.useFakeTimers({ toFake: ['Date'], now: expiry.getTime() + ms });

    it('1 s before: reads PRO and the next scan is charged', async () => {
      clock(-1000);
      const ws = await sandboxWorkspace();
      expect((await me(ws)).body).toMatchObject({ plan: 'PRO', hasActiveBilling: true, activeSources: ['APP_STORE'], scansUsed: 10 });
      expect((await stats(ws)).body.plan).toBe('PRO');
      expect((await upload(ws)).status).toBe(202);
      await vi.waitFor(() => expect(h.charges).toHaveLength(1));
      expect(await h.charges[0]).toBe('charged');
      expect(await org(ws)).toMatchObject({ plan: 'PRO', scanCount: 11 });
    });

    it('1 s after: /me reads FREE, corrects the stored plan, and the scan charge is refused', async () => {
      clock(1000);
      const ws = await sandboxWorkspace();
      expect((await me(ws)).body).toMatchObject({ plan: 'FREE', hasActiveBilling: false, activeSources: [], scansUsed: 10 });
      expect((await org(ws)).plan).toBe('FREE');
      // The charge itself, reached past the upload gate.
      const { IngestionService } = await import('../../ingestion/ingestionService');
      const doc = await prisma.document.create({
        data: {
          organizationId: ws.id, userId: ws.userId, fileUrl: 'u', originalFileName: 'r.jpg', documentType: 'UNKNOWN',
          detectedLanguage: 'en', rawText: '', normalizedText: '', overallConfidence: 0, status: 'PROCESSING',
        },
      });
      await expect((new (IngestionService as any)()).processUploadAsync(doc.id, ws.userId, ws.id)).rejects.toThrow('LIMIT_REACHED');
      expect((await org(ws)).scanCount).toBe(10);
    });

    it('1 s after: the dashboard alone corrects it', async () => {
      clock(1000);
      const ws = await sandboxWorkspace();
      expect((await stats(ws)).body.plan).toBe('FREE');
      expect((await org(ws)).plan).toBe('FREE');
    });

    it('1 s after: an upload alone is refused and corrects it', async () => {
      clock(1000);
      const ws = await sandboxWorkspace();
      expect(await upload(ws)).toMatchObject({ status: 403, body: { error: 'LIMIT_REACHED' } });
      expect(await org(ws)).toMatchObject({ plan: 'FREE', scanCount: 10 });
      expect(h.charges).toHaveLength(0);
    });

    it('it still ends with the switch off, and the override floor survives it', async () => {
      vi.stubEnv('APPLE_IAP_ENABLED', '');
      clock(1000);
      const ws = await sandboxWorkspace();
      const floored = await sandboxWorkspace();
      await prisma.organization.update({ where: { id: floored.id }, data: { planOverride: 'PRO' } });
      expect((await me(ws)).body.plan).toBe('FREE');
      expect((await me(floored)).body.plan).toBe('PRO');
      expect(await org(floored)).toMatchObject({ plan: 'PRO', planOverride: 'PRO' });
    });
  });

  it('a workspace whose stored plan nothing explains is left alone when no App Store row exists', async () => {
    const ws = await workspace({ plan: 'PRO' });
    expect((await me(ws)).body.plan).toBe('PRO');
    expect((await org(ws)).plan).toBe('PRO');
  });

  for (const value of [undefined, '', 'false', '0']) {
    it(`CONTROL 4: APPLE_IAP_ENABLED=${JSON.stringify(value)} answers 503 and writes nothing`, async () => {
      const a = await workspace();
      const signed = sign(a);
      const before = await counts();
      vi.stubEnv('APPLE_IAP_ENABLED', value as any);
      expect(await post(a, signed)).toMatchObject({ status: 503, body: { error: 'APPLE_IAP_DISABLED' } });
      expect(await counts()).toEqual(before);
      // The same count sees a write when the switch is on.
      vi.stubEnv('APPLE_IAP_ENABLED', 'true');
      expect((await post(a, signed)).status).toBe(200);
      expect(await counts()).toEqual({ ...before, subscriptions: before.subscriptions + 1 });
    });
  }

  it('Sandbox never overwrites a live Production row; Production replaces Sandbox', async () => {
    const live = await workspace();
    await post(live, sign(live, { originalTransactionId: `${Date.now()}11` }));
    const kept = await appleRow(live);
    expect((await post(live, sign(live, { environment: 'Sandbox', expiresDate: Date.now() + 90 * DAY }))).body).toMatchObject({ applied: false, plan: 'PRO' });
    expect(await appleRow(live)).toEqual(kept);

    // Signed EARLIER than the sandbox purchase it replaces.
    const tester = await workspace();
    await post(tester, sign(tester, { environment: 'Sandbox' }));
    const sandboxId = (await appleRow(tester))?.externalId;
    expect((await post(tester, sign(tester, { signedDate: Date.now() - HOUR }))).body.applied).toBe(true);
    const production = await appleRow(tester);
    expect(production?.environment).toBe('PRODUCTION');
    expect(production?.externalId).not.toBe(sandboxId);
  });

  it('a transaction signed before a refund cannot bring the plan back, nor through a sandbox purchase', async () => {
    const a = await workspace();
    const signed = sign(a);
    await post(a, signed);
    // What the notifications PR will write for a refund.
    await prisma.subscription.updateMany({
      where: { organizationId: a.id }, data: { status: 'INACTIVE', lastEventAt: new Date(Date.now() + 1000) },
    });
    await prisma.organization.update({ where: { id: a.id }, data: { plan: 'FREE' } });
    expect((await post(a, signed)).body).toMatchObject({ applied: false, plan: 'FREE' });
    expect((await post(a, sign(a, { environment: 'Sandbox' }))).body).toMatchObject({ applied: false, plan: 'FREE' });
    expect((await post(a, signed)).body).toMatchObject({ applied: false, plan: 'FREE' });
  });

  it('an ACTIVE Paddle workspace is accepted, with one alert per period and no personal data', async () => {
    const both = await workspace({ plan: 'PRO' });
    await prisma.subscription.create({ data: { organizationId: both.id, source: 'PADDLE', status: 'ACTIVE' } });
    const signed = sign(both);
    expect((await post(both, signed)).status).toBe(200);
    expect((await post(both, signed)).status).toBe(200);
    expect(h.alert).toHaveBeenCalledTimes(1);
    expect((h.alert.mock.calls as any)[0][1]).toEqual({ organization_id: both.id, environment: 'PRODUCTION' });
    expect((await me(both)).body.activeSources.sort()).toEqual(['APP_STORE', 'PADDLE']);

    const alone = await workspace();
    expect((await post(alone, sign(alone))).status).toBe(200);
    expect(h.alert).toHaveBeenCalledTimes(1); // CONTROL: no Paddle, no alert
  });

  it('CONTROL 6: the database itself refuses a second owner, and still lets two Paddle rows share an id', async () => {
    const [a, b] = [await workspace(), await workspace()];
    const row = (ws: Workspace, source: 'APP_STORE' | 'PADDLE') =>
      prisma.subscription.create({ data: { organizationId: ws.id, source, externalId: a.id, status: 'ACTIVE' } });
    await row(a, 'APP_STORE');
    await expect(row(b, 'APP_STORE')).rejects.toMatchObject({ code: 'P2002' });
    await row(a, 'PADDLE');
    await expect(row(b, 'PADDLE')).resolves.toBeTruthy();
  });

  it('a body without a signed transaction is 400', async () => {
    const a = await workspace();
    for (const bad of [undefined, '', 5, 'x'.repeat(20_001)]) expect((await post(a, bad)).status).toBe(400);
  });
});
