import { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { formatErrorForLog } from '../redaction';
import { sendDiscordAlert } from '../services/discordAlert';
import { applyAppleNotification } from '../services/billing/apple/applyNotification';
import type { VerifiedAppleNotification, VerifyAppleNotification } from '../services/billing/apple/verifyNotification';
import { AppleTransactionError } from '../services/billing/apple/verifyTransaction';

// The payload carries two signed parts and three certificate chains: about 15 KB.
const bodySchema = z.object({ signedPayload: z.string().min(1).max(200_000) });

// Failures already reported. Apple sends a failed notification again five times,
// and one that keeps failing must not alert each time. In memory, as in
// appleBillingController.ts: a restart costs one repeated alert.
const reported = new Set<string>();
const MAX_REPORTED = 1_000;

function reportFailure(notification: VerifiedAppleNotification): void {
  if (reported.has(notification.uuid)) return;
  if (reported.size >= MAX_REPORTED) reported.clear();
  reported.add(notification.uuid);
  void sendDiscordAlert('App Store notification FAILED (HTTP 500). Apple retries in Production, never in Sandbox.', {
    notification: notification.type,
    notification_uuid: notification.uuid,
    environment: notification.environment,
  }).catch(() => {});
}

/**
 * POST /api/webhook/apple  { signedPayload }   (App Store Server Notifications V2)
 *
 *   200  handled, already handled, or nothing to do
 *   400  no signedPayload in the body
 *   401  APPLE_NOTIFICATION_INVALID: not signed by Apple for this app
 *   500  processing failed and nothing was stored
 *   503  APPLE_IAP_DISABLED (requireAppleIapEnabled), or
 *        APPLE_VERIFICATION_UNAVAILABLE
 *
 * Apple sends a notification again after any 4xx or 5xx: five times over about
 * six and a half days in Production, and NEVER in Sandbox. So a purchase nobody
 * can be given answers 200 and alerts a person; sending it again would not help.
 *
 * The payload is never logged, on any path.
 */
export function createAppleNotificationHandler(verify: VerifyAppleNotification): RequestHandler {
  return async (req: Request, res: Response) => {
    const body = bodySchema.safeParse(req.body);
    if (!body.success) return res.status(400).json({ error: 'SIGNED_PAYLOAD_REQUIRED' });

    let notification: VerifiedAppleNotification;
    try {
      notification = await verify(body.data.signedPayload);
    } catch (error) {
      if (error instanceof AppleTransactionError && error.kind === 'invalid') {
        console.warn(`[AppleNotification] Refused: ${error.message}`);
        return res.status(401).json({ error: 'APPLE_NOTIFICATION_INVALID', reason: error.reason });
      }
      console.warn('[AppleNotification] Could not verify, asking for a retry:', formatErrorForLog(error));
      return res.status(503).json({ error: 'APPLE_VERIFICATION_UNAVAILABLE' });
    }

    try {
      return res.status(200).json({ outcome: await applyAppleNotification(notification) });
    } catch (error) {
      console.error(
        `[AppleNotification] ${notification.type} (${notification.uuid}) failed:`, formatErrorForLog(error)
      );
      reportFailure(notification);
      return res.status(500).json({ error: 'APPLE_NOTIFICATION_FAILED' });
    }
  };
}
