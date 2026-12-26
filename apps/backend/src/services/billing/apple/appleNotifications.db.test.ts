import type { AddressInfo } from 'net';
import type { Server } from 'http';
import { randomUUID } from 'crypto';
import express from 'express';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

// ============================================================================
// APP STORE SERVER NOTIFICATIONS AGAINST A REAL POSTGRES.
// ============================================================================
// Rollback, row locks and the refund that outlives its workspace are the
// database's work, so a mock could only agree. SKIPPED unless
// NOTIFICATIONS_TEST_DATABASE_URL is set, and refused for any host but this
// machine. The header of appleBilling.db.test.ts says how to start a scratch
// Postgres. Use a SECOND database in it: both files count whole tables, and
// vitest runs files at the same time. CI does the same (ci.yml, backend job).
// What can be checked without a database is in appleNotifications.test.ts.
// ============================================================================

const h = vi.hoisted(() => {
  const url = process.env.NOTIFICATIONS_TEST_DATABASE_URL;
  if (url) {
    const { hostname, searchParams } = new URL(url);
    if ((hostname !== '127.0.0.1' && hostname !== 'localhost') || searchParams.has('host')) {
      throw new Error('NOTIFICATIONS_TEST_DATABASE_URL must point at this machine; these tests write.');
    }
    process.env.DATABASE_URL = url;
    process.env.DIRECT_URL = url;
  }
  return { enabled: !!url, charges: [] as Promise<string>[], alert: vi.fn(async (..._args: unknown[]) => {}) };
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
import { requireAppleIapEnabled } from '../../../controllers/appleBillingController';
import { createAppleNotificationHandler } from '../../../controllers/appleNotificationController';
import { createBillingRouter } from '../../../routes/billingRoutes';
import documentRoutes from '../../../routes/documentRoutes';
import userRoutes from '../../../routes/userRoutes';
import { createAppleTestAuthority, signNotification, transactionClaims } from '../../../testSupport/appleTestAuthority';
import { createAppleNotificationVerifier, verifyAppleNotification } from './verifyNotification';
import { createAppleTransactionVerifier } from './verifyTransaction';

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

describe.skipIf(!h.enabled)('App Store Server Notifications on Postgres', () => {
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

  const send = async (path: string, init: RequestInit, ws?: Workspace) => {
    const res = await fetch(base + path, {
      ...init,
      headers: { ...(ws ? { 'x-test-org': ws.id, 'x-test-user': ws.userId } : {}), ...(init.headers ?? {}) },
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  const json = (body: unknown): RequestInit => ({
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  /** What Apple does: a post with no account behind it. */
  const deliver = (signedPayload: string, trusted = true) =>
    send(trusted ? '/api/webhook/apple' : '/apple-only/webhook', json({ signedPayload }));
  const notify = (type: string, transaction: Record<string, unknown> | null, over: Parameters<typeof signNotification>[3] = {}) =>
    deliver(signNotification(authority, type, transaction, over));
  /** What the app does: a signed-in post. */
  const post = (ws: Workspace, transaction: Record<string, unknown>) =>
    send('/api/billing/apple/transaction', json({ signedTransaction: authority.sign(transaction) }), ws);
  const upload = (ws: Workspace) => {
    const form = new FormData();
    form.append('file', new Blob([Buffer.from('x')], { type: 'image/jpeg' }), 'r.jpg');
    return send('/api/documents/upload', { method: 'POST', body: form }, ws);
  };
  const planOf = async (ws: Workspace) => (await prisma.organization.findUniqueOrThrow({ where: { id: ws.id } })).plan;
  const appleRow = (ws: Workspace) =>
    prisma.subscription.findUnique({ where: { organizationId_source: { organizationId: ws.id, source: 'APP_STORE' } } });
  const refundOf = (t: Record<string, unknown>) =>
    prisma.appStoreRefund.findFirst({ where: { originalTransactionId: t.originalTransactionId as string } });
  const eventRow = (uuid: string) => prisma.webhookEvent.findUnique({ where: { id: `appstore:${uuid}` } });
  const bought = (ws: Workspace | string | undefined, over: Record<string, unknown> = {}) =>
    transactionClaims({ appAccountToken: typeof ws === 'object' ? ws.id.toUpperCase() : ws, ...over });
  /** The same subscription, one period on. */
  const renewed = (t: Record<string, unknown>, over: Record<string, unknown> = {}) => ({
    ...t, transactionId: `${t.transactionId}9`, expiresDate: (t.expiresDate as number) + 30 * DAY, signedDate: Date.now(), ...over,
  });
  /** Store a row as if it had been bought and judged earlier. */
  const stored = (ws: Workspace, t: Record<string, unknown>, over: Record<string, unknown> = {}) =>
    prisma.subscription.create({
      data: {
        organizationId: ws.id, source: 'APP_STORE', status: 'ACTIVE', environment: 'PRODUCTION',
        externalId: t.originalTransactionId as string, currentPeriodEnd: new Date(t.expiresDate as number),
        lastEventAt: new Date(t.signedDate as number), ...over,
      } as any,
    });
  const refunded = (t: Record<string, unknown>, at = Date.now()) => ({ ...t, revocationDate: at, revocationReason: 0, signedDate: at });
  const counts = async () => ({
    organizations: await prisma.organization.count(),
    subscriptions: await prisma.subscription.count(),
    webhookEvents: await prisma.webhookEvent.count(),
    refunds: await prisma.appStoreRefund.count(),
  });

  beforeAll(async () => {
    const app = express();
    const body = express.json({ limit: '256kb' });
    app.post('/api/webhook/apple', requireAppleIapEnabled, body,
      createAppleNotificationHandler(createAppleNotificationVerifier([authority.root], false)));
    // The verifier the server really uses: Apple's root and nothing else.
    app.post('/apple-only/webhook', requireAppleIapEnabled, body, createAppleNotificationHandler(verifyAppleNotification));
    app.use(express.json());
    app.use((req: any, _res, next) => {
      req.user = { id: req.get('x-test-user'), email: 'x@example.test', organizationId: req.get('x-test-org') };
      next();
    });
    app.use('/api/billing', createBillingRouter(createAppleTransactionVerifier([authority.root], false)));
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
  afterEach(() => { vi.unstubAllEnvs(); });

  it('CONTROL 1: a payload signed by a test authority gets 401; trusting that authority makes it 200', async () => {
    const a = await workspace();
    const payload = signNotification(authority, 'SUBSCRIBED', bought(a));
    const before = await counts();
    expect(await deliver(payload, false)).toEqual({
      status: 401, body: { error: 'APPLE_NOTIFICATION_INVALID', reason: 'verification_failure' },
    });
    expect(await counts()).toEqual(before);
    expect(await deliver(payload)).toEqual({ status: 200, body: { outcome: 'applied' } });
    expect(await planOf(a)).toBe('PRO');
  });

  describe('CONTROL 2: one notificationUUID, one write', () => {
    it('the second delivery touches nothing', async () => {
      const a = await workspace();
      const payload = signNotification(authority, 'SUBSCRIBED', bought(a));
      expect((await deliver(payload)).body.outcome).toBe('applied');
      const first = await appleRow(a);
      expect(await deliver(payload)).toEqual({ status: 200, body: { outcome: 'duplicate' } });
      expect(await appleRow(a)).toEqual(first); // updatedAt included
    });
    it('six deliveries at the same moment: one is applied', async () => {
      const a = await workspace();
      const payload = signNotification(authority, 'SUBSCRIBED', bought(a));
      const outcomes = (await Promise.all(Array.from({ length: 6 }, () => deliver(payload)))).map((r) => r.body.outcome);
      expect(outcomes.sort()).toEqual(['applied', ...Array(5).fill('duplicate')]);
    });
  });

  describe('CONTROL 3: a refund', () => {
    it('makes the next scan read FREE', async () => {
      const a = await workspace({ scanCount: 10 });
      const t = bought(a);
      expect((await notify('SUBSCRIBED', t)).body.outcome).toBe('applied');
      expect((await upload(a)).status).toBe(202); // CONTROL: while paid, it scans
      expect((await notify('REFUND', refunded(t))).body.outcome).toBe('applied');
      expect(await upload(a)).toMatchObject({ status: 403, body: { error: 'LIMIT_REACHED' } });
      expect(await planOf(a)).toBe('FREE');
      expect((await send('/api/user/me', {}, a)).body).toMatchObject({ plan: 'FREE', hasActiveBilling: false });
    });

    it('outlives the workspace: delete it, sign up again, post the old transaction, refused', async () => {
      const old = await workspace();
      const t = bought(old);
      await post(old, t);
      await notify('REFUND', refunded(t));
      await prisma.organization.delete({ where: { id: old.id } });
      const fresh = await workspace();
      expect(await post(fresh, t)).toEqual({ status: 422, body: { error: 'APPLE_TRANSACTION_NOT_ELIGIBLE', reason: 'refunded' } });
      expect(await planOf(fresh)).toBe('FREE');
      expect(await appleRow(fresh)).toBeNull();
      // A late copy of the purchase notice, signed before the refund, is no way round it.
      expect((await notify('SUBSCRIBED', { ...t, appAccountToken: fresh.id })).body.outcome).toBe('unchanged');
      expect(await planOf(fresh)).toBe('FREE');
      // It is the record that refuses: without it the same post grants PRO.
      await prisma.appStoreRefund.deleteMany({ where: { originalTransactionId: t.originalTransactionId as string } });
      expect(await post(fresh, t)).toMatchObject({ status: 200, body: { plan: 'PRO' } });
    });

    it('is remembered when it arrives after the workspace is gone', async () => {
      const old = await workspace();
      const t = bought(old);
      await post(old, t);
      await prisma.organization.delete({ where: { id: old.id } });
      expect((await notify('REFUND', refunded(t))).body.outcome).toBe('unchanged');
      expect((await post(await workspace(), t)).status).toBe(422);
    });

    it('leaves a workspace with ACTIVE Paddle, or an override, on PRO', async () => {
      const paddle = await workspace();
      await prisma.subscription.create({ data: { organizationId: paddle.id, source: 'PADDLE', status: 'ACTIVE' } });
      const floored = await workspace({ planOverride: 'PRO' });
      for (const ws of [paddle, floored]) {
        const t = bought(ws);
        await post(ws, t);
        expect((await notify('REFUND', refunded(t))).body.outcome).toBe('applied');
        expect((await appleRow(ws))?.status).toBe('INACTIVE');
        expect(await planOf(ws)).toBe('PRO');
      }
    });

    it('a refund and the restore of the same purchase, at the same moment, never leave PRO', async () => {
      for (let i = 0; i < 8; i++) {
        const t = bought(randomUUID()); // its workspace is gone
        const fresh = await workspace();
        await Promise.all([post(fresh, t), notify('REFUND', refunded(t))]);
        expect(await planOf(fresh)).toBe('FREE');
      }
    });
  });

  describe('a refund of an earlier period', () => {
    /** Period one ended an hour ago, was renewed, and period two is running and stored. */
    const twoPeriods = async (over: Record<string, unknown> = {}) => {
      const a = await workspace({ scanCount: 10, ...over });
      const first = bought(a, { expiresDate: Date.now() - HOUR, signedDate: Date.now() - 30 * DAY });
      await stored(a, first);
      const second = renewed(first, { signedDate: Date.now() - 30 * MINUTE });
      expect((await notify('DID_RENEW', second)).body.outcome).toBe('applied');
      return { a, first, second };
    };

    for (const type of ['REFUND', 'REVOKE']) {
      it(`${type}: the running period stays until its signed end, and the next scan is charged as PRO`, async () => {
        const { a, first, second } = await twoPeriods();
        const row = await appleRow(a);
        expect(await notify(type, refunded(first))).toEqual({ status: 200, body: { outcome: 'unchanged' } });
        expect(await appleRow(a)).toEqual(row);
        expect(row).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(second.expiresDate) });
        expect(h.alert).not.toHaveBeenCalled();
        // Ten scans are used, so on FREE this upload would be refused.
        expect((await upload(a)).status).toBe(202);
        await vi.waitFor(() => expect(h.charges).toHaveLength(1));
        expect(await h.charges[0]).toBe('charged');
        expect(await prisma.organization.findUnique({ where: { id: a.id } })).toMatchObject({ plan: 'PRO', scanCount: 11 });
        // Recorded, so the refunded period is refused here too.
        expect(await refundOf(first)).toMatchObject({ transactionId: first.transactionId, refundedAt: expect.any(Date), periodEnd: new Date(first.expiresDate as number) });
        expect(await post(a, first)).toEqual({ status: 422, body: { error: 'APPLE_TRANSACTION_NOT_ELIGIBLE', reason: 'refunded' } });
        // And the signed end still ends it.
        await prisma.subscription.updateMany({ where: { organizationId: a.id }, data: { currentPeriodEnd: new Date(Date.now() - 2 * DAY) } });
        expect((await send('/api/user/me', {}, a)).body.plan).toBe('FREE');
      });
    }
    it('after account deletion the refunded period is refused, and the running one can be restored', async () => {
      const { a, first, second } = await twoPeriods();
      await notify('REFUND', refunded(first));
      await prisma.organization.delete({ where: { id: a.id } });
      const fresh = await workspace();
      expect(await post(fresh, first)).toMatchObject({ status: 422, body: { reason: 'refunded' } });
      expect(await planOf(fresh)).toBe('FREE');
      expect(await post(fresh, second)).toMatchObject({ status: 200, body: { plan: 'PRO', applied: true } });
    });
    it('that arrives before the renewal notice: the renewal still gives Pro', async () => {
      const a = await workspace({ plan: 'PRO' });
      const first = bought(a, { expiresDate: Date.now() - HOUR, signedDate: Date.now() - 30 * DAY });
      await stored(a, first);
      expect((await notify('REFUND', refunded(first))).body.outcome).toBe('applied');
      expect(await planOf(a)).toBe('FREE'); // CONTROL: the only period known here was refunded
      expect((await notify('DID_RENEW', renewed(first, { signedDate: Date.now() - 30 * MINUTE }))).body.outcome).toBe('applied');
      expect(await planOf(a)).toBe('PRO');
      expect(h.alert).not.toHaveBeenCalled();
    });
    it('then a refund of the running one: that ends it, and neither copy grants again', async () => {
      const { a, first, second } = await twoPeriods();
      await notify('REFUND', refunded(first));
      expect((await notify('REFUND', refunded(second))).body.outcome).toBe('applied');
      expect(await planOf(a)).toBe('FREE');
      expect((await post(a, first)).status).toBe(422);
      expect((await post(a, second)).status).toBe(422);
    });
    it('a refund during the grace period ends it, and its reversal gives the grace period back', async () => {
      const a = await workspace({ plan: 'PRO' });
      const t = bought(a, { expiresDate: Date.now() - DAY, signedDate: Date.now() - 31 * DAY });
      const older = { ...t, transactionId: `${t.transactionId}0`, expiresDate: Date.now() - 31 * DAY };
      const grace = Date.now() + 15 * DAY;
      const renewal = { gracePeriodExpiresDate: grace };
      await stored(a, t);
      await notify('DID_FAIL_TO_RENEW', t, { subtype: 'GRACE_PERIOD', renewal });
      expect((await notify('REFUND', refunded(older))).body.outcome).toBe('unchanged');
      expect(await planOf(a)).toBe('PRO');
      expect((await notify('REFUND', refunded(t))).body.outcome).toBe('applied');
      expect(await planOf(a)).toBe('FREE');
      await notify('REFUND_REVERSED', { ...older, signedDate: Date.now() });
      expect(await planOf(a)).toBe('FREE'); // the other refund stands
      expect((await notify('REFUND_REVERSED', { ...t, signedDate: Date.now() })).body.outcome).toBe('applied');
      expect(await appleRow(a)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(grace) });
    });
    for (const first of ['the refund', 'the new purchase']) {
      it(`refunded and bought again days later, ${first} delivered first: Pro`, async () => {
        const a = await workspace();
        const t = bought(a, { expiresDate: Date.now() + 25 * DAY, signedDate: Date.now() - 5 * DAY });
        await post(a, t);
        const at = Date.now() - DAY;
        const again = renewed(t, { expiresDate: Date.now() + 30 * DAY });
        const steps = [() => notify('REFUND', refunded(t, at), { signedDate: at }), () => notify('SUBSCRIBED', again, { subtype: 'RESUBSCRIBE' })];
        for (const step of first === 'the refund' ? steps : steps.reverse()) await step();
        expect(await appleRow(a)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(again.expiresDate) });
        expect(await planOf(a)).toBe('PRO');
      });
    }
    it('a period extended after its refund was reversed, then refunded again: that ends it too', async () => {
      const ago = (minutes: number) => Date.now() - minutes * MINUTE;
      const a = await workspace();
      const t = bought(a, { expiresDate: Date.now() + 5 * DAY, signedDate: ago(60) });
      await post(a, t);
      await notify('REFUND', refunded(t, ago(50)), { signedDate: ago(50) });
      await notify('REFUND_REVERSED', { ...t, signedDate: ago(40) }, { signedDate: ago(40) });
      const extended = { ...t, expiresDate: Date.now() + 65 * DAY, signedDate: ago(30) };
      await post(a, extended);
      expect(await planOf(a)).toBe('PRO'); // CONTROL
      expect((await notify('REFUND', refunded(extended))).body.outcome).toBe('applied');
      expect(await planOf(a)).toBe('FREE');
      expect((await post(a, extended)).status).toBe(422);
    });
    it('in Sandbox, where a month lasts minutes, the running period stays as well', async () => {
      const a = await workspace();
      const first = { ...bought(a, { expiresDate: Date.now() - MINUTE, signedDate: Date.now() - 6 * MINUTE }), environment: 'Sandbox' };
      await stored(a, first, { environment: 'SANDBOX' });
      const second = renewed(first, { expiresDate: Date.now() + 4 * MINUTE });
      await notify('DID_RENEW', second);
      expect((await notify('REFUND', refunded(first))).body.outcome).toBe('unchanged');
      expect(await planOf(a)).toBe('PRO');
      expect((await notify('REFUND', refunded(second))).body.outcome).toBe('applied'); // CONTROL
      expect(await planOf(a)).toBe('FREE');
    });
  });

  describe('CONTROL 4: what each type does to the row', () => {
    for (const type of ['SUBSCRIBED', 'OFFER_REDEEMED']) {
      it(`${type}: active until the signed expiry, for a purchase the app never reported`, async () => {
        const a = await workspace();
        const t = bought(a);
        expect((await notify(type, t)).body.outcome).toBe('applied');
        expect(await appleRow(a)).toMatchObject({
          status: 'ACTIVE', environment: 'PRODUCTION', externalId: t.originalTransactionId, currentPeriodEnd: new Date(t.expiresDate as number),
        });
        expect(await planOf(a)).toBe('PRO');
      });
    }
    it('DID_RENEW: the new signed expiry is stored', async () => {
      const a = await workspace();
      const t = bought(a);
      await post(a, t);
      const next = renewed(t);
      expect((await notify('DID_RENEW', next)).body.outcome).toBe('applied');
      expect(await appleRow(a)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(next.expiresDate) });
    });
    for (const type of ['EXPIRED', 'GRACE_PERIOD_EXPIRED']) {
      it(`${type}: inactive at once, inside the 24 hours the clock would still allow`, async () => {
        const a = await workspace({ plan: 'PRO' });
        const t = bought(a, { expiresDate: Date.now() - MINUTE, signedDate: Date.now() - 30 * DAY });
        await stored(a, t);
        expect((await send('/api/user/me', {}, a)).body.plan).toBe('PRO'); // CONTROL
        expect((await notify(type, t)).body.outcome).toBe('applied');
        expect((await appleRow(a))?.status).toBe('INACTIVE');
        expect(await planOf(a)).toBe('FREE');
      });
    }
    for (const type of ['REFUND', 'REVOKE']) {
      it(`${type}: inactive, and remembered`, async () => {
        const a = await workspace();
        const t = bought(a);
        await post(a, t);
        expect((await notify(type, refunded(t))).body.outcome).toBe('applied');
        expect((await appleRow(a))?.status).toBe('INACTIVE');
        expect(await planOf(a)).toBe('FREE');
        expect(await refundOf(t)).toMatchObject({ refundedAt: expect.any(Date), reversedAt: null });
      });
    }
    it('REFUND_REVERSED: active again, even if the copy inside still carries the revocation date', async () => {
      const a = await workspace();
      const t = bought(a);
      await post(a, t);
      await notify('REFUND', refunded(t));
      expect(await planOf(a)).toBe('FREE');
      const back = { ...refunded(t), signedDate: Date.now() };
      expect((await notify('REFUND_REVERSED', back)).body.outcome).toBe('applied');
      expect(await appleRow(a)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(t.expiresDate as number) });
      expect(await planOf(a)).toBe('PRO');
    });
    it('REFUND_REVERSED for a period already over does not bring it back', async () => {
      const a = await workspace();
      const t = bought(a, { expiresDate: Date.now() - 2 * DAY });
      await stored(a, t, { status: 'INACTIVE' });
      expect((await notify('REFUND_REVERSED', t)).body.outcome).toBe('unchanged');
      expect(await planOf(a)).toBe('FREE');
    });
    it('DID_FAIL_TO_RENEW with a grace period: active until the grace ends, then lapsed', async () => {
      const a = await workspace({ plan: 'PRO' });
      const t = bought(a, { expiresDate: Date.now() - MINUTE, signedDate: Date.now() - 30 * DAY });
      await stored(a, t);
      const grace = Date.now() + 16 * DAY;
      expect((await notify('DID_FAIL_TO_RENEW', t, { subtype: 'GRACE_PERIOD', renewal: { gracePeriodExpiresDate: grace } })).body.outcome).toBe('applied');
      expect(await appleRow(a)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(grace) });
      expect((await send('/api/user/me', {}, a)).body.plan).toBe('PRO');
      await prisma.subscription.updateMany({ where: { organizationId: a.id }, data: { currentPeriodEnd: new Date(grace - 18 * DAY) } });
      expect((await send('/api/user/me', {}, a)).body.plan).toBe('FREE');
    });
    it('DID_FAIL_TO_RENEW without one: active until the paid period ends, then lapsed', async () => {
      const a = await workspace({ plan: 'PRO' });
      const t = bought(a, { expiresDate: Date.now() + HOUR, signedDate: Date.now() - 30 * DAY });
      await stored(a, t, { currentPeriodEnd: new Date(Date.now() + MINUTE) });
      expect((await notify('DID_FAIL_TO_RENEW', t)).body.outcome).toBe('applied');
      expect(await appleRow(a)).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(t.expiresDate as number) });
      expect((await send('/api/user/me', {}, a)).body.plan).toBe('PRO');
      await prisma.subscription.updateMany({ where: { organizationId: a.id }, data: { currentPeriodEnd: new Date(Date.now() - 2 * DAY) } });
      expect((await send('/api/user/me', {}, a)).body.plan).toBe('FREE');
    });
    it('a grace period is kept when the app posts the same period again before the notice arrives', async () => {
      const a = await workspace();
      const t = bought(a, { expiresDate: Date.now() - MINUTE, signedDate: Date.now() - 30 * DAY });
      await stored(a, t);
      const grace = Date.now() + 16 * DAY;
      const late = signNotification(authority, 'DID_FAIL_TO_RENEW', t,
        { subtype: 'GRACE_PERIOD', signedDate: Date.now() - MINUTE, renewal: { gracePeriodExpiresDate: grace } });
      expect((await post(a, { ...t, signedDate: Date.now() })).status).toBe(200);
      expect((await deliver(late)).body.outcome).toBe('applied');
      expect((await appleRow(a))?.currentPeriodEnd).toEqual(new Date(grace));
    });
    it('EXPIRED ends nothing for good: the finished period cannot switch Pro on again, a new one can', async () => {
      const a = await workspace();
      const t = bought(a, { expiresDate: Date.now() - HOUR, signedDate: Date.now() - 30 * DAY });
      await stored(a, t);
      await notify('EXPIRED', t);
      expect((await post(a, { ...t, signedDate: Date.now() + 1000 })).body).toMatchObject({ plan: 'FREE' });
      expect((await appleRow(a))?.status).toBe('INACTIVE');
      expect((await post(a, renewed(t, { signedDate: Date.now() + 2000 }))).body).toMatchObject({ plan: 'PRO' });
    });
    it('DID_FAIL_TO_RENEW never brings a refunded row back', async () => {
      const a = await workspace();
      const t = bought(a);
      await post(a, t);
      await notify('REFUND', refunded(t));
      expect((await notify('DID_FAIL_TO_RENEW', t)).body.outcome).toBe('unchanged');
      expect(await planOf(a)).toBe('FREE');
    });
    it('any other type, known or not, is 200 and writes nothing at all', async () => {
      const a = await workspace();
      const t = bought(a);
      await post(a, t);
      const [row, before] = [await appleRow(a), await counts()];
      for (const type of ['DID_CHANGE_RENEWAL_STATUS', 'PRICE_INCREASE', 'REFUND_DECLINED', 'A_TYPE_APPLE_ADDS_LATER']) {
        expect(await notify(type, t)).toEqual({ status: 200, body: { outcome: 'ignored' } });
      }
      expect(await notify('TEST', null)).toEqual({ status: 200, body: { outcome: 'ignored' } });
      expect(await counts()).toEqual(before);
      expect(await appleRow(a)).toEqual(row);
    });
  });

  describe('notices that arrive out of order', () => {
    it('an EXPIRED or a REFUND signed before the stored purchase changes nothing', async () => {
      const a = await workspace();
      const t = bought(a);
      await post(a, t);
      const row = await appleRow(a);
      const old = Date.now() - HOUR;
      expect((await notify('EXPIRED', t, { signedDate: old })).body.outcome).toBe('unchanged');
      expect((await notify('REFUND', refunded(t, old), { signedDate: old })).body.outcome).toBe('unchanged');
      expect(await appleRow(a)).toEqual(row);
      expect(await planOf(a)).toBe('PRO');
    });
    it('a reversal that overtakes its refund wins', async () => {
      const a = await workspace();
      const t = bought(a, { signedDate: Date.now() - DAY });
      await post(a, t);
      const at = Date.now() - HOUR;
      await notify('REFUND_REVERSED', { ...t, signedDate: Date.now() });
      expect((await notify('REFUND', refunded(t, at), { signedDate: at })).body.outcome).toBe('unchanged');
      expect(await planOf(a)).toBe('PRO');
    });
    it('a reversal lifts the refund of its own transaction and no other, whatever was refunded in between', async () => {
      const a = await workspace();
      const t = bought(a);
      const older = { ...t, transactionId: `${t.transactionId}0`, expiresDate: Date.now() - 40 * DAY };
      await post(a, t);
      await notify('REFUND', refunded(t));
      await notify('REFUND', refunded(older));
      await notify('REFUND_REVERSED', { ...older, signedDate: Date.now() });
      expect((await appleRow(a))?.status).toBe('INACTIVE');
      await prisma.organization.delete({ where: { id: a.id } });
      const fresh = await workspace();
      expect((await post(fresh, t)).status).toBe(422);
      expect(await planOf(fresh)).toBe('FREE');
    });
    it('the refund of an earlier period and its reversal both leave the running one alone', async () => {
      const a = await workspace();
      const t = bought(a, { expiresDate: Date.now() - HOUR, signedDate: Date.now() - 30 * DAY });
      await stored(a, t);
      const next = renewed(t);
      await notify('DID_RENEW', next);
      const row = await appleRow(a);
      expect((await notify('REFUND', refunded(t))).body.outcome).toBe('unchanged');
      expect((await notify('REFUND_REVERSED', { ...t, signedDate: Date.now() })).body.outcome).toBe('unchanged');
      expect(await appleRow(a)).toEqual(row);
      expect(row).toMatchObject({ status: 'ACTIVE', currentPeriodEnd: new Date(next.expiresDate) });
      expect(await planOf(a)).toBe('PRO');
    });
    it('a refund delivered after a later notice that paid for nothing still ends the row', async () => {
      const ago = (minutes: number) => Date.now() - minutes * MINUTE;
      for (const between of ['REFUND_REVERSED', 'DID_FAIL_TO_RENEW']) {
        const a = await workspace();
        const t = bought(a, { expiresDate: ago(60), signedDate: ago(60 * 24 * 30) });
        await stored(a, t);
        const next = renewed(t, { signedDate: ago(50) });
        await notify('DID_RENEW', next, { signedDate: ago(50) });
        const late = signNotification(authority, 'REFUND', refunded(next, ago(30)), { signedDate: ago(30) });
        if (between === 'REFUND_REVERSED') {
          await notify('REFUND', refunded(t, ago(40)), { signedDate: ago(40) });
          expect((await notify('REFUND_REVERSED', { ...t, signedDate: ago(20) }, { signedDate: ago(20) })).body.outcome).toBe('unchanged');
        } else {
          expect((await notify('DID_FAIL_TO_RENEW', next, {
            subtype: 'GRACE_PERIOD', signedDate: ago(20), renewal: { gracePeriodExpiresDate: next.expiresDate + DAY },
          })).body.outcome).toBe('applied');
        }
        expect(await planOf(a)).toBe('PRO'); // CONTROL
        expect((await deliver(late)).body.outcome).toBe('applied');
        expect(await planOf(a)).toBe('FREE');
      }
    });
    it('two refunds, both reversed, in any order of delivery, give the running period back', async () => {
      const ago = (minutes: number) => Date.now() - minutes * MINUTE;
      const a = await workspace();
      const t = bought(a, { signedDate: ago(60) });
      const older = { ...t, transactionId: `${t.transactionId}0`, expiresDate: ago(60 * 24 * 40) };
      await post(a, t);
      await notify('REFUND', refunded(t, ago(40)), { signedDate: ago(40) });
      await notify('REFUND', refunded(older, ago(20)), { signedDate: ago(20) });
      await notify('REFUND_REVERSED', { ...older, signedDate: ago(10) }, { signedDate: ago(10) });
      expect(await planOf(a)).toBe('FREE'); // CONTROL: one refund still stands
      expect((await notify('REFUND_REVERSED', { ...t, signedDate: ago(30) }, { signedDate: ago(30) })).body.outcome).toBe('applied');
      expect(await planOf(a)).toBe('PRO');
    });
    it('a purchase that arrives after an EXPIRED signed later still gives Pro', async () => {
      const a = await workspace();
      const t = bought(a, { expiresDate: Date.now() - HOUR, signedDate: Date.now() - 30 * DAY });
      await stored(a, t);
      const next = renewed(t, { signedDate: Date.now() - MINUTE });
      expect((await notify('EXPIRED', t)).body.outcome).toBe('applied');
      expect((await notify('SUBSCRIBED', next, { subtype: 'RESUBSCRIBE' })).body.outcome).toBe('applied');
      expect(await planOf(a)).toBe('PRO');
      expect(h.alert).not.toHaveBeenCalled();
    });
    it('a shorter plan bought while a longer period is stored: a person is told', async () => {
      const a = await workspace();
      const yearly = bought(a, { expiresDate: Date.now() + 300 * DAY, signedDate: Date.now() - DAY });
      await post(a, yearly);
      const monthly = { ...yearly, transactionId: `${yearly.transactionId}1`, expiresDate: Date.now() + 30 * DAY, signedDate: Date.now() };
      expect((await notify('SUBSCRIBED', monthly, { subtype: 'RESUBSCRIBE' })).body.outcome).toBe('refused');
      expect(h.alert).toHaveBeenCalledTimes(1);
      expect(await planOf(a)).toBe('PRO');
    });
    it('a late EXPIRED, or a late failed renewal, for the old period does not touch the new one', async () => {
      const a = await workspace();
      const t = bought(a, { expiresDate: Date.now() - MINUTE, signedDate: Date.now() - 30 * DAY });
      await stored(a, t);
      await post(a, renewed(t));
      const row = await appleRow(a);
      expect((await notify('EXPIRED', t)).body.outcome).toBe('unchanged');
      expect((await notify('DID_FAIL_TO_RENEW', t)).body.outcome).toBe('unchanged');
      expect(await appleRow(a)).toEqual(row);
    });
  });

  describe('CONTROL 5: a processing error', () => {
    it('is 500, leaves no event row, and the retry is applied', async () => {
      const a = await workspace();
      const uuid = randomUUID();
      const payload = signNotification(authority, 'SUBSCRIBED', bought(a), { notificationUUID: uuid });
      // A real failure, late in the work: the database refuses this workspace's row.
      const name = `fail_${a.id.replace(/-/g, '')}`;
      await prisma.$executeRawUnsafe(
        `CREATE FUNCTION ${name}() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test failure'; END $$`);
      await prisma.$executeRawUnsafe(
        `CREATE TRIGGER ${name} BEFORE INSERT ON "Subscription" FOR EACH ROW WHEN (NEW."organizationId" = '${a.id}') EXECUTE FUNCTION ${name}()`);
      try {
        expect(await deliver(payload)).toEqual({ status: 500, body: { error: 'APPLE_NOTIFICATION_FAILED' } });
        expect((await deliver(payload)).status).toBe(500); // not "duplicate"
        expect(await eventRow(uuid)).toBeNull();
        expect(h.alert).toHaveBeenCalledTimes(1);
      } finally {
        await prisma.$executeRawUnsafe(`DROP FUNCTION ${name}() CASCADE`);
      }
      expect(await deliver(payload)).toEqual({ status: 200, body: { outcome: 'applied' } });
      expect(await eventRow(uuid)).toMatchObject({ eventType: 'SUBSCRIBED' });
      expect(await planOf(a)).toBe('PRO');
    });
  });

  describe('CONTROL 6: moving to a second workspace', () => {
    /** A holds a subscription whose period ended two days ago; nobody has opened A since. */
    const lapsed = async () => {
      const [a, b] = [await workspace({ plan: 'PRO' }), await workspace()];
      const t = bought(a, { expiresDate: Date.now() - 2 * DAY, signedDate: Date.now() - 32 * DAY });
      await stored(a, t);
      return { a, b, t };
    };
    const again = (t: Record<string, unknown>, token: string, over: Record<string, unknown> = {}) =>
      renewed(t, { appAccountToken: token, expiresDate: Date.now() + 30 * DAY, ...over });

    for (const via of ['the app', 'a notification']) {
      const buy = async (ws: Workspace, t: Record<string, unknown>) => {
        if (via === 'the app') return (await post(ws, t)).status === 200;
        return (await notify('SUBSCRIBED', t, { subtype: 'RESUBSCRIBE' })).body.outcome === 'applied';
      };
      it(`lapsed, and bought for B, through ${via}: it moves, and A is settled to FREE`, async () => {
        const { a, b, t } = await lapsed();
        expect(await buy(b, again(t, b.id))).toBe(true);
        expect(await planOf(b)).toBe('PRO');
        expect(await appleRow(a)).toBeNull();
        expect(await planOf(a)).toBe('FREE'); // it was stored PRO, and no row is left to correct it later
      });
      it(`still live at A, though bought for B, through ${via}: refused, and a person is told`, async () => {
        const [a, b] = [await workspace(), await workspace()];
        const t = bought(a);
        await post(a, t);
        expect(await buy(b, again(t, b.id))).toBe(false);
        expect(await planOf(a)).toBe('PRO');
        expect(await planOf(b)).toBe('FREE');
        expect(h.alert).toHaveBeenCalledTimes(1);
      });
      it(`refunded at A, bought for B with a transaction signed after the refund, through ${via}: it moves`, async () => {
        const [a, b] = [await workspace(), await workspace()];
        const t = bought(a, { signedDate: Date.now() - HOUR });
        await post(a, t);
        const at = Date.now() - MINUTE;
        expect((await notify('REFUND', refunded(t, at), { signedDate: at })).body.outcome).toBe('applied');
        expect(await buy(b, again(t, b.id))).toBe(true);
        expect(await planOf(b)).toBe('PRO');
        expect(await appleRow(a)).toBeNull();
      });
      it(`refunded at A, with a transaction signed before the refund, through ${via}: refused, no alert`, async () => {
        const [a, b] = [await workspace(), await workspace()];
        const t = bought(a);
        await post(a, t);
        await notify('REFUND', refunded(t));
        expect(await buy(b, again(t, b.id, { signedDate: Date.now() - MINUTE, expiresDate: t.expiresDate }))).toBe(false);
        expect(await planOf(b)).toBe('FREE');
        expect(h.alert).not.toHaveBeenCalled();
      });
      it(`refunded at A, with a LATER period signed before the refund, through ${via}: refused, and a person is told`, async () => {
        const [a, b] = [await workspace(), await workspace()];
        const t = bought(a);
        await post(a, t);
        await notify('REFUND', refunded(t));
        expect(await buy(b, again(t, b.id, { signedDate: Date.now() - MINUTE, expiresDate: (t.expiresDate as number) + 30 * DAY }))).toBe(false);
        expect(await planOf(b)).toBe('FREE');
        expect(h.alert).toHaveBeenCalledTimes(1); // that money was not returned
      });
    }

    it('lapsed, but the token does not name B: 409, whoever the token names', async () => {
      const { a, b, t } = await lapsed();
      expect((await post(b, again(t, a.id))).status).toBe(409);
      expect((await post(b, again(t, randomUUID()))).status).toBe(409);
      expect((await appleRow(a))?.externalId).toBe(t.originalTransactionId);
      expect(await planOf(b)).toBe('FREE');
    });
    it('a refused move of a refunded subscription answers 409', async () => {
      const [a, b] = [await workspace(), await workspace()];
      const t = bought(a);
      await post(a, t);
      await notify('REFUND', refunded(t));
      expect((await post(b, { ...t, appAccountToken: b.id })).status).toBe(409);
    });
    it('a Sandbox purchase cannot take over a workspace with a live Production row, and costs A nothing', async () => {
      const { a, b, t } = await lapsed();
      await prisma.subscription.updateMany({ where: { organizationId: a.id }, data: { environment: 'SANDBOX' } });
      await post(b, bought(b));
      const live = await appleRow(b);
      expect((await post(b, again(t, b.id, { environment: 'Sandbox' }))).status).toBe(409);
      expect(await appleRow(b)).toEqual(live);
      expect(await appleRow(a)).not.toBeNull();
    });
  });

  describe('a paid event with no appAccountToken', () => {
    for (const type of ['DID_RENEW', 'OFFER_REDEEMED']) {
      it(`${type}: accepted for the workspace that holds the subscription`, async () => {
        const a = await workspace();
        const t = bought(a);
        await post(a, t);
        const next = renewed(t, { appAccountToken: undefined });
        expect((await notify(type, next)).body.outcome).toBe('applied');
        expect((await appleRow(a))?.currentPeriodEnd).toEqual(new Date(next.expiresDate));
        expect(h.alert).not.toHaveBeenCalled();
      });
      it(`${type}: refused when nobody holds it, with one alert however often it is delivered`, async () => {
        const uuid = randomUUID();
        const payload = signNotification(authority, type, bought(undefined), { notificationUUID: uuid });
        const before = await counts();
        expect(await deliver(payload)).toEqual({ status: 200, body: { outcome: 'refused' } });
        expect(await deliver(payload)).toEqual({ status: 200, body: { outcome: 'duplicate' } });
        expect(await counts()).toEqual({ ...before, webhookEvents: before.webhookEvents + 1 });
        expect(h.alert.mock.calls).toEqual([[expect.any(String), {
          reason: 'it names no workspace and none holds it', notification: type, notification_uuid: uuid,
          organization_id: null, environment: 'PRODUCTION',
        }]]);
      });
    }
    it('through the app it is still refused, even for the holder', async () => {
      const a = await workspace();
      const t = bought(a);
      await post(a, t);
      expect((await post(a, renewed(t, { appAccountToken: undefined }))).status).toBe(403);
    });
  });

  it('a renewal naming a deleted workspace goes to the one that restored it', async () => {
    const [old, fresh] = [await workspace(), await workspace()];
    const t = bought(old);
    await post(old, t);
    await prisma.organization.delete({ where: { id: old.id } });
    const next = renewed(t);
    expect((await notify('DID_RENEW', next)).body.outcome).toBe('refused'); // nobody has restored it yet
    expect((await post(fresh, t)).status).toBe(200);
    expect((await notify('DID_RENEW', renewed(next))).body.outcome).toBe('applied');
    expect((await appleRow(fresh))?.currentPeriodEnd).toEqual(new Date(renewed(next).expiresDate));
  });

  it('a second subscription beside a running one: a person is told once', async () => {
    const a = await workspace();
    await post(a, bought(a));
    expect(h.alert).not.toHaveBeenCalled(); // CONTROL
    const second = bought(a, { expiresDate: Date.now() + 90 * DAY });
    await post(a, second);
    await notify('SUBSCRIBED', second);
    expect((await appleRow(a))?.externalId).toBe(second.originalTransactionId);
    expect(h.alert.mock.calls).toEqual([[expect.stringContaining('second App Store subscription'), { organization_id: a.id, environment: 'PRODUCTION' }]]);
  });

  it('a paid event for a product we do not sell is refused with an alert', async () => {
    const a = await workspace();
    expect((await notify('SUBSCRIBED', bought(a, { productId: 'com.scanaction.app.other' }))).body.outcome).toBe('refused');
    expect(await planOf(a)).toBe('FREE');
    expect(h.alert).toHaveBeenCalledTimes(1);
  });

  it('Sandbox: a purchase, an expiry or a refund never touches a live Production row', async () => {
    const a = await workspace();
    const t = bought(a);
    await post(a, t);
    const live = await appleRow(a);
    const sandbox = { ...bought(a), environment: 'Sandbox', expiresDate: Date.now() + 90 * DAY };
    expect((await notify('SUBSCRIBED', sandbox)).body.outcome).toBe('unchanged');
    // The worst case: a Sandbox notice carrying the Production subscription's id.
    for (const type of ['EXPIRED', 'REFUND']) {
      expect((await notify(type, { ...t, environment: 'Sandbox' })).body.outcome).toBe('unchanged');
    }
    expect(await appleRow(a)).toEqual(live);
    expect(await planOf(a)).toBe('PRO');
    // Nor does a Sandbox refund stand in the way of the Production purchase.
    expect((await post(a, t)).status).toBe(200);
  });

  it('a Sandbox subscription is stored as Sandbox and ends exactly at its signed expiry', async () => {
    const a = await workspace();
    const t = { ...bought(a), environment: 'Sandbox', expiresDate: Date.now() + MINUTE };
    expect((await notify('SUBSCRIBED', t)).body.outcome).toBe('applied');
    expect((await appleRow(a))?.environment).toBe('SANDBOX');
    await prisma.subscription.updateMany({ where: { organizationId: a.id }, data: { currentPeriodEnd: new Date(Date.now() - 1000) } });
    expect((await send('/api/user/me', {}, a)).body.plan).toBe('FREE');
  });

  for (const value of [undefined, '', 'false', '0']) {
    it(`CONTROL 7: APPLE_IAP_ENABLED=${JSON.stringify(value)} answers 503 and writes nothing`, async () => {
      const a = await workspace();
      const payload = signNotification(authority, 'SUBSCRIBED', bought(a));
      const before = await counts();
      vi.stubEnv('APPLE_IAP_ENABLED', value as any);
      expect(await deliver(payload)).toMatchObject({ status: 503, body: { error: 'APPLE_IAP_DISABLED' } });
      expect(await counts()).toEqual(before);
      // The same counts see the write when the switch is on.
      vi.stubEnv('APPLE_IAP_ENABLED', 'true');
      expect((await deliver(payload)).status).toBe(200);
      expect(await counts()).toEqual({ ...before, subscriptions: before.subscriptions + 1, webhookEvents: before.webhookEvents + 1 });
    });
  }
});
