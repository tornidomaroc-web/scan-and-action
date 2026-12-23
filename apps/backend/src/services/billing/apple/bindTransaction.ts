import { PlanType, Prisma } from '@prisma/client';
import { prisma } from '../../../prismaClient';
import { sendDiscordAlert } from '../../discordAlert';
import { applyEntitlementChange, StoredSourceRow } from '../../entitlement/applyEntitlementChange';
import { appStoreAccessEndsAt, isLapsedAppStoreRow } from '../../entitlement/derivePlan';
import type { VerifiedAppleTransaction } from './verifyTransaction';

export type BindResult =
  | { outcome: 'bound'; plan: PlanType; applied: boolean }
  /** The subscription belongs to another workspace that still exists. */
  | { outcome: 'owned_by_other'; boughtForCaller: boolean }
  /** The purchase names no workspace, so nobody can be given it. */
  | { outcome: 'no_account_token' };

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
 *   subscription returns only with something Apple signed after that mark.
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
      incoming.signedAt.getTime() >= stored.lastEventAt.getTime()
    );
  }
  const live = !isLapsedAppStoreRow({ source: 'APP_STORE', ...stored }, now);
  return !live || incoming.expiresAt.getTime() >= stored.currentPeriodEnd!.getTime();
}

/**
 * Give a verified App Store subscription to the caller's workspace.
 *
 * WHO MAY HAVE IT. The purchase carries the workspace id it was made for
 * (appAccountToken). It must be the caller's own. The one exception is a
 * workspace that no longer exists: deleting an account deletes its workspace
 * row, Apple keeps the subscription, and the same person signing up again gets
 * a NEW workspace id that can never equal the old token. Then the subscription
 * moves to the caller, so Restore Purchases still works.
 *
 * A deleted id and an id that never existed look the same here. That is safe,
 * because the unique index still gives one subscription to one workspace: the
 * first caller holds it and everyone after gets `owned_by_other`.
 */
export async function bindAppleTransaction(
  organizationId: string,
  transaction: VerifiedAppleTransaction,
  now: Date = new Date()
): Promise<BindResult> {
  const { originalTransactionId, environment, appAccountToken, expiresAt, signedAt } = transaction;

  if (!appAccountToken) return { outcome: 'no_account_token' };

  const owner = await prisma.subscription.findFirst({
    where: { source: 'APP_STORE', externalId: originalTransactionId },
    select: { organizationId: true, currentPeriodEnd: true },
  });
  // True when Apple's own signature says the caller bought this. A refusal then
  // leaves somebody who paid without the plan, and a person has to look.
  const boughtForCaller = appAccountToken === organizationId.toLowerCase();
  if (owner && owner.organizationId !== organizationId) return { outcome: 'owned_by_other', boughtForCaller };

  if (!boughtForCaller) {
    const named = await prisma.organization.findUnique({
      where: { id: appAccountToken },
      select: { id: true },
    });
    if (named) return { outcome: 'owned_by_other', boughtForCaller };
  }

  let result;
  try {
    result = await applyEntitlementChange({
      organizationId,
      source: 'APP_STORE',
      status: 'ACTIVE',
      externalId: originalTransactionId,
      environment,
      currentPeriodEnd: expiresAt,
      eventOccurredAt: signedAt,
      mayReplace: (stored) => mayReplaceAppleRow(stored, transaction, now),
    });
  } catch (error) {
    // Two workspaces posted it at the same moment and the other one committed.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { outcome: 'owned_by_other', boughtForCaller };
    }
    throw error;
  }

  console.log(
    `[AppleBilling] ${environment} transaction -> org ${organizationId}: plan ${result.previousPlan} -> ` +
      `${result.newPlan} (${result.applied ? 'applied' : 'stored row kept'}), ends ${expiresAt.toISOString()}`
  );

  // Once per period, not on every repeat of the same transaction.
  const isNewPeriod = owner?.currentPeriodEnd?.getTime() !== expiresAt.getTime();
  if (result.applied && isNewPeriod) await alertIfAlsoOnPaddle(organizationId, environment);

  return { outcome: 'bound', plan: result.newPlan, applied: result.applied };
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
