import { PlanType, Prisma } from '@prisma/client';
import { prisma } from '../../../prismaClient';
import { sendDiscordAlert } from '../../discordAlert';
import {
  applyEntitlementChangeInTransaction,
  lockOrganization,
  reconcilePlan,
  StoredSourceRow,
} from '../../entitlement/applyEntitlementChange';
import { appStoreAccessEndsAt, isLapsedAppStoreRow } from '../../entitlement/derivePlan';
import { isBlockedByRefund, lockAppleSubscription, readRefunds, refundCovering } from './refunds';
import type { VerifiedAppleTransaction } from './verifyTransaction';

export type BindResult =
  | { outcome: 'bound'; plan: PlanType; applied: boolean }
  /**
   * The subscription belongs to another workspace that still exists.
   * `boughtForCaller`: the caller paid for it and has nothing to show for it.
   */
  | { outcome: 'owned_by_other'; boughtForCaller: boolean }
  /** The purchase names no workspace, so nobody can be given it. */
  | { outcome: 'no_account_token' }
  /** Apple refunded this period after it signed this transaction. */
  | { outcome: 'refunded' };

/** What the caller of bindInTransaction does once its transaction has committed. */
export interface BoundInTransaction {
  outcome: 'bound';
  plan: PlanType;
  previousPlan: PlanType;
  applied: boolean;
  isNewPeriod: boolean;
  movedFrom: string | null;
  /** A different subscription, still running, was replaced as this workspace's row. */
  replacedLive: boolean;
}

/**
 * About sixteen statements at some 80 ms each in production. Prisma's own limit
 * of 5 s is too close to that on a cold connection.
 */
export const APPLE_TRANSACTION_OPTIONS = { timeout: 20_000, maxWait: 5_000 };

/**
 * When the stored App Store row must stay. Asked under the workspace lock.
 *
 * - Production always replaces Sandbox.
 * - Sandbox waits until the Production period is over, WHATEVER its status. A
 *   refunded Production row is INACTIVE with its end date still ahead; letting
 *   a sandbox purchase erase it would also erase the memory of the refund, and
 *   the pre-refund transaction could then be posted again.
 * - Within one environment the END DATE decides, not the signing date: an older
 *   period never shortens a live one, and a renewal or a second subscription is
 *   not lost because the device signed or posted things out of order.
 * - The signing date decides only for a subscription marked INACTIVE: the same
 *   subscription returns only with something Apple signed after that mark, for a
 *   period that is still running. The 24 hours allowed to a late renewal are for
 *   a row nobody has ended.
 */
export function mayReplaceAppleRow(
  stored: StoredSourceRow,
  incoming: Pick<VerifiedAppleTransaction, 'originalTransactionId' | 'environment' | 'expiresAt' | 'signedAt'>,
  now: Date
): boolean {
  if (stored.environment !== incoming.environment) {
    if (incoming.environment === 'PRODUCTION') return true;
    return (
      !stored.currentPeriodEnd ||
      now.getTime() >= appStoreAccessEndsAt(stored.environment, stored.currentPeriodEnd).getTime()
    );
  }
  if (stored.status === 'INACTIVE') {
    return (
      stored.externalId !== incoming.originalTransactionId ||
      !stored.lastEventAt ||
      (incoming.signedAt.getTime() >= stored.lastEventAt.getTime() && incoming.expiresAt.getTime() > now.getTime())
    );
  }
  const live = !isLapsedAppStoreRow({ source: 'APP_STORE', ...stored }, now);
  return !live || incoming.expiresAt.getTime() >= stored.currentPeriodEnd!.getTime();
}

/**
 * True when Apple ended one period of a subscription and this is a later one,
 * still running. It was paid for separately, so it counts even if Apple signed it
 * before that ending. Only its own refund could forbid it, and that has been
 * checked by the time a row is replaced.
 */
function isLaterPeriod(stored: StoredSourceRow, incoming: VerifiedAppleTransaction, now: Date): boolean {
  return (
    stored.status === 'INACTIVE' &&
    stored.externalId === incoming.originalTransactionId &&
    stored.environment === incoming.environment &&
    !!stored.currentPeriodEnd &&
    incoming.expiresAt.getTime() > stored.currentPeriodEnd.getTime() &&
    incoming.expiresAt.getTime() > now.getTime()
  );
}

/**
 * True when the workspace holding this subscription gets nothing from it any
 * more: Apple ended or refunded it, or its signed period is over.
 */
function isOver(row: Pick<StoredSourceRow, 'status' | 'environment' | 'currentPeriodEnd'>, now: Date): boolean {
  return row.status === 'INACTIVE' || isLapsedAppStoreRow({ source: 'APP_STORE', ...row }, now);
}

/**
 * Give a verified App Store subscription to a workspace. The caller must hold
 * lockAppleSubscription in the same transaction.
 *
 * WHO MAY HAVE IT. The purchase carries the workspace id it was made for
 * (appAccountToken). It must be this workspace's own, with two exceptions:
 *
 * - The named workspace no longer exists. Deleting an account deletes its
 *   workspace row, Apple keeps the subscription, and the same person signing up
 *   again gets a NEW workspace id that can never equal the old token. Then the
 *   subscription moves here, so Restore Purchases still works. A deleted id and
 *   an id that never existed look the same. That is safe, because the unique
 *   index still gives one subscription to one workspace: the first caller holds
 *   it and everyone after gets `owned_by_other`.
 * - `holderNeedsNoToken`, for Apple's own notifications: a renewal that names no
 *   workspace belongs to the one that already holds the subscription.
 *
 * MOVING. A subscription another workspace holds moves here only when that row
 * is over AND the signed token names this workspace. A refunded row moves the
 * same way, but only for a transaction Apple signed after the refund.
 */
export async function bindInTransaction(
  tx: Prisma.TransactionClient,
  organizationId: string,
  transaction: VerifiedAppleTransaction,
  now: Date,
  options: { holderNeedsNoToken?: boolean } = {}
): Promise<BoundInTransaction | Exclude<BindResult, { outcome: 'bound' }>> {
  const { originalTransactionId, environment, appAccountToken, expiresAt, signedAt } = transaction;

  const owner = await tx.subscription.findFirst({
    where: { source: 'APP_STORE', externalId: originalTransactionId },
    select: { organizationId: true, status: true, environment: true, currentPeriodEnd: true },
  });
  const isHolder = owner?.organizationId === organizationId;
  if (!appAccountToken && !(options.holderNeedsNoToken && isHolder)) return { outcome: 'no_account_token' };

  // True when Apple's own signature says this workspace bought it. A refusal then
  // leaves somebody who paid without the plan, and a person has to look; unless
  // Apple has already returned the money.
  const boughtForCaller = appAccountToken === organizationId.toLowerCase();
  const refunds = await readRefunds(tx, environment, originalTransactionId);
  const isRefunded = isBlockedByRefund(refundCovering(refunds, expiresAt, environment), signedAt);
  // The other workspace's own period was refunded after Apple signed this one.
  const isOwnerRefunded = !!owner && isBlockedByRefund(refundCovering(refunds, owner.currentPeriodEnd, environment), signedAt);

  if (owner && !isHolder && !(boughtForCaller && isOver(owner, now) && !isRefunded && !isOwnerRefunded)) {
    return { outcome: 'owned_by_other', boughtForCaller: boughtForCaller && !isRefunded };
  }
  if (appAccountToken && !boughtForCaller) {
    const named = await tx.organization.findUnique({
      where: { id: appAccountToken },
      select: { id: true },
    });
    if (named) return { outcome: 'owned_by_other', boughtForCaller };
  }
  if (isRefunded) return { outcome: 'refunded' };

  let replacedLive = false;
  const mayReplace = (stored: StoredSourceRow) => {
    const yes = mayReplaceAppleRow(stored, transaction, now) || isLaterPeriod(stored, transaction, now);
    replacedLive = yes && stored.externalId !== originalTransactionId &&
      stored.environment === environment && !isOver(stored, now);
    return yes;
  };
  let movedFrom: string | null = null;
  if (owner && !isHolder) {
    const released = await releaseFrom(tx, owner.organizationId, organizationId, originalTransactionId, mayReplace, now);
    if (released) movedFrom = owner.organizationId;
  }
  // The buyer's own row outranks this one (a live Production row against a
  // Sandbox purchase), so the other workspace's row had to stay where it is.
  if (owner && !isHolder && !movedFrom) return { outcome: 'owned_by_other', boughtForCaller };

  const result = await applyEntitlementChangeInTransaction(tx, {
    organizationId,
    source: 'APP_STORE',
    status: 'ACTIVE',
    externalId: originalTransactionId,
    environment,
    currentPeriodEnd: expiresAt,
    eventOccurredAt: signedAt,
    mayReplace,
  });

  return {
    outcome: 'bound',
    plan: result.newPlan,
    previousPlan: result.previousPlan,
    applied: result.applied,
    // Once per period, not on every repeat of the same transaction.
    isNewPeriod: owner?.currentPeriodEnd?.getTime() !== expiresAt.getTime(),
    movedFrom,
    replacedLive,
  };
}

/**
 * Take the subscription off a workspace whose row is over, so the buyer's can
 * have it. Returns false, changing nothing, when the buyer's own row must stay.
 *
 * The old workspace's plan is settled HERE. settleLapsedPlan corrects a stored
 * PRO only while a lapsed App Store row still exists; with the row gone, a
 * workspace nobody had opened since the lapse would stay PRO for good.
 */
async function releaseFrom(
  tx: Prisma.TransactionClient,
  fromOrganizationId: string,
  toOrganizationId: string,
  originalTransactionId: string,
  mayReplace: (stored: StoredSourceRow) => boolean,
  now: Date
): Promise<boolean> {
  // Always in the same order, so two moves in opposite directions cannot wait for each other.
  for (const id of [fromOrganizationId, toOrganizationId].sort()) await lockOrganization(tx, id);

  const target = await tx.subscription.findUnique({
    where: { organizationId_source: { organizationId: toOrganizationId, source: 'APP_STORE' } },
    select: { status: true, externalId: true, environment: true, currentPeriodEnd: true, lastEventAt: true },
  });
  if (target && !mayReplace(target)) return false;

  await tx.subscription.deleteMany({
    where: { organizationId: fromOrganizationId, source: 'APP_STORE', externalId: originalTransactionId },
  });
  await reconcilePlan(tx, fromOrganizationId, now);
  return true;
}

/** Log a stored purchase and check it against Paddle. Call it after the commit. Never throws. */
export async function afterBound(
  organizationId: string,
  transaction: VerifiedAppleTransaction,
  bound: BoundInTransaction
): Promise<void> {
  const { environment, expiresAt } = transaction;
  console.log(
    `[AppleBilling] ${environment} transaction -> org ${organizationId}: plan ${bound.previousPlan} -> ` +
      `${bound.plan} (${bound.applied ? 'applied' : 'stored row kept'}), ends ${expiresAt.toISOString()}` +
      (bound.movedFrom ? `, moved from org ${bound.movedFrom}` : '')
  );
  if (bound.applied && bound.isNewPeriod) await alertIfAlsoOnPaddle(organizationId, environment);
  if (bound.applied && bound.replacedLive && environment === 'PRODUCTION') {
    // One row per workspace: the earlier subscription is no longer known here, so
    // ending or refunding this one would leave a paying customer without Pro.
    console.warn(`[AppleBilling][ALERT] Org ${organizationId} has two running App Store subscriptions.`);
    void sendDiscordAlert(
      'A workspace bought a second App Store subscription while the first is still running. ' +
        'It may be paying twice. If the newer one is refunded, the workspace loses Pro until the older one is restored in the app or renews.',
      { organization_id: organizationId, environment }
    ).catch(() => {});
  }
}

/** Bind a transaction the signed-in caller posted. */
export async function bindAppleTransaction(
  organizationId: string,
  transaction: VerifiedAppleTransaction,
  now: Date = new Date()
): Promise<BindResult> {
  let result;
  try {
    result = await prisma.$transaction(async (tx) => {
      await lockAppleSubscription(tx, transaction.originalTransactionId);
      return bindInTransaction(tx, organizationId, transaction, now);
    }, APPLE_TRANSACTION_OPTIONS);
  } catch (error) {
    // The unique index has the last word on who holds a subscription.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return {
        outcome: 'owned_by_other',
        boughtForCaller: transaction.appAccountToken === organizationId.toLowerCase(),
      };
    }
    throw error;
  }
  if (result.outcome !== 'bound') return result;

  await afterBound(organizationId, transaction, result);
  return { outcome: 'bound', plan: result.plan, applied: result.applied };
}

/**
 * Apple has already charged by the time we hear of a purchase, so a workspace
 * that also pays through Paddle is accepted and a person is told. Never throws:
 * the purchase is stored, and a failed check must not report it as failed.
 */
async function alertIfAlsoOnPaddle(organizationId: string, environment: string): Promise<void> {
  try {
    const paddle = await prisma.subscription.findUnique({
      where: { organizationId_source: { organizationId, source: 'PADDLE' } },
      select: { status: true },
    });
    if (paddle?.status !== 'ACTIVE') return;
    console.warn(
      `[AppleBilling][ALERT] Org ${organizationId} has an ACTIVE Paddle subscription and bought through the App Store (${environment}).`
    );
    void sendDiscordAlert(
      'A workspace with an ACTIVE Paddle subscription also bought Pro through the App Store. ' +
        'The purchase was accepted; it may be paying twice.',
      { organization_id: organizationId, environment }
    ).catch(() => {});
  } catch (error) {
    console.warn(`[AppleBilling] Could not check org ${organizationId} for a second subscription: ${(error as Error)?.name}`);
  }
}
