/**
 * What each App Store Server Notification does to a subscription. Every other
 * type is answered 200, logged, and writes nothing: Apple adds types over time,
 * and one we do not know must not move a plan in either direction.
 *
 * https://developer.apple.com/documentation/appstoreservernotifications/notificationtype
 */
export type NotificationEffect =
  /** Paid: active until the signed end date. */
  | 'grant'
  /** Over: inactive now. */
  | 'end'
  /** Money returned: remembered, and inactive now if it covers the stored period. */
  | 'refund'
  /** The refund was taken back: active again until the signed end date. */
  | 'reverse_refund'
  /** The renewal charge failed: active until the period, or Apple's grace period, ends. */
  | 'billing_failure';

const EFFECTS: ReadonlyMap<string, NotificationEffect> = new Map<string, NotificationEffect>([
  ['SUBSCRIBED', 'grant'],
  ['DID_RENEW', 'grant'],
  ['OFFER_REDEEMED', 'grant'],
  ['EXPIRED', 'end'],
  ['GRACE_PERIOD_EXPIRED', 'end'],
  ['REFUND', 'refund'],
  ['REVOKE', 'refund'],
  ['REFUND_REVERSED', 'reverse_refund'],
  ['DID_FAIL_TO_RENEW', 'billing_failure'],
]);

export function notificationEffect(type: string): NotificationEffect | null {
  return EFFECTS.get(type) ?? null;
}
