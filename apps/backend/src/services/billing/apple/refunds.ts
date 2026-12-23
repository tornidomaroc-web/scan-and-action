import { BillingEnvironment, Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/** One refunded transaction. A subscription can have several, one per period. */
export interface RefundRecord {
  refundedAt: Date | null;
  reversedAt: Date | null;
  /** When the period it paid for ends. Null, when Apple gave no date, counts as covering any period. */
  periodEnd: Date | null;
}

/**
 * Hold one Apple subscription until the transaction ends.
 *
 * The workspace lock is not enough here: a refund and a purchase of the same
 * subscription can be for two different workspaces, and a refund can arrive when
 * no workspace holds it. Take this one BEFORE any workspace lock, always.
 */
export async function lockAppleSubscription(tx: Tx, originalTransactionId: string): Promise<void> {
  await tx.$queryRaw(
    Prisma.sql`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${originalTransactionId}::text, 0))`
  );
}

/** Under the shortest month: February, one hour shorter where the clocks change. */
const SHORTEST_PERIOD_MS = 27 * 24 * 60 * 60 * 1000;

/**
 * True when refunding the period that ends at `refunded` also ends what runs until
 * `end`: that period itself, an earlier one, or the grace period after it.
 *
 * A later RENEWAL was paid for separately and ends at least one month after the
 * refunded period, so a nearer end date is taken for its grace period, which
 * nobody paid for. A purchase made again soon after a refund can also end that
 * near; it is let through because Apple signed it after the refund
 * (isBlockedByRefund), not by this rule. Sandbox squeezes a month into minutes,
 * so there the dates are compared as they are. A missing date cannot be told
 * apart, so it counts as covered.
 */
export function refundCovers(refunded: Date | null, end: Date | null, environment: BillingEnvironment): boolean {
  if (!refunded || !end) return true;
  const beyond = end.getTime() - refunded.getTime();
  return beyond <= 0 || (environment === 'PRODUCTION' && beyond < SHORTEST_PERIOD_MS);
}

/**
 * When the period ending at `periodEnd` was refunded, or null when it was not.
 *
 * A refund covers the period it paid for and every earlier one, never a later
 * one: that was paid for separately. Each transaction's refund is lifted by its
 * own reversal and by no other.
 */
export function refundCovering(
  records: RefundRecord[],
  periodEnd: Date | null,
  environment: BillingEnvironment
): Date | null {
  let latest: Date | null = null;
  for (const { refundedAt, reversedAt, periodEnd: refunded } of records) {
    if (!refundedAt || (reversedAt && reversedAt.getTime() >= refundedAt.getTime())) continue;
    if (!refundCovers(refunded, periodEnd, environment)) continue;
    latest = later(latest, refundedAt);
  }
  return latest;
}

/** Read under lockAppleSubscription, in its own statement, so it sees what the lock waited for. */
export function readRefunds(
  tx: Tx,
  environment: BillingEnvironment,
  originalTransactionId: string
): Promise<RefundRecord[]> {
  return tx.$queryRaw<RefundRecord[]>(
    Prisma.sql`SELECT "refundedAt", "reversedAt", "periodEnd" FROM "AppStoreRefund" WHERE "originalTransactionId" = ${originalTransactionId} AND "environment" = ${environment}::"BillingEnvironment"`
  );
}

/**
 * True when a refund forbids this transaction. Only something Apple signed AFTER
 * the refund may grant again: a copy signed earlier does not know of the refund,
 * and a copy of the refunded transaction signed later says "revoked" itself.
 */
export function isBlockedByRefund(refundedAt: Date | null, signedAt: Date): boolean {
  return refundedAt !== null && signedAt.getTime() <= refundedAt.getTime();
}

interface RefundEvent {
  originalTransactionId: string;
  transactionId: string;
  environment: BillingEnvironment;
  periodEnd: Date | null;
  at: Date;
}

const later = (a: Date | null | undefined, b: Date): Date => (a && a.getTime() > b.getTime() ? a : b);

/**
 * Notices can arrive in any order, so each date only ever moves forward. That
 * includes the end of the period: Apple can extend one after a reversal.
 */
async function record(tx: Tx, field: 'refundedAt' | 'reversedAt', { at, ...event }: RefundEvent): Promise<void> {
  const { environment, transactionId } = event;
  const where = { environment_transactionId: { environment, transactionId } };
  const known = await tx.appStoreRefund.findUnique({ where });
  await tx.appStoreRefund.upsert({
    where,
    create: { ...event, [field]: at },
    update: {
      [field]: later(known?.[field], at),
      ...(event.periodEnd ? { periodEnd: later(known?.periodEnd, event.periodEnd) } : {}),
    },
  });
}

/** Remember that Apple refunded or revoked this transaction. */
export const recordRefund = (tx: Tx, event: RefundEvent) => record(tx, 'refundedAt', event);

/**
 * Remember that Apple took the refund of this transaction back. Kept even when
 * it overtakes that refund, which then changes nothing when it comes.
 */
export const recordReversal = (tx: Tx, event: RefundEvent) => record(tx, 'reversedAt', event);
