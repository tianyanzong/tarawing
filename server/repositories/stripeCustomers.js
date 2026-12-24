'use strict';
// A customer's number at Stripe, one for each mode: test and live know nothing of each other.

const find = async (database, userId, livemode) => (await database.one(
  'SELECT customer_id FROM stripe_customers WHERE user_id=$1 AND livemode=$2', [userId, livemode],
))?.customer_id || null;
const listForUser = (database, userId) => database.all(
  'SELECT customer_id,livemode FROM stripe_customers WHERE user_id=$1 ORDER BY livemode DESC', [userId],
);
/** The first number of each mode stays; one that belongs to another account is left alone. */
const add = (database, { userId, livemode, customerId, at }) => database.run(
  `INSERT INTO stripe_customers (user_id,livemode,customer_id,created_at) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
  [userId, livemode, customerId, at],
);
/** Also where the number was kept before it was kept by mode, or the next start would bring it back. */
async function remove(database, customerId) {
  await database.run('DELETE FROM stripe_customers WHERE customer_id=$1', [customerId]);
  await database.run('UPDATE users SET stripe_customer_id=NULL WHERE stripe_customer_id=$1', [customerId]);
}

module.exports = { add, find, listForUser, remove };
