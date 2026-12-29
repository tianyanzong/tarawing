// Accounts, content, consultations and notices.

export interface User {
  id: string;
  name: string;
  email: string;
  role: string;
  createdAt: string;
  emailVerifiedAt?: string | null;
  lastActive?: string | null;
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export interface ArticleSummary {
  id: string;
  title: string;
  slug: string;
  category: string;
  createdAt: string;
}

export interface Article extends ArticleSummary {
  body: string;
  published?: boolean;
  updatedAt?: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  category: string;
  sortOrder?: number;
}

export interface Consultation {
  id: string;
  name: string | null;
  contact: string | null;
  userName?: string | null;
  userEmail?: string | null;
  question: string;
  status: string;
  adminReply: string | null;
  createdAt: string;
  /** The order that pays for the question, and where it stands. */
  orderId?: string | null;
  amountCents?: number | null;
  orderStatus?: string | null;
}

/** What POST /api/consultations answers. */
export interface NewConsultation {
  id: string;
  orderId: string;
  amountCents: number;
  status: 'awaiting_payment' | 'open';
}

/** One sign-in of the customer; `current` is the browser asking. */
export interface SignedInDevice {
  id: string;
  device: string;
  createdAt: string;
  lastSeenAt: string;
  current: boolean;
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  /** Not there on notices from before titles. */
  title?: string | null;
  message: string;
  /** The page of this site it is about. */
  link?: string | null;
  isRead: boolean;
  createdAt: string;
}
