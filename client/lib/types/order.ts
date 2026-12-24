// Orders and payment methods.

/** An order as the server returns it when one is made. */
export interface NewOrder {
  id: string;
  amountCents: number;
  reference?: string;
  status: string;
  productCode?: string;
}

export interface Order {
  id: string;
  userId: string;
  readingId: string | null;
  productCode: string;
  amountCents: number;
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
  /** Paid orders only: whether the 7-day unused refund rule fits. */
  refundHint?: { status: 'yes' | 'no' | 'check'; reason: string };
}

export interface PaymentMethod {
  id: string;
  name: string;
  enabled: boolean;
  qrImage: string;
  order: number;
}
