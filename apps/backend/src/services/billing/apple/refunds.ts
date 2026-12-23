import { BillingEnvironment, Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

/** One refunded transaction. A subscription can have several, one per period. */
export interface RefundRecord {
  refundedAt: Date | null;
  reversedAt: Date | null;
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

/**
 * When the latest refund still in force was made, or null when none is. Each
 * transaction's refund is lifted by its own reversal and by no other.
 */
export function refundInForce(records: RefundRecord[]): Date | null {
  let latest: Date | null = null;
  for (const { refundedAt, reversedAt } of records) {
    if (!refundedAt || (reversedAt && reversedAt.getTime() >= refundedAt.getTime())) continue;
    latest = later(latest, refundedAt);
  }
  return latest;
}

/** Read under lockAppleSubscription, in its own statement, so it sees what the lock waited for. */
export async function readRefundInForce(
  tx: Tx,
  environment: BillingEnvironment,
  originalTransactionId: string
): Promise<Date | null> {
  return refundInForce(await tx.$queryRaw<RefundRecord[]>(
    Prisma.sql`SELECT "refundedAt", "reversedAt" FROM "AppStoreRefund" WHERE "originalTransactionId" = ${originalTransactionId} AND "environment" = ${environment}::"BillingEnvironment"`
  ));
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
  at: Date;
}

const later = (a: Date | null | undefined, b: Date): Date => (a && a.getTime() > b.getTime() ? a : b);

/** Notices can arrive in any order, so each date only ever moves forward. */
async function record(tx: Tx, field: 'refundedAt' | 'reversedAt', { at, ...event }: RefundEvent): Promise<void> {
  const { environment, transactionId } = event;
  const where = { environment_transactionId: { environment, transactionId } };
  const known = await tx.appStoreRefund.findUnique({ where });
  await tx.appStoreRefund.upsert({
    where,
    create: { ...event, [field]: at },
    update: { [field]: later(known?.[field], at) },
  });
}

/** Remember that Apple refunded or revoked this transaction. */
export const recordRefund = (tx: Tx, event: RefundEvent) => record(tx, 'refundedAt', event);

/**
 * Remember that Apple took the refund of this transaction back. Kept even when
 * it overtakes that refund, which then changes nothing when it comes.
 */
export const recordReversal = (tx: Tx, event: RefundEvent) => record(tx, 'reversedAt', event);
