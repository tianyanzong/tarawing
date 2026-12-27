// Orders and payment methods.

/** An order as the server returns it when one is made. */
export interface NewOrder {
  id: string;
  amountCents: number;
  /** Before any discount. */
  listPriceCents?: number | null;
  /** The discount code it has. */
  promoCode?: string | null;
  reference?: string;
  status: string;
  productCode?: string;
}

/** Whether an order fits the refund rule in the terms: within 7 days and unused. */
export interface RefundHint {
  status: 'yes' | 'no' | 'check';
  reason: string;
}

export interface RefundRequest {
  status: 'open' | 'approved' | 'declined';
  reason: string | null;
  /** What the customer was told when it was declined. */
  reply: string | null;
  /** The rule as it applied when the customer asked. */
  hintStatus: RefundHint['status'];
  /** Only sent to admins. */
  hintReason?: string;
  createdAt: string;
  decidedAt: string | null;
}

/** An order in the customer's own list. */
export interface CustomerOrder {
  id: string;
  productCode: string;
  amountCents: number;
  promoCode?: string | null;
  currency: string;
  status: string;
  paidAt: string | null;
  createdAt: string;
  refundRequest: RefundRequest | null;
}

export interface Order {
  id: string;
  userId: string;
  readingId: string | null;
  productCode: string;
  amountCents: number;
  promoCode?: string | null;
  currency: string;
  channel: string | null;
  status: string;
  userEmail?: string | null;
  paymentReference?: string | null;
  paymentMethodName?: string | null;
  submittedAt?: string | null;
  reviewNote?: string | null;
  paidAt: string | null;
  createdAt: string;
  /** Stripe's test page was used: no money moved. */
  testPayment?: boolean;
  /** Paid orders only: whether the refund rule fits now. */
  refundHint?: RefundHint;
  refundRequest?: RefundRequest | null;
}

export interface PaymentMethod {
  id: string;
  name: string;
  enabled: boolean;
  qrImage: string;
  order: number;
}
