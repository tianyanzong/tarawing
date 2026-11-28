# Admin-only refunds

## Intent

`POST /api/orders/:id/refund` let a customer mark their own paid order
`refunded` with no admin step: the report stayed paid and revenue dropped.
Payments are manual QR transfers, so only the person who returns the money
should record a refund.

## Goals and non-goals

- Only an admin with the `orders` permission can record a refund, and each one
  is audited.
- A refunded purchase no longer counts as paid.
- Not included: a customer refund request flow, moving money, partial refunds,
  undoing a refund.

## Approaches

- **A. Admin-only refund (chosen).** Matches manual payments and the Terms page
  ("refund requests are handled case by case").
- **B. Customer request plus admin approval.** Needs a new order state, two
  admin actions and a customer screen that does not exist.

For report access: **back to unpaid (chosen)**, a full lock (stricter than
never paying), or keeping access (the report would still count as paid).

## Behaviour

- The customer route is removed.
- `POST /api/admin/orders/:id/refund` accepts a `paid`, not removed order. It
  marks it `refunded`, writes a `payment.refund` audit log and notifies the
  customer, in one transaction. Anything else is 400; a missing order is 404.
- Detail order: the reading returns to `detail_unpaid`. The detailed text and
  PDF stay readable, as for any unpaid report; Deep Insights is locked.
- A detail refund is refused while Deep Insights on that reading is paid. Refund
  Deep Insights first.
- If another paid detail order covers the same reading (a double payment), the
  reading stays paid and the Deep Insights rule does not apply.
- Deep Insights order: the report and its PDF are hidden. The stored text is
  kept.
- After a refund the customer can order the same report again as a new order.
- Verifying a Deep Insights payment whose detail report is not paid answers 400
  (it answered 500; refunds make this reachable). The admin can reject it.
- Refund and verification lock the reading row, so they cannot interleave into
  a paid Deep Insights report on an unpaid reading.
- Admin > Orders shows a Refund button on paid orders, with a confirmation that
  the money must be returned by hand.
