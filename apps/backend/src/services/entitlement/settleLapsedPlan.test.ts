import { beforeEach, describe, expect, it, vi } from 'vitest';

// The same three call sites as CONTROL 3 in appleBilling.db.test.ts, on a
// double, so CI (which has no database) still fails when one of them stops
// settling a lapsed App Store period. The lock and the scan charge are proven
// only there.

const ORG = '11111111-1111-4111-8111-111111111111';

const m = vi.hoisted(() => ({ org: null as any, update: vi.fn(), transaction: vi.fn(), upload: vi.fn() }));

vi.mock('../../prismaClient', () => {
  const prisma: any = {
    organization: { findUnique: vi.fn(async () => m.org), update: m.update },
    document: {
      count: vi.fn(async () => 0),
      create: vi.fn(async () => ({ id: 'doc-1' })),
      aggregate: vi.fn(async () => ({ _avg: { overallConfidence: 0.9 } })),
    },
    $queryRaw: vi.fn(async () => [{ id: 'locked' }]),
    $transaction: m.transaction,
  };
  m.transaction.mockImplementation(async (cb: any) => cb(prisma));
  return { prisma };
});
vi.mock('../dashboardStatsService', () => ({ computeDashboardAnalytics: vi.fn(async () => ({})) }));
vi.mock('../storage/getSignedFileUrl', () => ({ getSignedFileUrl: vi.fn() }));
vi.mock('../storage/supabaseStorage', () => ({ uploadToSupabase: m.upload, downloadFromSupabase: vi.fn() }));
vi.mock('../ingestion/ingestionService', () => ({ IngestionService: class { processUploadAsync = vi.fn(async () => {}); } }));

import { DocumentController } from '../../controllers/documentController';
import { UploadController } from '../../controllers/uploadController';
import userRoutes from '../../routes/userRoutes';
import { settleLapsedPlan } from './settleLapsedPlan';

const meHandler = (userRoutes as any).stack.find((l: any) => l.route?.path === '/me').route.stack[0].handle;

async function run(handler: (req: any, res: any, next: any) => unknown) {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  const next = vi.fn();
  await handler(
    {
      headers: {},
      user: { id: 'u-1', email: 'u@example.test', organizationId: ORG },
      file: { buffer: Buffer.from('x'), mimetype: 'image/jpeg', size: 1, originalname: 'r.jpg' },
    },
    res,
    next
  );
  expect(next).not.toHaveBeenCalled();
  return { status: res.status.mock.calls[0]?.[0], body: res.json.mock.calls[0][0] };
}

const workspace = (msFromNow: number, over: object = {}) => ({
  plan: 'PRO', planOverride: null, scanCount: 10,
  subscriptions: [{ status: 'ACTIVE', source: 'APP_STORE', environment: 'SANDBOX', currentPeriodEnd: new Date(Date.now() + msFromNow) }],
  ...over,
});
const corrected = { where: { id: ORG }, data: { plan: 'FREE' } };

beforeEach(() => {
  vi.clearAllMocks();
  m.upload.mockResolvedValue('uploads/x.jpg');
});

describe('a lapsed App Store period is settled wherever a plan is served', () => {
  it('GET /user/me', async () => {
    m.org = workspace(-1000);
    expect((await run(meHandler)).body).toMatchObject({ plan: 'FREE', hasActiveBilling: false, activeSources: [], scansUsed: 10 });
    expect(m.update).toHaveBeenCalledWith(corrected);
  });
  it('GET /documents/stats', async () => {
    m.org = workspace(-1000);
    expect((await run(DocumentController.getStats)).body.plan).toBe('FREE');
    expect(m.update).toHaveBeenCalledWith(corrected);
  });
  it('POST /documents/upload', async () => {
    m.org = workspace(-1000);
    expect(await run(UploadController.uploadDocument)).toMatchObject({ status: 403, body: { error: 'LIMIT_REACHED' } });
    expect(m.update).toHaveBeenCalledWith(corrected);
    expect(m.upload).not.toHaveBeenCalled();
  });

  it('CONTROL: a live period reads PRO in all three, with no lock and no write', async () => {
    m.org = workspace(60_000);
    expect((await run(meHandler)).body).toMatchObject({ plan: 'PRO', hasActiveBilling: true, activeSources: ['APP_STORE'] });
    expect((await run(DocumentController.getStats)).body.plan).toBe('PRO');
    expect((await run(UploadController.uploadDocument)).status).toBe(202);
    expect(m.transaction).not.toHaveBeenCalled();
    expect(m.update).not.toHaveBeenCalled();
  });
});

describe('settleLapsedPlan', () => {
  it('answers FREE even when the correction cannot be written', async () => {
    m.transaction.mockRejectedValueOnce(new Error('database is away'));
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await settleLapsedPlan(ORG, workspace(-1000) as any)).toBe('FREE');
    expect(errors).toHaveBeenCalledTimes(1);
    errors.mockRestore();
  });

  it('a renewal that landed after the caller’s read wins', async () => {
    m.org = workspace(60_000); // what the locked re-read sees
    expect(await settleLapsedPlan(ORG, workspace(-1000) as any)).toBe('PRO');
    expect(m.update).not.toHaveBeenCalled();
  });

  it('touches no workspace without an App Store row, however odd its stored plan', async () => {
    m.org = null;
    expect(await settleLapsedPlan(ORG, { plan: 'PRO', planOverride: null, subscriptions: [] })).toBe('PRO');
    expect(await settleLapsedPlan(ORG, { plan: 'PRO', subscriptions: [{ status: 'ACTIVE', source: 'PADDLE', currentPeriodEnd: new Date(0) }] })).toBe('PRO');
    expect(m.transaction).not.toHaveBeenCalled();
  });
});
