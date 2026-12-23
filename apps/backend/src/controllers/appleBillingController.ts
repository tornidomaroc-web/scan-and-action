import { NextFunction, Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { formatErrorForLog } from '../redaction';
import { sendDiscordAlert } from '../services/discordAlert';
import { bindAppleTransaction } from '../services/billing/apple/bindTransaction';
import { isAppleIapEnabled } from '../services/billing/apple/products';
import { AppleTransactionError, VerifiedAppleTransaction, VerifyAppleTransaction } from '../services/billing/apple/verifyTransaction';
import { effectivePlan } from '../services/entitlement/clientPlatform';

// A signed transaction carries three certificates and is about 5 KB.
const bodySchema = z.object({ signedTransaction: z.string().min(1).max(20_000) });

/** Off means off: nothing after this runs, so nothing is read or written. */
export const requireAppleIapEnabled: RequestHandler = (_req, res, next) => {
  if (!isAppleIapEnabled()) {
    res.status(503).json({ error: 'APPLE_IAP_DISABLED', message: 'App Store purchases are not available.' });
    return;
  }
  next();
};

// Subscriptions already reported. A client repeats a refused purchase at every
// launch, and one account must not be able to bury the alert channel. In memory,
// like the rate limits: one instance, and a restart costs one repeated alert.
const alerted = new Set<string>();
const MAX_ALERTED = 1_000;

/** Tell a person, once per subscription, that a paid purchase was not applied. */
function alertPaidButRefused(message: string, organizationId: string, transaction: VerifiedAppleTransaction): void {
  console.warn(`[AppleBilling][ALERT] ${message} org=${organizationId} environment=${transaction.environment}`);
  if (alerted.has(transaction.originalTransactionId)) return;
  if (alerted.size >= MAX_ALERTED) alerted.clear();
  alerted.add(transaction.originalTransactionId);
  void sendDiscordAlert(message, {
    organization_id: organizationId,
    environment: transaction.environment,
  }).catch(() => {});
}

/**
 * POST /api/billing/apple/transaction  { signedTransaction }
 *
 *   200  stored for the caller's workspace (a repeat is 200 too)
 *   400  no signedTransaction in the body
 *   401  APPLE_TRANSACTION_INVALID: not signed by Apple for this app. `reason`
 *        invalid_certificate can also mean an old copy whose signing certificate
 *        has expired: the client should fetch a fresh one and post again
 *   403  APPLE_ACCOUNT_TOKEN_MISSING: the purchase names no workspace
 *   409  APPLE_SUBSCRIPTION_OWNED: it belongs to another live workspace
 *   422  APPLE_TRANSACTION_NOT_ELIGIBLE: genuine, but expired, revoked,
 *        refunded since it was signed, superseded or not one of our products
 *   503  APPLE_IAP_DISABLED, or APPLE_VERIFICATION_UNAVAILABLE (retry)
 *
 * The workspace comes only from req.user. The signed transaction is never
 * logged, on any path.
 */
export function createAppleTransactionHandler(verify: VerifyAppleTransaction): RequestHandler {
  return async (req: Request, res: Response, next: NextFunction) => {
    const organizationId = req.user?.organizationId;
    if (!organizationId) return res.status(403).json({ error: 'NO_WORKSPACE' });

    const body = bodySchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: 'SIGNED_TRANSACTION_REQUIRED' });

    try {
      const transaction = await verify(body.data.signedTransaction);
      const result = await bindAppleTransaction(organizationId, transaction);

      if (result.outcome === 'owned_by_other') {
        if (result.boughtForCaller) {
          alertPaidButRefused(
            'App Store purchase NOT applied: bought for this workspace, but the subscription is held by another one.',
            organizationId, transaction
          );
        } else {
          console.warn(`[AppleBilling] Refused for org ${organizationId}: owned by another workspace`);
        }
        return res.status(409).json({
          error: 'APPLE_SUBSCRIPTION_OWNED',
          message: 'This subscription belongs to another workspace.',
        });
      }
      if (result.outcome === 'refunded') {
        console.warn(`[AppleBilling] Refused for org ${organizationId}: refunded after it was signed`);
        return res.status(422).json({ error: 'APPLE_TRANSACTION_NOT_ELIGIBLE', reason: 'refunded' });
      }
      if (result.outcome === 'no_account_token') {
        alertPaidButRefused('App Store purchase NOT applied: it names no workspace.', organizationId, transaction);
        return res.status(403).json({
          error: 'APPLE_ACCOUNT_TOKEN_MISSING',
          message: 'This purchase is not linked to a workspace.',
        });
      }

      return res.status(200).json({
        plan: effectivePlan(result.plan, req),
        productId: transaction.productId,
        environment: transaction.environment,
        expiresAt: transaction.expiresAt.toISOString(),
        applied: result.applied,
      });
    } catch (error) {
      if (error instanceof AppleTransactionError) {
        console.warn(`[AppleBilling] Refused for org ${organizationId}: ${error.message}`);
        if (error.kind === 'unavailable') {
          return res.status(503).json({ error: 'APPLE_VERIFICATION_UNAVAILABLE' });
        }
        if (error.kind === 'ineligible') {
          return res.status(422).json({ error: 'APPLE_TRANSACTION_NOT_ELIGIBLE', reason: error.reason });
        }
        return res.status(401).json({ error: 'APPLE_TRANSACTION_INVALID', reason: error.reason });
      }
      console.error(`[AppleBilling] Failed for org ${organizationId}:`, formatErrorForLog(error));
      next(error);
    }
  };
}
