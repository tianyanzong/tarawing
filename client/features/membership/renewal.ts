import type { MembershipStatus } from '../../lib/types';

const DAY_MS = 24 * 3600 * 1000;
const PAID_NOTICE_DAYS = 7;

export interface RenewalPrompt {
  daysLeft: number;
  trial: boolean;
}

/**
 * Whether to ask the account to renew now. Same windows as the reminder email:
 * the last 7 days of a paid period, the last 30% of a trial (at least one day).
 * A card subscription renews itself, so it is never asked.
 */
export function renewalPrompt(status: MembershipStatus, at: number = Date.now()): RenewalPrompt | null {
  if (status.level === 'normal' || !status.endsAt || status.autoRenews) return null;
  const msLeft = Date.parse(status.endsAt) - at;
  if (!(msLeft > 0)) return null;
  const daysLeft = Math.ceil(msLeft / DAY_MS);
  const trial = status.source === 'trial';
  const window = trial ? Math.max(1, Math.round(status.trialDays * 0.3)) : PAID_NOTICE_DAYS;
  return daysLeft <= window ? { daysLeft, trial } : null;
}
