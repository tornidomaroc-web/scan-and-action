import { Prisma } from '@prisma/client';
import { prisma } from '../../../prismaClient';
import { sendDiscordAlert } from '../../discordAlert';
import { applyEntitlementChangeInTransaction, EntitlementChangeInput, StoredSourceRow } from '../../entitlement/applyEntitlementChange';
import { afterBound, APPLE_TRANSACTION_OPTIONS, bindInTransaction, BoundInTransaction } from './bindTransaction';
import type { NotificationEffect } from './notificationEffect';
import { isBlockedByRefund, lockAppleSubscription, readRefunds, recordRefund, recordReversal, refundCovering, refundCovers } from './refunds';
import type { VerifiedAppleNotification } from './verifyNotification';
import { AppleTransactionError, normalizeAccountToken, readVerifiedPayload, VerifiedAppleTransaction } from './verifyTransaction';

type Tx = Prisma.TransactionClient;

export type NotificationOutcome =
  /** A type that changes nothing. Nothing was written, not even the event. */
  | 'ignored'
  /** This notificationUUID was already handled. */
  | 'duplicate'
  | 'applied'
  /** Genuine, and the stored state is already newer, or there is nothing to change. */
  | 'unchanged'
  /** Paid for, and no workspace could be given it. A person has been told. */
  | 'refused';

interface Handled {
  outcome: Exclude<NotificationOutcome, 'ignored' | 'duplicate'>;
  organizationId: string | null;
  detail?: string;
  bound?: { transaction: VerifiedAppleTransaction; result: BoundInTransaction };
}

/** What the handlers need of the transaction inside the notification, whatever its state. */
interface Subject {
  originalTransactionId: string;
  transactionId: string;
}

/**
 * Apply one verified notification.
 *
 * The event row is written in the SAME database transaction as the change. A
 * failure rolls both back, so Apple's retry is processed; there is no claim to
 * release and none that can be left behind.
 */
export async function applyAppleNotification(
  notification: VerifiedAppleNotification,
  now: Date = new Date()
): Promise<NotificationOutcome> {
  const { uuid, type, subtype, environment, effect } = notification;
  const name = subtype ? `${type}/${subtype}` : type;
  if (!effect) {
    console.log(`[AppleNotification] ${name} (${uuid}, ${environment}) changes nothing here`);
    return 'ignored';
  }

  const { originalTransactionId, transactionId } = notification.transaction ?? {};
  if (!originalTransactionId || !transactionId) throw new Error(`${name} carries no transaction`);
  const subject = { originalTransactionId, transactionId };

  const handled = await prisma.$transaction(async (tx): Promise<Handled | null> => {
    const claimed = await tx.webhookEvent.createMany({
      data: [{ id: `appstore:${uuid}`, eventType: name }],
      skipDuplicates: true,
    });
    if (claimed.count === 0) return null;
    await lockAppleSubscription(tx, originalTransactionId);
    return HANDLERS[effect](tx, notification, subject, now);
  }, APPLE_TRANSACTION_OPTIONS);

  if (!handled) {
    console.log(`[AppleNotification] Duplicate delivery skipped: ${name} (${uuid})`);
    return 'duplicate';
  }

  const { outcome, organizationId, detail, bound } = handled;
  console.log(
    `[AppleNotification] ${name} (${uuid}, ${environment}) -> org ${organizationId ?? 'none'}: ${outcome}` +
      (detail ? ` (${detail})` : '')
  );
  if (bound && organizationId) await afterBound(organizationId, bound.transaction, bound.result);
  if (outcome === 'refused') {
    console.warn(`[AppleNotification][ALERT] Paid App Store event NOT applied: ${detail} (${uuid})`);
    void sendDiscordAlert('Paid App Store event NOT applied: somebody paid, and this purchase gave no workspace anything.', {
      reason: detail,
      notification: name,
      notification_uuid: uuid,
      organization_id: organizationId,
      environment,
    }).catch(() => {});
  }
  return outcome;
}

type Handler = (tx: Tx, notification: VerifiedAppleNotification, subject: Subject, now: Date) => Promise<Handled>;

const HANDLERS: Record<NotificationEffect, Handler> = {
  grant: (tx, notification, _subject, now) => grant(tx, notification, now),

  end: (tx, notification, subject) => {
    const { transaction, renewalInfo, signedAt } = notification;
    const ended = Math.max(transaction?.expiresDate ?? 0, renewalInfo?.gracePeriodExpiresDate ?? 0);
    return markStoredRow(tx, notification, subject, { status: 'INACTIVE' }, (stored) => {
      // A later period, still running when Apple signed this, was bought since.
      const end = stored.currentPeriodEnd?.getTime() ?? 0;
      return !(end > ended && end > signedAt.getTime()) && isInOrder(stored, signedAt);
    });
  },

  refund: async (tx, notification, subject) => {
    const { environment, signedAt } = notification;
    const periodEnd = refundedPeriodEnd(notification);
    // Remembered even when no workspace holds the subscription.
    await recordRefund(tx, { ...subject, environment, periodEnd, at: signedAt });
    const refunds = await readRefunds(tx, environment, subject.originalTransactionId);
    if (!isBlockedByRefund(refundCovering(refunds, periodEnd, environment), signedAt)) {
      return { outcome: 'unchanged', organizationId: null, detail: 'refund already reversed' };
    }
    // It ends the row only if it covers the stored period. A later one was paid
    // for separately and runs on.
    return markStoredRow(tx, notification, subject, { status: 'INACTIVE' }, (stored) =>
      refundCovers(periodEnd, stored.currentPeriodEnd, environment) && isInOrder(stored, signedAt));
  },

  reverse_refund: async (tx, notification, subject, now) => {
    const { environment, signedAt } = notification;
    await recordReversal(tx, { ...subject, environment, periodEnd: refundedPeriodEnd(notification), at: signedAt });
    // The period the refund ended comes back with the end date it had, a grace
    // period included, unless another refund covers it. The refund records settle
    // the order here, not the row's last event.
    const refunds = await readRefunds(tx, environment, subject.originalTransactionId);
    const restored = await markStoredRow(tx, notification, subject, { status: 'ACTIVE' }, (stored) =>
      !refundCovering(refunds, stored.currentPeriodEnd, environment) && stored.status === 'INACTIVE' &&
      !!stored.currentPeriodEnd && stored.currentPeriodEnd.getTime() > now.getTime());
    const granted = await grant(tx, notification, now);
    return restored.outcome === 'applied' && granted.outcome !== 'applied' ? restored : granted;
  },

  billing_failure: (tx, notification, subject) => {
    const { transaction, renewalInfo, subtype } = notification;
    const end = subtype === 'GRACE_PERIOD' ? renewalInfo?.gracePeriodExpiresDate : transaction?.expiresDate;
    if (!Number.isFinite(end)) throw new Error('DID_FAIL_TO_RENEW carries no end date');
    // Only the date moves, and only forward: a row that was ended or refunded is
    // not brought back, and a notice about an old period does not shorten a new
    // one. The order of signing does not matter for that, and Apple's retry of a
    // grace period can come after the app has posted the same period again.
    return markStoredRow(tx, notification, subject, { status: 'ACTIVE', currentPeriodEnd: new Date(end as number) },
      (stored) => stored.status === 'ACTIVE' && (stored.currentPeriodEnd?.getTime() ?? 0) <= (end as number));
  },
};

/** When the refunded period ends, as Apple signed it. */
function refundedPeriodEnd({ transaction }: VerifiedAppleNotification): Date | null {
  return Number.isFinite(transaction?.expiresDate) ? new Date(transaction!.expiresDate as number) : null;
}

/** Refusals that mean a customer was charged for something this backend cannot give. */
const PAID_BUT_UNREADABLE = new Set(['unknown_product', 'not_a_subscription', 'incomplete']);

async function grant(tx: Tx, notification: VerifiedAppleNotification, now: Date): Promise<Handled> {
  // Apple has just said the refund no longer stands, so an old revocation date does not count.
  const payload = notification.effect === 'reverse_refund'
    ? { ...notification.transaction!, revocationDate: undefined }
    : notification.transaction!;

  let transaction: VerifiedAppleTransaction;
  try {
    transaction = readVerifiedPayload(payload, notification.environment, now);
  } catch (error) {
    if (!(error instanceof AppleTransactionError)) throw error;
    const outcome = PAID_BUT_UNREADABLE.has(error.reason) ? 'refused' : 'unchanged';
    return { outcome, organizationId: normalizeAccountToken(payload.appAccountToken), detail: error.reason };
  }

  // The workspace the purchase names, if it still exists; else the one that holds it.
  const { appAccountToken, originalTransactionId } = transaction;
  const named = appAccountToken
    ? await tx.organization.findUnique({ where: { id: appAccountToken }, select: { id: true } }) : null;
  const holder = named ?? await findHolder(tx, originalTransactionId);
  if (!holder) {
    return {
      outcome: 'refused',
      organizationId: appAccountToken,
      detail: appAccountToken ? 'its workspace no longer exists' : 'it names no workspace and none holds it',
    };
  }

  const result = await bindInTransaction(tx, holder.id, transaction, now, { holderNeedsNoToken: true });
  if (result.outcome === 'bound') {
    // Paid for and running, yet the stored row stays: it ends later (two
    // subscriptions, or a shorter plan bought after a refund we have not heard
    // of), or Apple signed an ending after this purchase.
    if (!result.applied && transaction.environment === 'PRODUCTION' && transaction.expiresAt.getTime() > now.getTime()) {
      return { outcome: 'refused', organizationId: holder.id, detail: 'a later end or a later ending is already stored' };
    }
    return { outcome: result.applied ? 'applied' : 'unchanged', organizationId: holder.id, bound: { transaction, result } };
  }
  // A refund that came later than this purchase: the money went back.
  const returned = result.outcome === 'refunded' || (result.outcome === 'owned_by_other' && !result.boughtForCaller);
  return { outcome: returned ? 'unchanged' : 'refused', organizationId: holder.id, detail: result.outcome };
}

async function findHolder(tx: Tx, originalTransactionId: string): Promise<{ id: string } | null> {
  const row = await tx.subscription.findFirst({
    where: { source: 'APP_STORE', externalId: originalTransactionId },
    select: { organizationId: true },
  });
  return row && { id: row.organizationId };
}

/** False when the row already reflects something Apple signed later. */
function isInOrder(stored: StoredSourceRow, signedAt: Date): boolean {
  return !stored.lastEventAt || signedAt.getTime() >= stored.lastEventAt.getTime();
}

/**
 * Change the row of the workspace that holds this subscription, if `allowed`
 * agrees. It never creates a row, and never touches one of the other environment.
 */
async function markStoredRow(
  tx: Tx,
  notification: VerifiedAppleNotification,
  subject: Subject,
  change: Pick<EntitlementChangeInput, 'status' | 'currentPeriodEnd'>,
  allowed: (stored: StoredSourceRow) => boolean
): Promise<Handled> {
  const holder = await findHolder(tx, subject.originalTransactionId);
  if (!holder) return { outcome: 'unchanged', organizationId: null, detail: 'no workspace holds it' };

  const { environment, signedAt } = notification;
  // Only an ending moves the row's clock. A notice that brings no new payment
  // must not make a refund signed before it, and delivered after it, look old.
  const clock = change.status === 'INACTIVE' ? { eventOccurredAt: signedAt } : {};
  const { applied } = await applyEntitlementChangeInTransaction(tx, {
    organizationId: holder.id,
    source: 'APP_STORE',
    ...clock,
    ...change,
    mayReplace: (stored) =>
      stored.externalId === subject.originalTransactionId &&
      stored.environment === environment &&
      allowed(stored),
  });
  return { outcome: applied ? 'applied' : 'unchanged', organizationId: holder.id };
}
