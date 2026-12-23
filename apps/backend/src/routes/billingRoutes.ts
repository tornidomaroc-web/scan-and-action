import { Router } from 'express';
import { createAppleTransactionHandler, requireAppleIapEnabled } from '../controllers/appleBillingController';
import { appleTransactionLimiter } from '../middleware/rateLimits';
import { verifyAppleTransaction, VerifyAppleTransaction } from '../services/billing/apple/verifyTransaction';

/** `verify` is a parameter so a test can trust its own authority. */
export function createBillingRouter(verify: VerifyAppleTransaction): Router {
  const router = Router();
  router.post(
    '/apple/transaction',
    requireAppleIapEnabled,
    appleTransactionLimiter,
    createAppleTransactionHandler(verify)
  );
  return router;
}

export default createBillingRouter(verifyAppleTransaction);
