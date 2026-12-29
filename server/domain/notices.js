'use strict';
// Every notice the site puts into a customer's account: what it is about, what it says when
// no admin has worded it, and which placeholders its text may use. Where a notice leads is
// decided by the code that sends it, never by its text.

const LEVEL = { level: 'the membership level' };
const ENDS_ON = { ends_on: 'the last day' };
const ORDER = { order: 'the order reference' };
const OFFER = { offer: 'what the coupon takes off' };
const REASON = { reason: 'the reason, with "Reason:" in front; nothing if none was given' };

const NOTICES = {
  payment_submitted: {
    type: 'payment', label: 'Payment submitted', title: 'Payment received for checking',
    message: 'Your payment was submitted and is waiting for admin verification.', placeholders: {},
  },
  payment_verified_deep_insights: {
    type: 'payment', label: 'Payment verified: Deep Insights', title: 'Payment verified',
    message: 'Your payment was verified. Your Deep Insights report is being prepared; it is ready within three days.', placeholders: {},
  },
  payment_verified_personal: {
    type: 'payment', label: 'Payment verified: personal reading', title: 'Payment verified',
    message: 'Your payment was verified. A reader is preparing your answer; it is ready within three days.', placeholders: {},
  },
  payment_verified_consultation: {
    type: 'payment', label: 'Payment verified: consultation', title: 'Payment verified',
    message: 'Your payment was verified. Your question is now with a reader.', placeholders: {},
  },
  payment_rejected: {
    type: 'payment', label: 'Payment not verified', title: 'Payment not verified',
    message: 'Your payment for order {{order}} could not be verified. {{reason}} Please check the payment details and try again.',
    placeholders: { ...ORDER, ...REASON },
  },
  payment_refunded: {
    type: 'payment', label: 'Payment refunded', title: 'Payment refunded',
    message: 'Your {{product}} payment was marked as refunded. {{effect}}',
    placeholders: { product: 'report, membership or consultation', effect: 'what the refund ended; nothing for a consultation' },
  },
  refund_declined: {
    type: 'payment', label: 'Refund request declined', title: 'About your refund request',
    message: 'Your refund request for order {{order}} was declined. {{reason}}', placeholders: { ...ORDER, ...REASON },
  },
  renewal_failed: {
    type: 'payment', label: 'Card renewal failed', title: 'Your renewal could not be charged',
    message: 'We could not charge your card for the next membership period. Update your card from the Membership page to keep your membership.',
    placeholders: {},
  },
  subscription_cancelled: {
    type: 'payment', label: 'Card subscription cancelled', title: 'Subscription cancelled',
    message: 'Your subscription was cancelled and will not charge you again. A period you have paid for stays until it ends, unless it was refunded.',
    placeholders: {},
  },
  report_ready: {
    type: 'report', label: 'Report ready', title: 'Your report is ready',
    message: 'Your {{report}} is ready.', placeholders: { report: 'Detailed report or Deep Insights report' },
  },
  personal_reading_ready: {
    type: 'report', label: 'Personal reading answered', title: 'Your personal reading is ready',
    message: 'A reader has answered your personal reading.', placeholders: {},
  },
  report_late: {
    type: 'report', label: 'Report or answer late', title: 'This is taking longer than promised',
    message: '{{item}} (order {{order}}) is taking longer than the three days we promised. '
      + 'We are sorry. We are still working on it and will tell you here when it is ready.',
    placeholders: { item: 'the report, personal reading or answer that is late', ...ORDER },
  },
  follow_up_answered: {
    type: 'report', label: 'Follow-up question answered', title: 'Your follow-up question is answered',
    message: 'The answer to your follow-up question is ready.', placeholders: {},
  },
  consultation_answered: {
    type: 'consultation.answered', label: 'Consultation answered', title: 'Your question is answered',
    message: 'Your question has been answered. Open "Questions" in your dashboard to read it.', placeholders: {},
  },
  trial_started: {
    type: 'membership', label: 'Trial started', title: 'Your trial has started',
    message: 'Your {{days}}-day {{level}} trial has started.', placeholders: { days: 'how many days it lasts', ...LEVEL },
  },
  membership_started: {
    type: 'membership', label: 'Membership bought', title: 'Your membership is active',
    message: 'Your {{level}} membership is active until {{ends_on}}.', placeholders: { ...LEVEL, ...ENDS_ON },
  },
  membership_given: {
    type: 'membership', label: 'Membership given by an admin', title: 'A membership for you',
    message: 'You have been given {{level}} membership until {{ends_on}}.', placeholders: { ...LEVEL, ...ENDS_ON },
  },
  membership_reminder: {
    type: 'membership.reminder', label: 'Membership ending soon', title: 'Your membership ends soon',
    message: 'Your {{level}} membership ends on {{ends_on}}. Renew to keep it.', placeholders: { ...LEVEL, ...ENDS_ON },
  },
  trial_reminder: {
    type: 'membership.reminder', label: 'Trial ending soon', title: 'Your trial ends soon',
    message: 'Your {{level}} trial ends on {{ends_on}}. Choose a plan to keep your savings.', placeholders: { ...LEVEL, ...ENDS_ON },
  },
  membership_ended: {
    type: 'membership.expired', label: 'Membership ended', title: 'Your membership has ended',
    message: 'Your {{level}} membership has ended. You are back on the Normal level.', placeholders: { ...LEVEL, ...ENDS_ON },
  },
  trial_ended: {
    type: 'membership.expired', label: 'Trial ended', title: 'Your trial has ended',
    message: 'Your {{level}} trial has ended. You are back on the Normal level.', placeholders: { ...LEVEL, ...ENDS_ON },
  },
  coupon_given: {
    type: 'coupon', label: 'Coupon given by an admin', title: 'You have a new coupon',
    message: 'You have a new coupon: {{offer}}, until {{ends_on}}. Find it under Coupons in your dashboard.', placeholders: { ...OFFER, ...ENDS_ON },
  },
  coupon_ending: {
    type: 'coupon', label: 'One coupon ending soon', title: 'Your coupon ends soon',
    message: 'Your coupon of {{offer}} ends on {{ends_on}}. Find it under Coupons in your dashboard.', placeholders: { ...OFFER, ...ENDS_ON },
  },
  coupons_ending: {
    type: 'coupon', label: 'Several coupons ending soon', title: 'Your coupons end soon',
    message: '{{count}} of your coupons end soon, the first on {{ends_on}}. Find them under Coupons in your dashboard.',
    placeholders: { count: 'how many end', ends_on: 'the first of their last days' },
  },
  invitation_reward: {
    type: 'coupon', label: 'Invitation reward', title: 'Thank you for inviting a friend',
    message: 'Thank you for inviting a friend. You have a coupon of {{offer}}: find it under Coupons in your dashboard.', placeholders: OFFER,
  },
};

const PLACEHOLDER = /( ?)\{\{\s*([a-z_]+)\s*\}\}/gi;

function noticeOf(kind) {
  if (!Object.hasOwn(NOTICES, kind)) throw new Error(`Not a notice: ${kind}`);
  return NOTICES[kind];
}

/** The placeholders of a text that this notice has no value for, as they were written. */
function unknownPlaceholders(kind, { title, message }) {
  const { placeholders } = noticeOf(kind);
  return [...`${title}\n${message}`.matchAll(PLACEHOLDER)]
    .filter(([, , name]) => !Object.hasOwn(placeholders, name.toLowerCase()))
    .map(([text]) => text.trim());
}

/** An empty value takes the space before it along. */
const fill = (text, variables) => text.replace(PLACEHOLDER, (_match, space, name) => {
  const value = variables[name.toLowerCase()] ?? '';
  return value === '' ? '' : `${space}${value}`;
}).trim();

/** What the customer reads: the admin's text of this kind if there is one, otherwise the built-in one. */
function noticeText(kind, variables, templates) {
  const builtIn = noticeOf(kind);
  const text = templates.find((template) => template.kind === kind) || builtIn;
  return { type: builtIn.type, title: fill(text.title, variables), message: fill(text.message, variables) };
}

/** What the admin page needs to edit them. */
const listNotices = () => Object.entries(NOTICES).map(([kind, { label, title, message, placeholders }]) => ({
  kind, label, title, message,
  placeholders: Object.entries(placeholders).map(([name, meaning]) => ({ name, meaning })),
}));

module.exports = { listNotices, NOTICES, noticeText, unknownPlaceholders };
