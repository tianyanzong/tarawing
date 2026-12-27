'use strict';
// What a customer is told about their own order. Named one by one, so a new column
// (such as another Stripe number) stays inside until somebody adds it here.
const FIELDS = [
  'id', 'reading_id', 'product_code', 'amount_cents', 'list_price_cents', 'discount_percent', 'promo_code', 'currency', 'channel',
  'status', 'payment_method_name', 'payment_reference', 'submitted_at', 'review_note', 'paid_at', 'created_at',
];

const customerOrder = (row, extra = {}) => ({
  ...Object.fromEntries(FIELDS.filter((field) => row[field] !== undefined).map((field) => [field, row[field]])),
  ...extra,
});

module.exports = { customerOrder };
