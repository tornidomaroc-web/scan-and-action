import type { PlanType } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { formatErrorForLog } from '../../redaction';
import { lockOrganization, reconcilePlan } from './applyEntitlementChange';
import { derivePlan, isLapsedAppStoreRow, SUBSCRIPTION_STATE_SELECT, SubscriptionState } from './derivePlan';

// ============================================================================
// AN APP STORE PERIOD ENDS BY THE CLOCK, AND THE CLOCK WRITES NOTHING.
// ============================================================================
// Organization.plan is a stored copy that changes only on a billing event. If
// Apple's expiry notice is late or lost, no event comes and the copy stays PRO.
// The scan charge reads that copy (ingestion/persistence.ts), so answering
// FREE on screen is not enough: the stored value has to be corrected too.
//
// Every place that serves a plan calls this first. It costs no query until an
// App Store row has really lapsed, and it can touch no workspace without one.
// It does not look at APPLE_IAP_ENABLED: switching sales off must not make the
// periods already sold endless.
// ============================================================================

/** The subscriptions a caller must select for settleLapsedPlan. */
export const LAPSE_SUBSCRIPTIONS_SELECT = {
  where: { status: 'ACTIVE' as const },
  select: SUBSCRIPTION_STATE_SELECT,
};

export interface LapseView {
  plan: PlanType;
  planOverride?: PlanType | null;
  subscriptions?: ReadonlyArray<SubscriptionState>;
}

/**
 * The plan this workspace really has at `now`. When an App Store period has
 * ended and the stored plan still counts it, the stored plan is corrected under
 * the same row lock the billing events take.
 */
export async function settleLapsedPlan(
  organizationId: string,
  org: LapseView,
  now: Date = new Date()
): Promise<PlanType> {
  const subscriptions = org.subscriptions ?? [];
  if (!subscriptions.some((s) => isLapsedAppStoreRow(s, now))) return org.plan;

  const derived = derivePlan(org.planOverride, subscriptions, now);
  if (derived === org.plan) return org.plan;

  try {
    // Re-read under the lock: a renewal may have landed since the caller's read.
    const { previousPlan, newPlan } = await prisma.$transaction(async (tx) => {
      await lockOrganization(tx, organizationId);
      return reconcilePlan(tx, organizationId, now);
    });
    console.log(
      `[entitlement] App Store period over for org ${organizationId}: stored plan ${previousPlan} -> ${newPlan}`
    );
    return newPlan;
  } catch (error) {
    // The read must still answer, and it must answer with the plan that is true.
    // The next read tries the correction again.
    console.error(
      `[entitlement][ALERT] Could not correct the stored plan of org ${organizationId} after an App Store period ended:`,
      formatErrorForLog(error)
    );
    return derived;
  }
}
