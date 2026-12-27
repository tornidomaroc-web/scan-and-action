import { registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isIOSApp } from './shell';

// In-App Purchase on iOS, over our own plugin (ios/App/App/StoreKitPlugin.swift).
// On the web and Android every function here does nothing and says 'unavailable'.
//
// NO SCREEN USES THIS YET (storeKit.test.ts holds that until the paywall).
//
// THE ONE RULE. A transaction is finished only after the backend accepted it.
// This file makes no request itself: the caller passes `accept`, which posts the
// signed text to POST /api/billing/apple/transaction and returns true on a 200,
// whatever plan that answer names. On false, or if it throws, the transaction
// stays unfinished and the next listenForTransactions hands it over again.

/** The backend's products.ts, exactly. */
export const PRO_MONTHLY_PRODUCT_ID = 'com.scanaction.app.pro.monthly';
export const PRO_YEARLY_PRODUCT_ID = 'com.scanaction.app.pro.yearly';
export type ProProductId = typeof PRO_MONTHLY_PRODUCT_ID | typeof PRO_YEARLY_PRODUCT_ID;

export interface StoreProduct {
  id: ProProductId;
  displayName: string;
  /** In the customer's own currency, formatted by the App Store. Show it as it is. */
  displayPrice: string;
  periodUnit?: 'day' | 'week' | 'month' | 'year' | 'unknown';
  periodCount?: number;
}

interface NativeTransaction {
  transactionId: string;
  productId: string;
  /** The text Apple signed. Never log it. */
  signedTransaction: string;
}

interface StoreKitPurchasesPlugin {
  getProducts(): Promise<{ products: StoreProduct[] }>;
  purchase(options: { productId: string; appAccountToken: string }): Promise<
    { status: 'purchased'; transaction: NativeTransaction } | { status: 'pending' | 'cancelled' }
  >;
  restore(): Promise<{ status: 'restored'; transactions: NativeTransaction[] } | { status: 'cancelled' }>;
  startTransactionUpdates(): Promise<void>;
  finish(options: { transactionId: string }): Promise<{ finished: boolean }>;
  addListener(event: 'transaction', listener: (transaction: NativeTransaction) => void): Promise<PluginListenerHandle>;
}

const StoreKitPurchases = registerPlugin<StoreKitPurchasesPlugin>('StoreKitPurchases');

/** Give the signed text to the backend. True only when the backend accepted it. */
export type AcceptTransaction = (signedTransaction: string) => Promise<boolean>;

export type PurchaseOutcome =
  | { kind: 'accepted' }
  /** Apple took the payment and the backend has not accepted it yet. It is handed over again later. */
  | { kind: 'not_accepted' }
  /** Somebody else must approve it (Ask to Buy). It arrives through listenForTransactions. */
  | { kind: 'pending' }
  | { kind: 'cancelled' }
  | { kind: 'unavailable' }
  /** `reason` is a code, never shown. */
  | { kind: 'failed'; reason: string };

export type RestoreOutcome =
  | { kind: 'restored'; found: number; accepted: number }
  | { kind: 'cancelled' }
  | { kind: 'unavailable' }
  | { kind: 'failed'; reason: string };

const failure = (err: unknown): { kind: 'failed'; reason: string } => {
  const code = (err as { code?: unknown } | null)?.code;
  return { kind: 'failed', reason: typeof code === 'string' && code ? code : 'STOREKIT_ERROR' };
};

// The same transaction can arrive twice at once, from a purchase and as an
// update. It is submitted once, and both callers get that answer.
const submitting = new Map<string, Promise<boolean>>();

function submit(transaction: NativeTransaction, accept: AcceptTransaction): Promise<boolean> {
  const { transactionId, signedTransaction } = transaction;
  const running = submitting.get(transactionId);
  if (running) return running;

  const run = (async () => {
    try {
      if ((await accept(signedTransaction)) !== true) return false;
    } catch {
      return false;
    }
    // Accepted already: a failure to finish only means it is handed over again.
    await StoreKitPurchases.finish({ transactionId }).catch(() => {});
    return true;
  })().finally(() => submitting.delete(transactionId));
  submitting.set(transactionId, run);
  return run;
}

/** The products the App Store offers here, monthly first. Empty off iOS. Throws when the App Store cannot be asked. */
export async function loadProducts(): Promise<StoreProduct[]> {
  if (!isIOSApp()) return [];
  return (await StoreKitPurchases.getProducts()).products;
}

/** Buy Pro for one workspace. `workspaceId` is the caller's own workspace UUID. Never throws. */
export async function purchasePro(
  productId: ProProductId,
  workspaceId: string,
  accept: AcceptTransaction,
): Promise<PurchaseOutcome> {
  if (!isIOSApp()) return { kind: 'unavailable' };
  try {
    const result = await StoreKitPurchases.purchase({ productId, appAccountToken: workspaceId });
    if (result.status !== 'purchased') return { kind: result.status };
    return { kind: (await submit(result.transaction, accept)) ? 'accepted' : 'not_accepted' };
  } catch (err) {
    return failure(err);
  }
}

/** Restore Purchases. Only on the person's tap: Apple may ask for their password. Never throws. */
export async function restorePurchases(accept: AcceptTransaction): Promise<RestoreOutcome> {
  if (!isIOSApp()) return { kind: 'unavailable' };
  try {
    const result = await StoreKitPurchases.restore();
    if (result.status !== 'restored') return { kind: result.status };
    const answers = await Promise.all(result.transactions.map((t) => submit(t, accept)));
    return { kind: 'restored', found: answers.length, accepted: answers.filter(Boolean).length };
  } catch (err) {
    return failure(err);
  }
}

/**
 * Renewals, approvals and purchases made outside the app, plus everything not
 * finished yet. Call it once somebody is signed in. Returns the way to stop.
 */
export async function listenForTransactions(accept: AcceptTransaction): Promise<() => Promise<void>> {
  if (!isIOSApp()) return async () => {};
  const handle = await StoreKitPurchases.addListener('transaction', (t) => void submit(t, accept));
  await StoreKitPurchases.startTransactionUpdates();
  return () => handle.remove();
}
