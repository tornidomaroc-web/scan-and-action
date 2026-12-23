import { BillingEnvironment, BillingSource, PlanType, Prisma, SubscriptionStatus } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { derivePlan, SUBSCRIPTION_STATE_SELECT } from './derivePlan';

/** The stored source row an incoming change is compared with. */
export interface StoredSourceRow {
  status: SubscriptionStatus;
  externalId: string | null;
  environment: BillingEnvironment | null;
  currentPeriodEnd: Date | null;
  lastEventAt: Date | null;
}

export interface EntitlementChangeInput {
  organizationId: string;
  /** Which billing source this update comes from. */
  source: BillingSource;
  /** Already mapped to ACTIVE/INACTIVE by the caller (source-specific vocab stays out of here). */
  status: SubscriptionStatus;
  /** Paddle subscription_id / Apple originalTransactionId, if known. */
  externalId?: string | null;
  /** App Store only: which environment signed the change. */
  environment?: BillingEnvironment;
  currentPeriodEnd?: Date | null;
  /** occurred_at of the source event, used for the out-of-order guard. */
  eventOccurredAt?: Date | null;
  /**
   * A source's own rule for when the stored row must stay, asked under the lock.
   * It REPLACES the event-time guard, for a source whose order is not decided by
   * event time alone. Returning false leaves the row unchanged; the plan is
   * still reconciled.
   */
  mayReplace?: (stored: StoredSourceRow) => boolean;
}

export interface EntitlementChangeResult {
  previousPlan: PlanType;
  newPlan: PlanType;
  /** false when the event was stale, or `mayReplace` refused it, and the source row was left unchanged. */
  applied: boolean;
}

/**
 * Lock the org row until the transaction ends. This is the serialization point
 * for every plan write. Throws for an unknown org, so a webhook releases its
 * idempotency claim and the source retries instead of losing a paid event.
 */
export async function lockOrganization(tx: Prisma.TransactionClient, organizationId: string): Promise<void> {
  const locked = await tx.$queryRaw<Array<{ id: string }>>(
    Prisma.sql`SELECT id FROM "Organization" WHERE id = ${organizationId}::uuid FOR UPDATE`
  );
  if (locked.length === 0) {
    throw new Error(`[entitlement] Organization ${organizationId} not found`);
  }
}

/**
 * Bring Organization.plan in line with the override floor and the source rows.
 * Call it inside a transaction that holds lockOrganization. Writes only when the
 * plan really changes, and never touches planOverride.
 */
export async function reconcilePlan(
  tx: Prisma.TransactionClient,
  organizationId: string,
  now: Date = new Date()
): Promise<{ previousPlan: PlanType; newPlan: PlanType }> {
  const org = await tx.organization.findUnique({
    where: { id: organizationId },
    select: {
      plan: true,
      planOverride: true,
      subscriptions: { select: SUBSCRIPTION_STATE_SELECT },
    },
  });
  if (!org) {
    throw new Error(`[entitlement] Organization ${organizationId} vanished mid-transaction`);
  }

  const previousPlan = org.plan;
  const newPlan = derivePlan(org.planOverride, org.subscriptions, now);
  if (newPlan !== previousPlan) {
    await tx.organization.update({
      where: { id: organizationId },
      data: { plan: newPlan },
    });
  }
  return { previousPlan, newPlan };
}

/**
 * The single shared entitlement mutation. Both billing webhooks (Paddle now,
 * RevenueCat later) call this with their source + mapped status. It is
 * billing-source-agnostic: NO HMAC, NO auth headers, NO event-shape parsing.
 *
 * INVARIANT: this service NEVER writes Organization.planOverride. That is what
 * protects the review account and ENTERPRISE orgs from being clobbered by any
 * billing downgrade event — there is deliberately no code path here that touches
 * planOverride.
 *
 * Everything runs inside ONE interactive transaction, in this order:
 *   (a) lock the org row (SELECT ... FOR UPDATE) so concurrent Paddle/RC writes
 *       for the same org serialize and cannot lose an update;
 *   (b) out-of-order guard — a stale event does not overwrite the source row,
 *       but plan is still reconciled;
 *   (c) upsert the (organizationId, source) Subscription row;
 *   (d) read planOverride + all source rows;
 *   (e) derivePlan(...) — the same pure function the backfill gate uses;
 *   (f) write Organization.plan only if it changed.
 */
export async function applyEntitlementChange(
  input: EntitlementChangeInput
): Promise<EntitlementChangeResult> {
  return prisma.$transaction((tx) => applyEntitlementChangeInTransaction(tx, input));
}

/** The same mutation, for a caller whose own writes must commit or roll back with it. */
export async function applyEntitlementChangeInTransaction(
  tx: Prisma.TransactionClient,
  input: EntitlementChangeInput
): Promise<EntitlementChangeResult> {
  const { organizationId, source, status, externalId, environment, currentPeriodEnd, eventOccurredAt, mayReplace } = input;

  // (a) Lock the org row. A second webhook touching the same org blocks here
  // until we commit, so its read in step (d) sees our write: no lost update.
  await lockOrganization(tx, organizationId);

  // (b) Out-of-order guard. If we have already applied a NEWER event for this
  // source, this delivery is stale (sources do not guarantee ordering). We do
  // NOT let it overwrite the source row — otherwise a late "active" could
  // resurrect an expired sub, or a late "expired" could kill a renewed one.
  // We STILL fall through to recompute plan: that is idempotent and heals a
  // plan write that an earlier crash may have skipped.
  const existing = await tx.subscription.findUnique({
    where: { organizationId_source: { organizationId, source } },
    select: { status: true, externalId: true, environment: true, currentPeriodEnd: true, lastEventAt: true },
  });
  const isStale =
    !mayReplace &&
    !!eventOccurredAt &&
    !!existing?.lastEventAt &&
    eventOccurredAt.getTime() < existing.lastEventAt.getTime();

  const isRefused = !!existing && !!mayReplace && !mayReplace(existing);

  // (c) Upsert the source row, unless stale or refused. Only fields the caller actually
  // provides are written on update, so an event that omits e.g. externalId
  // does not wipe a previously stored value.
  if (!isStale && !isRefused) {
    const writeFields = {
      status,
      ...(externalId !== undefined ? { externalId } : {}),
      ...(environment !== undefined ? { environment } : {}),
      ...(currentPeriodEnd !== undefined ? { currentPeriodEnd } : {}),
      ...(eventOccurredAt !== undefined ? { lastEventAt: eventOccurredAt } : {}),
    };
    await tx.subscription.upsert({
      where: { organizationId_source: { organizationId, source } },
      create: {
        organizationId,
        source,
        status,
        externalId: externalId ?? null,
        ...(environment !== undefined ? { environment } : {}),
        currentPeriodEnd: currentPeriodEnd ?? null,
        lastEventAt: eventOccurredAt ?? null,
      },
      update: writeFields,
    });
  } else if (isStale) {
    console.warn(
      `[entitlement] Stale ${source} event for org ${organizationId} ` +
        `(occurred ${eventOccurredAt?.toISOString()} <= last applied ` +
        `${existing?.lastEventAt?.toISOString()}) — source row left unchanged, reconciling plan only.`
    );
  }

  // (d) + (e) + (f) Read the post-write state, derive, write if it changed.
  const { previousPlan, newPlan } = await reconcilePlan(tx, organizationId);

  return { previousPlan, newPlan, applied: !isStale && !isRefused };
}
