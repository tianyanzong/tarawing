import assert from 'node:assert/strict';
import test from 'node:test';
import { renewalPrompt } from '../../client/features/membership/renewal';
import type { MembershipStatus } from '../../client/lib/types';

const NOW = Date.parse('2026-12-23T00:00:00.000Z');
const DAY = 24 * 3600 * 1000;
const status = (over: Partial<MembershipStatus>): MembershipStatus => ({
  periods: [], autoRenews: false, level: 'advanced', trialDaysLeft: null,
  endsAt: new Date(NOW + 10 * DAY).toISOString(), source: 'purchase', trialUsed: false,
  trialDays: 7, trialLevel: 'advanced',
  plans: {} as MembershipStatus['plans'],
  ...over,
});
const endsIn = (days: number) => new Date(NOW + days * DAY).toISOString();

test('a paid membership is asked in its last 7 days', () => {
  assert.equal(renewalPrompt(status({ endsAt: endsIn(10) }), NOW), null);
  assert.deepEqual(renewalPrompt(status({ endsAt: endsIn(7) }), NOW), { daysLeft: 7, trial: false });
  assert.deepEqual(renewalPrompt(status({ endsAt: endsIn(0.2) }), NOW), { daysLeft: 1, trial: false });
});

test('a card subscription, the free level and an ended membership are never asked', () => {
  assert.equal(renewalPrompt(status({ endsAt: endsIn(2), autoRenews: true }), NOW), null);
  assert.equal(renewalPrompt(status({ level: 'normal', endsAt: null }), NOW), null);
  assert.equal(renewalPrompt(status({ endsAt: endsIn(-1) }), NOW), null);
});

test('a trial is asked late: the last 30% of it, never under one day', () => {
  const trial = (days: number, trialDays: number) => renewalPrompt(
    status({ source: 'trial', trialDays, endsAt: endsIn(days) }), NOW,
  );
  assert.equal(trial(5, 7), null, 'a 7-day trial is not asked on day 2');
  assert.deepEqual(trial(2, 7), { daysLeft: 2, trial: true });
  assert.equal(trial(12, 30), null, 'a 30-day trial is asked in its last 9 days');
  assert.deepEqual(trial(9, 30), { daysLeft: 9, trial: true });
  assert.deepEqual(trial(1, 1), { daysLeft: 1, trial: true });
});
