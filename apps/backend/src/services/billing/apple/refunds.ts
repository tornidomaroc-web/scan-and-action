import { BillingEnvironment, Prisma } from '@prisma/client';

type Tx = Prisma.TransactionClient;

export interface RefundRecord {
  transactionId: string;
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

/** Read under lockAppleSubscription, in its own statement, so it sees what the lock waited for. */
export async function readRefund(tx: Tx, originalTransactionId: string): Promise<RefundRecord | null> {
  const rows = await tx.$queryRaw<RefundRecord[]>(
    Prisma.sql`SELECT "transactionId", "refundedAt", "reversedAt" FROM "AppStoreRefund" WHERE "originalTransactionId" = ${originalTransactionId}`
  );
  return rows[0] ?? null;
}

/** When the refund in force was made, or null when there is none or Apple reversed it. */
export function refundInForce(record: RefundRecord | null): Date | null {
  if (!record?.refundedAt) return null;
  if (record.reversedAt && record.reversedAt.getTime() >= record.refundedAt.getTime()) return null;
  return record.refundedAt;
}

/**
 * True when a refund forbids this transaction. Only something Apple signed AFTER
 * the refund may grant again: a copy signed earlier does not know of the refund,
 * and a copy of the refunded transaction signed later says "revoked" itself.
 */
export function isBlockedByRefund(record: RefundRecord | null, signedAt: Date): boolean {
  const refundedAt = refundInForce(record);
  return refundedAt !== null && signedAt.getTime() <= refundedAt.getTime();
}

interface RefundEvent {
  originalTransactionId: string;
  transactionId: string;
  environment: BillingEnvironment;
  at: Date;
}

const later = (a: Date | null, b: Date): Date => (a && a.getTime() > b.getTime() ? a : b);

/** Remember a refund. Notices can arrive in any order, so an older one never replaces a newer. */
export async function recordRefund(tx: Tx, { originalTransactionId, transactionId, environment, at }: RefundEvent): Promise<void> {
  const known = await readRefund(tx, originalTransactionId);
  if (!known) {
    await tx.appStoreRefund.create({ data: { originalTransactionId, transactionId, environment, refundedAt: at } });
    return;
  }
  if (known.transactionId === transactionId) {
    await tx.appStoreRefund.update({
      where: { originalTransactionId }, data: { refundedAt: later(known.refundedAt, at) },
    });
    return;
  }
  const inForce = refundInForce(known);
  if (inForce && inForce.getTime() > at.getTime()) return;
  await tx.appStoreRefund.update({
    where: { originalTransactionId }, data: { transactionId, environment, refundedAt: at, reversedAt: null },
  });
}

/** Remember that Apple took a refund back. It lifts the refund of that transaction and no other. */
export async function recordReversal(tx: Tx, { originalTransactionId, transactionId, environment, at }: RefundEvent): Promise<void> {
  const known = await readRefund(tx, originalTransactionId);
  if (!known) {
    // It overtook the refund it reverses. Kept, so the refund changes nothing when it comes.
    await tx.appStoreRefund.create({ data: { originalTransactionId, transactionId, environment, reversedAt: at } });
  } else if (known.transactionId === transactionId) {
    await tx.appStoreRefund.update({
      where: { originalTransactionId }, data: { reversedAt: later(known.reversedAt, at) },
    });
  }
}
