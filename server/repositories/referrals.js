'use strict';
// Who invited whom, and what became of the reward.
const { TEST_PAYMENT_SQL } = require('../domain/orderStatus');

const findInviter = (database, inviteCode) => database.one(
  "SELECT id FROM users WHERE invite_code=$1 AND role='normal' AND deleting_at IS NULL", [inviteCode],
);
const getInviteCode = async (database, userId) => (
  await database.one('SELECT invite_code FROM users WHERE id=$1', [userId])
)?.invite_code || null;
/** Of two requests that arrive together the first one's code stays. */
const setInviteCode = (database, userId, inviteCode) => database.run(
  'UPDATE users SET invite_code=$1 WHERE id=$2 AND invite_code IS NULL', [inviteCode, userId],
);
const insert = (database, { friendId, inviterId, at }) => database.run(
  'INSERT INTO referrals (friend_id,inviter_id,created_at) VALUES ($1,$2,$3)', [friendId, inviterId, at],
);

/**
 * Invitations whose friend has a real payment confirmed before `paidBefore` that was not refunded and
 * that nobody has asked to have refunded. An inviter who is suspended or leaving is passed over.
 */
const listDue = (database, paidBefore) => database.all(
  `SELECT f.friend_id, f.inviter_id FROM referrals f JOIN users u ON u.id=f.inviter_id
   WHERE f.status='waiting' AND u.role='normal' AND u.deleting_at IS NULL AND EXISTS (
     SELECT 1 FROM orders WHERE orders.user_id=f.friend_id AND orders.status='paid' AND orders.amount_cents>0
       AND orders.paid_at<=$1 AND NOT ${TEST_PAYMENT_SQL}
       AND NOT EXISTS (SELECT 1 FROM refund_requests q WHERE q.order_id=orders.id AND q.status='open'))
   ORDER BY f.created_at LIMIT 500`,
  [paidBefore],
);
const countRewardedSince = async (database, inviterId, sinceIso) => (await database.one(
  "SELECT COUNT(*)::int AS c FROM referrals WHERE inviter_id=$1 AND status='rewarded' AND decided_at>$2", [inviterId, sinceIso],
)).c;
/** Ends the wait once: only the call that gets a `rowCount` gives the coupon. */
const decide = (database, friendId, { status, at }) => database.run(
  "UPDATE referrals SET status=$1, decided_at=$2 WHERE friend_id=$3 AND status='waiting'", [status, at, friendId],
);
const setReward = (database, friendId, promoId) => database.run(
  'UPDATE referrals SET promo_id=$1 WHERE friend_id=$2', [promoId, friendId],
);

/** For the inviter: when somebody joined and what came of it, never who it was. */
const listForInviter = (database, inviterId) => database.all(
  'SELECT created_at AS joined_at, status, decided_at FROM referrals WHERE inviter_id=$1 ORDER BY created_at DESC, friend_id LIMIT 100',
  [inviterId],
);
const countForInviter = (database, inviterId) => database.one(
  `SELECT COUNT(*)::int AS joined, COUNT(*) FILTER (WHERE status='rewarded')::int AS rewarded
   FROM referrals WHERE inviter_id=$1`, [inviterId],
);
/** For an admin: who invited this account. */
const findInviterOf = (database, friendId) => database.one(
  'SELECT u.id, u.name, u.email FROM referrals f JOIN users u ON u.id=f.inviter_id WHERE f.friend_id=$1', [friendId],
);

module.exports = {
  countForInviter, countRewardedSince, decide, findInviter, findInviterOf, getInviteCode, insert, listDue, listForInviter, setInviteCode, setReward,
};
