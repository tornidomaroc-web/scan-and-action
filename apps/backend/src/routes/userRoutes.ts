import { Router } from 'express';
import { prisma } from '../prismaClient';
import { effectivePlan } from '../services/entitlement/clientPlatform';
import { isLapsedAppStoreRow } from '../services/entitlement/derivePlan';
import { LAPSE_SUBSCRIPTIONS_SELECT, settleLapsedPlan } from '../services/entitlement/settleLapsedPlan';

const router = Router();

/**
 * GET /api/user/me
 * Returns the current authenticated user's profile and organization context.
 *
 * `plan` is the plan this request is served under: the iOS app reads FREE
 * whatever is stored (services/entitlement/clientPlatform.ts).
 *
 * `hasActiveBilling` says whether the workspace has a billing source that is
 * ACTIVE. The delete-account sheet reads it to decide whether to warn that
 * deleting the account does not cancel that billing. It is a statement about
 * billing, not an entitlement, so it is the same on every platform.
 *
 * `activeSources` names those sources, and `scansUsed` is the workspace's scan
 * count. An App Store row whose signed period is over is not a source, and the
 * stored plan is corrected on the way (settleLapsedPlan.ts). A PRODUCTION one
 * still counts as billing: while its row is ACTIVE nobody has told us it ended,
 * and Apple may be retrying the charge.
 */
router.get('/me', async (req, res, next) => {
  try {
    const { id, email, organizationId } = req.user;

    const org = await prisma.organization.findUnique({
      where: { id: organizationId as string },
      select: { plan: true, planOverride: true, scanCount: true, subscriptions: LAPSE_SUBSCRIPTIONS_SELECT }
    });

    const now = new Date();
    const plan = org ? await settleLapsedPlan(organizationId as string, org, now) : undefined;
    const rows = org?.subscriptions ?? [];
    const active = rows.filter((s) => !isLapsedAppStoreRow(s, now));

    return res.json({
      id,
      email,
      organizationId,
      plan: effectivePlan(plan, req),
      hasActiveBilling: active.length > 0 || rows.some((s) => s.environment === 'PRODUCTION'),
      activeSources: active.map((s) => s.source),
      scansUsed: org?.scanCount ?? 0
    });
  } catch (error) {
    console.error('[UserRoutes] Failed to fetch profile:', error);
    next(error);
  }
});

export default router;
