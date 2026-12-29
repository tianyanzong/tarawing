// What only the admin pages show.
import type { MembershipLevel } from './membership';
import type { ReportDoc } from './reading';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: string;
  lastActive: string | null;
  createdAt: string;
  membershipLevel: MembershipLevel;
  membershipEndsAt: string | null;
}

export interface AdminReadingSummary {
  id: string;
  userId: string | null;
  userEmail?: string | null;
  type: string;
  question: string | null;
  status: string;
  createdAt: string;
}

export interface AdminReadingDetail extends AdminReadingSummary {
  inputData?: Record<string, unknown> | null;
  userEmail?: string | null;
  resultBasic: unknown;
  simpleReport: string | null;
  detailedReport: string | null;
  deepInsightsReport: string | null;
  deepInsightsDraft?: string | null;
  simpleReportDoc?: ReportDoc | null;
  detailedReportDoc?: ReportDoc | null;
  deepInsightsReportDoc?: ReportDoc | null;
  deepInsightsDraftDoc?: ReportDoc | null;
  followupQuestion?: string | null;
  followupDraft?: string | null;
  followupAnswer?: string | null;
  aiPrompt?: string | null;
  adminNotes: string | null;
}

export interface AdminAccount {
  id: string;
  username: string;
  role: string;
  permissions: string[];
  status: string;
  createdAt: string;
  twoFactor: boolean;
}

export interface MonitorLog {
  id: string;
  adminId: string | null;
  adminName: string | null;
  action: string;
  target: string | null;
  meta: {
    level?: string;
    message?: string;
    [key: string]: unknown;
  } | null;
  createdAt: string;
}

export interface MonitorResult {
  items: MonitorLog[];
  eventTypes: string[];
}

export interface DeepInsightsQueueItem {
  orderId: string;
  productCode: string;
  amountCents: number;
  paidAt: string;
  readingId: string;
  type: string;
  question: string | null;
  readingCreatedAt: string;
  category: string | null;
  userEmail?: string | null;
  hasDraft?: boolean;
  /** The report is out; what is waiting is the customer's follow-up. */
  followUp?: boolean;
  /** When the report, or the answer to the follow-up, was promised. */
  dueAt: string | null;
  dueStatus: 'overdue' | 'soon' | 'later' | null;
  /** The customer asked for a refund: nothing is published until that is decided. */
  refundRequested?: boolean;
}

/** How an AI draft an admin asked for is getting on; the drafts come once it is done. */
export interface AiDraftProgress {
  status: 'queued' | 'running' | 'done' | 'failed';
  error: string | null;
  deepInsightsDraft?: string | null;
  deepInsightsDraftDoc?: ReportDoc | null;
  followupDraft?: string | null;
}

/** `cents` only for admins who handle orders. */
interface Sales { orders: number; cents?: number }

interface TrialRecord {
  id: string;
  name: string;
  email: string;
  startsAt: string;
  endsAt: string;
  running: boolean;
  bought: boolean;
}

export interface MembershipNumbers {
  members: { advanced: number; vip: number };
  activeTrials: number;
  trialsStarted30Days: number;
  trialBuyers: number;
  last30Days: { membership: Sales; detail: Sales; deepInsights: Sales; consultation: Sales };
  recentTrials: TrialRecord[];
}

/** Calls to AI providers; `unusable` is an answer that could not become a draft. */
export interface AiCallCounts {
  used: number;
  unusable: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
}

export interface AiUsageSummary {
  days: number;
  series: ({ day: string } & AiCallCounts)[];
  totals: AiCallCounts;
  /** `provider` is null once it is no longer in the settings. */
  models: ({ provider: string | null; model: string } & AiCallCounts)[];
  /** Automatic drafts in the site's running 24 hours, and the two daily limits. */
  limits: { siteUsed: number; site: number; account: number };
}

interface VisitorDay {
  day: string;
  views: number;
  visitors: number;
  signedInViews: number;
}

interface VisitorPage {
  path: string;
  views: number;
  visitors: number;
}

export interface VisitorSummary {
  days: number;
  rawDays: number;
  series: VisitorDay[];
  totals: { views: number; visitors: number; signedInViews: number };
  topPages: VisitorPage[];
}

export interface VisitorRecent {
  days: number;
  rawDays: number;
  pages: VisitorPage[];
  referrers: { host: string; views: number }[];
  devices: { device: string; views: number }[];
  rows: { at: string; path: string; referrer: string | null; device: string; signedIn: boolean; visitor: string }[];
}

/** One window of the admin dashboard: new accounts, readings and paid orders. */
interface DashboardPeriod {
  users: number;
  readings: number;
  paidOrders: number;
  /** Only for admins who handle orders. */
  revenueCents?: number;
}

/** Things that went wrong lately, counted on the server. */
export interface DashboardAlerts {
  aiFailures: number;
  emailFailures: number;
  /** Card payments a person has to look at, disputes included. */
  paymentProblems: number;
  consultationsOverdue: number;
  overdueHours: number;
  /** Paid reports not published within the promised three days, and those in the last of them. */
  reportsOverdue: number;
  reportsDueSoon: number;
  /** Requests of the last 24 hours, those that failed on the server, and those that were slow. */
  requests: number;
  serverErrors: number;
  slowRequests: number;
  /** More of them were slow than a few PDFs explain. */
  slowNotable: boolean;
}

export interface RequestStats {
  days: number;
  slowMs: number;
  total: { requests: number; errors: number; slow: number };
  /** Only routes that failed or were slow, the worst first. */
  routes: { route: string; requests: number; errors: number; slow: number; averageMs: number; slowestMs: number }[];
}

export interface DashboardTrendDay {
  day: string;
  users: number;
  readings: number;
  paidOrders: number;
  /** Only for admins who handle orders. */
  revenueCents?: number;
}

export interface DashboardPeriods {
  last24Hours: DashboardPeriod;
  last7Days: DashboardPeriod;
  last30Days: DashboardPeriod;
}

/** Whether each thing needed before taking money is set; never the values. */
export interface DashboardSetup {
  paymentMethods: number;
  email: boolean;
  aiProviders: number;
  stripe: { ready: boolean; mode: 'test' | 'live' };
  consultationsOpen: boolean;
}

/** Written by an admin by hand, to one customer or to all of them. */
export interface AdminMessage {
  id: string;
  audience: 'one' | 'all';
  userId: string | null;
  userEmail: string | null;
  title: string;
  message: string;
  link: string | null;
  sentBy: string;
  sentAt: string;
  recipients: number;
  readCount: number;
  withdrawnAt: string | null;
}

export interface MessagePage { key: string; label: string }

export interface AdminMessages {
  messages: AdminMessage[];
  /** How many customers a message to everybody reaches now. */
  customers: number;
  pages: MessagePage[];
}
