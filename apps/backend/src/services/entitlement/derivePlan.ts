import type { BillingEnvironment, BillingSource, PlanType, SubscriptionStatus } from '@prisma/client';

// Entitlement ordering. Higher rank wins. FREE(0) < PRO(1) < ENTERPRISE(2).
const PLAN_RANK: Record<PlanType, number> = {
  FREE: 0,
  PRO: 1,
  ENTERPRISE: 2,
};

/** Returns the higher-entitlement of two plans by PLAN_RANK. */
export function maxPlan(a: PlanType, b: PlanType): PlanType {
  return PLAN_RANK[a] >= PLAN_RANK[b] ? a : b;
}

/**
 * How long a Production App Store row keeps granting after its signed end date,
 * so a renewal notice that arrives late does not interrupt a paying customer.
 * A Sandbox row gets none: it ends exactly at its signed expiry.
 */
export const PRODUCTION_EXPIRY_TOLERANCE_MS = 24 * 60 * 60 * 1000;

/**
 * Shape the derivation needs from a Subscription row. The last three fields are
 * read for APP_STORE rows only; a row without a `source` is judged by status
 * alone, which is the rule every Paddle row has always had.
 */
export interface SubscriptionState {
  status: SubscriptionStatus;
  source?: BillingSource;
  environment?: BillingEnvironment | null;
  currentPeriodEnd?: Date | null;
}

/** The Prisma select that produces a SubscriptionState. */
export const SUBSCRIPTION_STATE_SELECT = {
  status: true,
  source: true,
  environment: true,
  currentPeriodEnd: true,
} as const;

/** The instant an App Store period stops granting access. */
export function appStoreAccessEndsAt(
  environment: BillingEnvironment | null | undefined,
  periodEnd: Date
): Date {
  const tolerance = environment === 'PRODUCTION' ? PRODUCTION_EXPIRY_TOLERANCE_MS : 0;
  return new Date(periodEnd.getTime() + tolerance);
}

/**
 * True when this is an App Store row whose signed period is over. An App Store
 * row with NO end date counts as lapsed: a grant nothing could ever end is the
 * one thing this must not produce. Always false for the other sources, whose
 * end is announced by an event and not by a date.
 */
export function isLapsedAppStoreRow(
  row: Pick<SubscriptionState, 'source' | 'environment' | 'currentPeriodEnd'>,
  now: Date
): boolean {
  if (row.source !== 'APP_STORE') return false;
  if (!row.currentPeriodEnd) return true;
  return now.getTime() >= appStoreAccessEndsAt(row.environment, row.currentPeriodEnd).getTime();
}

/**
 * Pure entitlement derivation — the single source of truth for how
 * Organization.plan is computed from per-source subscription state plus the
 * manual override floor. Reused by the shared entitlement service (Step 2b)
 * and by the backfill verification gate.
 *
 *   plan = max(planOverride ?? FREE, PRO if any source grants else FREE)
 *
 * - `planOverride` is a manual FLOOR: it can only RAISE entitlement, never lower
 *   it. ENTERPRISE deals and the review account (which has no billing source)
 *   live here, so no billing event can clobber them.
 * - The billing layer is binary: PRO if ANY source grants, else FREE. A source
 *   grants when its row is ACTIVE and, for the App Store, its signed period is
 *   not over. Grace/dunning states are mapped to ACTIVE upstream (confirmed
 *   product rule), so this function never needs source-specific vocabulary.
 *
 * No DB and no I/O. The clock is a parameter, so a test can stand on either
 * side of an expiry.
 */
export function derivePlan(
  planOverride: PlanType | null | undefined,
  subscriptions: ReadonlyArray<SubscriptionState>,
  now: Date = new Date()
): PlanType {
  const anyGranting = subscriptions.some((s) => s.status === 'ACTIVE' && !isLapsedAppStoreRow(s, now));
  const billingPlan: PlanType = anyGranting ? 'PRO' : 'FREE';
  const floor: PlanType = planOverride ?? 'FREE';
  return maxPlan(floor, billingPlan);
}
