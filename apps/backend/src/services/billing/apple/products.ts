/**
 * What this backend accepts from the App Store: which app, and which products.
 *
 * Committed for the reason paddlePrices.ts gives: these values must agree with
 * App Store Connect and with the app, and a dashboard variable is where no
 * review or test can see them drift. None of them is a secret.
 *
 * The product ids must be entered in App Store Connect exactly as written. A
 * deleted product id can never be used again there, so a rename means a new id.
 */

export const APPLE_BUNDLE_ID = 'com.scanaction.app';

/** App Store Connect's numeric app id. The verifier requires it in Production. */
export const APPLE_APP_ID = 6816574766;

export const APPLE_PRO_MONTHLY_PRODUCT_ID = 'com.scanaction.app.pro.monthly';
export const APPLE_PRO_YEARLY_PRODUCT_ID = 'com.scanaction.app.pro.yearly';

/** Product ids that may grant PRO. */
export const APPLE_PRO_PRODUCT_IDS: ReadonlySet<string> = new Set([
  APPLE_PRO_MONTHLY_PRODUCT_ID,
  APPLE_PRO_YEARLY_PRODUCT_ID,
]);

/**
 * The switch. Read at call time, so the value in force is the process's own.
 * Anything but the word "true" is off.
 */
export function isAppleIapEnabled(): boolean {
  return process.env.APPLE_IAP_ENABLED?.trim().toLowerCase() === 'true';
}
