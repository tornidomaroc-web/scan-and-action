import { describe, expect, it } from 'vitest';
import { derivePlan, SubscriptionState } from './derivePlan';
import { mayReplaceAppleRow } from '../billing/apple/bindTransaction';

const NOW = new Date('2027-01-15T12:00:00.000Z');
const at = (ms: number) => new Date(NOW.getTime() + ms);
const DAY = 24 * 60 * 60 * 1000;
const apple = (over: Partial<SubscriptionState> = {}): SubscriptionState => ({
  status: 'ACTIVE', source: 'APP_STORE', environment: 'SANDBOX', currentPeriodEnd: at(1000), ...over,
});

describe('derivePlan enforces the end date of an App Store row only', () => {
  it('Sandbox: PRO one second before, FREE at the instant and one second after', () => {
    expect(derivePlan(null, [apple()], NOW)).toBe('PRO');
    expect(derivePlan(null, [apple({ currentPeriodEnd: NOW })], NOW)).toBe('FREE');
    expect(derivePlan(null, [apple({ currentPeriodEnd: at(-1000) })], NOW)).toBe('FREE');
  });
  it('Production: 24 hours of tolerance, then FREE', () => {
    const p = (ms: number) => derivePlan(null, [apple({ environment: 'PRODUCTION', currentPeriodEnd: at(ms) })], NOW);
    expect(p(-DAY + 1000)).toBe('PRO');
    expect(p(-DAY)).toBe('FREE');
  });
  it('an App Store row with no end date grants nothing', () => {
    expect(derivePlan(null, [apple({ currentPeriodEnd: null })], NOW)).toBe('FREE');
  });
  it('a live end date does not revive an INACTIVE row', () => {
    expect(derivePlan(null, [apple({ status: 'INACTIVE' })], NOW)).toBe('FREE');
  });
  it('a Paddle row is judged by status alone, whatever its date says', () => {
    expect(derivePlan(null, [{ status: 'ACTIVE', source: 'PADDLE', currentPeriodEnd: at(-400 * DAY) }], NOW)).toBe('PRO');
    expect(derivePlan(null, [{ status: 'ACTIVE', source: 'PADDLE', currentPeriodEnd: null }], NOW)).toBe('PRO');
  });
  it('a lapsed App Store row takes nothing from Paddle or from the override', () => {
    const lapsed = apple({ currentPeriodEnd: at(-1000) });
    expect(derivePlan(null, [lapsed, { status: 'ACTIVE', source: 'PADDLE' }], NOW)).toBe('PRO');
    expect(derivePlan('PRO', [lapsed], NOW)).toBe('PRO');
  });
});

describe('which App Store row may replace which', () => {
  const stored = (over: object = {}) => ({
    status: 'ACTIVE' as const, externalId: '1', environment: 'PRODUCTION' as const,
    currentPeriodEnd: at(10 * DAY), lastEventAt: at(-DAY), ...over,
  });
  it('Sandbox never replaces a live Production row', () => {
    expect(mayReplaceAppleRow(stored(), { environment: 'SANDBOX', expiresAt: at(99 * DAY) }, NOW)).toBe(false);
  });
  it('nor one inside its 24 hours, nor a refunded one whose period is still ahead', () => {
    const sandbox = { environment: 'SANDBOX' as const, expiresAt: at(DAY) };
    expect(mayReplaceAppleRow(stored({ currentPeriodEnd: at(-DAY + 1000) }), sandbox, NOW)).toBe(false);
    expect(mayReplaceAppleRow(stored({ status: 'INACTIVE' }), sandbox, NOW)).toBe(false);
  });
  it('CONTROL: once the Production period is over, Sandbox may replace it', () => {
    expect(mayReplaceAppleRow(stored({ currentPeriodEnd: at(-DAY) }), { environment: 'SANDBOX', expiresAt: at(DAY) }, NOW)).toBe(true);
  });
  it('Production always replaces Sandbox, even a longer one', () => {
    expect(mayReplaceAppleRow(stored({ environment: 'SANDBOX' }), { environment: 'PRODUCTION', expiresAt: at(DAY) }, NOW)).toBe(true);
  });
  it('an older period never shortens a live one; a repeat and a renewal pass', () => {
    const p = (ms: number) => mayReplaceAppleRow(stored(), { environment: 'PRODUCTION', expiresAt: at(ms) }, NOW);
    expect(p(9 * DAY)).toBe(false);
    expect(p(10 * DAY)).toBe(true);
    expect(p(40 * DAY)).toBe(true);
  });
});
