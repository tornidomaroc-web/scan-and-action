import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

// ============================================================================
// The In-App Purchase bridge (src/native/storeKit.ts over StoreKitPlugin.swift):
//
//   1. the product ids are the backend's, in all five places that write them;
//   2. nothing in the app uses the bridge yet;
//   3. a transaction is finished only after `accept` returned true;
//   4. the web and Android never reach the native plugin.
//
// What needs Apple's own code (loading, buying, restoring, an update arriving)
// runs in a simulator: .github/storekit-probe, job "storekit" of ios-audit.yml.
// ============================================================================

const FRONTEND = join(__dirname, '..');
const read = (...path: string[]) => readFileSync(join(FRONTEND, ...path), 'utf8');

const h = vi.hoisted(() => ({
  platform: 'ios' as 'ios' | 'android' | 'web',
  calls: [] as string[],
  listener: null as null | ((t: unknown) => void),
  purchase: null as unknown,
  restore: null as unknown,
  finishFails: false,
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => h.platform, isNativePlatform: () => h.platform !== 'web' },
  registerPlugin: () => ({
    getProducts: async () => { h.calls.push('getProducts'); return { products: [{ id: 'p' }] }; },
    purchase: async (o: { productId: string; appAccountToken: string }) => {
      h.calls.push(`purchase ${o.productId} ${o.appAccountToken}`);
      if (h.purchase instanceof Error) throw h.purchase;
      return h.purchase;
    },
    restore: async () => { h.calls.push('restore'); return h.restore; },
    startTransactionUpdates: async () => { h.calls.push('start'); },
    finish: async (o: { transactionId: string }) => {
      h.calls.push(`finish ${o.transactionId}`);
      if (h.finishFails) throw new Error('no');
      return { finished: true };
    },
    addListener: async (event: string, fn: (t: unknown) => void) => {
      h.calls.push(`listen ${event}`);
      h.listener = fn;
      return { remove: async () => { h.listener = null; } };
    },
  }),
}));
vi.mock('@capacitor/status-bar', () => ({ StatusBar: {}, Style: {} }));
vi.mock('@capacitor/splash-screen', () => ({ SplashScreen: {} }));

import {
  listenForTransactions, loadProducts, purchasePro, restorePurchases, PRO_MONTHLY_PRODUCT_ID, PRO_YEARLY_PRODUCT_ID,
} from '../src/native/storeKit';

const WORKSPACE = '0b0f6a52-6c1e-4d5a-9a57-1f0c3a1f7e11';
const tx = (id: string) => ({ transactionId: id, productId: PRO_MONTHLY_PRODUCT_ID, signedTransaction: `signed-${id}` });

beforeEach(() => {
  Object.assign(h, { platform: 'ios', calls: [], listener: null, finishFails: false });
  h.purchase = { status: 'purchased', transaction: tx('1') };
  h.restore = { status: 'restored', transactions: [tx('1'), tx('2')] };
});

describe('1. one pair of product ids', () => {
  const products = read('..', 'backend', 'src', 'services', 'billing', 'apple', 'products.ts');
  const backend = [...products.matchAll(/^export const APPLE_PRO_(?:MONTHLY|YEARLY)_PRODUCT_ID = '([^']+)';$/gm)].map((m) => m[1]);
  // Every string shaped like one of our product ids, so an extra one is seen too.
  const idsIn = (text: string) => [...text.matchAll(/["'](com\.scanaction\.app\.[\w.]+)["']/g)].map((m) => m[1]);

  it('the backend names exactly two (positive control)', () => {
    expect(backend).toHaveLength(2);
    expect(new Set(backend).size).toBe(2);
  });
  it('storeKit.ts, StoreKitPlugin.swift, the simulator test store and its test carry the same two, monthly first', () => {
    expect([PRO_MONTHLY_PRODUCT_ID, PRO_YEARLY_PRODUCT_ID]).toEqual(backend);
    expect(idsIn(read('src', 'native', 'storeKit.ts'))).toEqual(backend);
    expect(idsIn(read('ios', 'App', 'App', 'StoreKitPlugin.swift'))).toEqual(backend);
    expect(idsIn(read('..', '..', '.github', 'storekit-probe', 'Pro.storekit'))).toEqual(backend);
    expect(idsIn(read('..', '..', '.github', 'storekit-probe', 'StoreKitPluginTests.swift'))).toEqual(backend);
  });
});

describe('2. nothing in the app uses the bridge yet', () => {
  const sources = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? sources(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []);
  const src = join(FRONTEND, 'src');
  // Any way to reach it: import, export from, import(), or the plugin's own name.
  const uses = (text: string) => /['"`][^'"`\n]*\/storeKit(\.ts)?['"`]|StoreKitPurchases/.test(text);

  it('no file under src/ names it but itself', () => {
    const files = sources(src);
    expect(files.length).toBeGreaterThan(50);
    expect(files.filter((f) => uses(readFileSync(f, 'utf8'))).map((f) => relative(src, f).split(sep).join('/')))
      .toEqual(['native/storeKit.ts']);
  });
  it('CONTROL: the search finds each way of importing it', () => {
    for (const line of [
      "import { purchasePro } from '../native/storeKit';",
      'export * from "./storeKit";',
      "const kit = await import('../native/storeKit.ts');",
      "registerPlugin('StoreKitPurchases')",
    ]) expect(uses(line), line).toBe(true);
    expect(uses("import { isIOSApp } from '../native/shell';")).toBe(false);
  });
});

describe('3. finished only after the backend accepted it', () => {
  it('accepted: the signed text goes to accept, and finish comes after its answer', async () => {
    const accept = vi.fn(async (signed: string) => { h.calls.push(`accept ${signed}`); return true; });
    expect(await purchasePro(PRO_MONTHLY_PRODUCT_ID, WORKSPACE, accept)).toEqual({ kind: 'accepted' });
    expect(h.calls).toEqual([`purchase ${PRO_MONTHLY_PRODUCT_ID} ${WORKSPACE}`, 'accept signed-1', 'finish 1']);
  });
  it.each([
    ['false', async () => false],
    ['a throw', async () => { throw new Error('offline'); }],
    ['a truthy value that is not true', (async () => 'yes') as unknown as () => Promise<boolean>],
  ])('refused by %s: never finished', async (_name, accept) => {
    expect(await purchasePro(PRO_MONTHLY_PRODUCT_ID, WORKSPACE, accept)).toEqual({ kind: 'not_accepted' });
    expect(h.calls.filter((c) => c.startsWith('finish'))).toEqual([]);
  });
  it('a failure to finish does not undo an accepted purchase', async () => {
    h.finishFails = true;
    expect(await purchasePro(PRO_MONTHLY_PRODUCT_ID, WORKSPACE, async () => true)).toEqual({ kind: 'accepted' });
  });
  it.each(['pending', 'cancelled'] as const)('%s: nothing is submitted', async (status) => {
    h.purchase = { status };
    const accept = vi.fn(async () => true);
    expect(await purchasePro(PRO_YEARLY_PRODUCT_ID, WORKSPACE, accept)).toEqual({ kind: status });
    expect(accept).not.toHaveBeenCalled();
  });
  it('a native refusal comes back as its code', async () => {
    h.purchase = Object.assign(new Error('x'), { code: 'INVALID_ACCOUNT_TOKEN' });
    expect(await purchasePro(PRO_MONTHLY_PRODUCT_ID, 'nope', async () => true)).toEqual({ kind: 'failed', reason: 'INVALID_ACCOUNT_TOKEN' });
  });
  it('restore: each one is judged on its own', async () => {
    const outcome = await restorePurchases(async (signed) => signed === 'signed-2');
    expect(outcome).toEqual({ kind: 'restored', found: 2, accepted: 1 });
    expect(h.calls.filter((c) => c.startsWith('finish'))).toEqual(['finish 2']);
  });
  it('an update: listening starts before the native side does, and the same transaction twice is submitted once', async () => {
    const accept = vi.fn(async () => { await new Promise((r) => setTimeout(r, 5)); return true; });
    const stop = await listenForTransactions(accept);
    expect(h.calls).toEqual(['listen transaction', 'start']);
    h.listener!(tx('7'));
    h.listener!(tx('7'));
    await vi.waitFor(() => expect(h.calls).toContain('finish 7'));
    expect(accept).toHaveBeenCalledTimes(1);
    // Once settled it may come again, as it does after a refusal.
    h.listener!(tx('7'));
    await vi.waitFor(() => expect(accept).toHaveBeenCalledTimes(2));
    await stop();
    expect(h.listener).toBeNull();
  });
});

describe('3b. one person never gets another one\'s answer', () => {
  it('a submission still under way for the previous person is not reused', async () => {
    let release!: () => void;
    const first = vi.fn(() => new Promise<boolean>((r) => { release = () => r(true); }));
    const second = vi.fn(async () => false);
    h.restore = { status: 'restored', transactions: [tx('9')] };
    const running = restorePurchases(first);
    await vi.waitFor(() => expect(first).toHaveBeenCalled());
    expect(await restorePurchases(second)).toEqual({ kind: 'restored', found: 1, accepted: 0 });
    expect(second).toHaveBeenCalledTimes(1);
    release();
    expect(await running).toEqual({ kind: 'restored', found: 1, accepted: 1 });
  });
});

describe('4. the web and Android never reach the plugin', () => {
  it.each(['web', 'android'] as const)('%s', async (platform) => {
    h.platform = platform;
    const accept = vi.fn(async () => true);
    expect(await loadProducts()).toEqual([]);
    expect(await purchasePro(PRO_MONTHLY_PRODUCT_ID, WORKSPACE, accept)).toEqual({ kind: 'unavailable' });
    expect(await restorePurchases(accept)).toEqual({ kind: 'unavailable' });
    await (await listenForTransactions(accept))();
    expect(h.calls).toEqual([]);
    expect(accept).not.toHaveBeenCalled();
  });
  it('CONTROL ios: the same calls do reach it', async () => {
    expect(await loadProducts()).toHaveLength(1);
    expect(h.calls).toEqual(['getProducts']);
  });
});
