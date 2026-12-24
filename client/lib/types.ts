export type ReadingType =
  | 'astrology_transit' | 'astrology_synastry' | 'astrology_yearly' | 'personal_reading' | 'astrology_relationship'
  | 'astrology_natal' | 'tarot' | 'lenormand' | 'playing_cards'
  | 'lenormand_pair' | 'holy_triangle' | 'gypsy_cross' | 'hexagram'
  | 'solomon_star' | 'seven_planets';

export interface Card {
  name: string;
  meaning: string;
  reversed?: boolean;
  arcana?: 'major' | 'minor';
  suit?: string;
  rank?: string;
  num?: number; // Major Arcana index (0-21), used to resolve the card artwork
  n?: number; // Lenormand card number (1-36), used to resolve the card artwork
}

export interface DrawnCard {
  position: string;
  card: Card;
}

export interface SpreadResult {
  spread?: string;
  label?: string;
  deck: string;
  cards: DrawnCard[];
}

export interface ZodiacPoint {
  sign: string;
  degreeInSign: number;
  longitude: number;
  precisionNote?: string;
}

export interface ChartPlanet extends ZodiacPoint {
  body: string;
  house: number | null;
  retrograde?: boolean;
}

export interface ChartTime {
  timeZone: string | null;
  offsetMinutes: number;
  source: 'manual' | 'chosen' | 'birthplace' | 'assumed_utc';
}

export interface HouseCusp extends ZodiacPoint {
  house: number;
}

export type AspectType = 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition';

export interface ChartAspect {
  a: string;
  b: string;
  type: AspectType;
  orb: number;
}

export interface NatalChartResult {
  utcDate: string;
  sun: ZodiacPoint;
  moon: ZodiacPoint;
  ascendant: ZodiacPoint | null;
  caveats: string[];
  // Absent on charts saved before planets and houses were calculated.
  time?: ChartTime;
  midheaven?: ZodiacPoint | null;
  planets?: ChartPlanet[];
  houses?: { system: 'placidus' | 'whole_sign'; cusps: HouseCusp[] } | null;
  aspects?: ChartAspect[];
  planetsNote?: string;
}

export interface HouseOverlay {
  body: string;
  house: number;
}

export interface TransitResult {
  kind: 'transit';
  natal: NatalChartResult;
  // A shared reading omits the instant and time zone.
  transit: { date: string; utcDate?: string; time?: ChartTime; planets: ChartPlanet[] };
  aspects: ChartAspect[];
  caveats: string[];
}

export interface SynastryResult {
  kind: 'synastry';
  first: { name: string; chart: NatalChartResult };
  second: { name: string; chart: NatalChartResult };
  aspects: ChartAspect[];
  overlays: { firstInSecond: HouseOverlay[] | null; secondInFirst: HouseOverlay[] | null };
  caveats: string[];
}

export interface YearEvent {
  date: string;
  body: string;
  type: AspectType | 'house';
  /** The birth point met; absent for a change of house. */
  point?: string;
  house?: number;
  retrograde: boolean;
}

export interface YearResult {
  kind: 'yearly';
  from: string;
  to: string;
  natal: NatalChartResult;
  events: YearEvent[];
  caveats: string[];
}

/** Nothing is computed for a question a person answers. */
export interface PersonalResult {
  kind: 'personal';
}

export type ReadingResult = SpreadResult | NatalChartResult | TransitResult | SynastryResult | YearResult
  | PersonalResult;

export type ReadingCategory = 'tarot' | 'astrology' | 'spreads' | 'transit' | 'synastry' | 'forecast' | 'personal' | 'relationship';

export interface ReadingSummary {
  id: string;
  type: ReadingType;
  category: ReadingCategory | null;
  question: string | null;
  status: string;
  resultBasic: ReadingResult;
  detailedReportReady: boolean;
  deepInsightsReady: boolean;
  createdAt: string;
}

export interface FollowUp {
  question: string;
  askedAt: string;
  answer: string | null;
  answeredAt: string | null;
}

export interface DeepInsightsState {
  /** True once, after the report is published and before anything is asked. */
  canAskFollowUp?: boolean;
  followUp?: FollowUp | null;
  ordered: boolean;
  paid: boolean;
  ready: boolean;
  pending: boolean; // paid, but report not generated yet (manual or failed auto-gen)
  submitted: boolean;
  report: string | null;
  reportDoc?: ReportDoc | null;
  orderId: string | null;
  orderStatus: string | null;
  /** The short code the customer writes on the payment. */
  reference: string | null;
  /** Why an admin turned the payment down. */
  reviewNote: string | null;
}

export interface ReadingPricing {
  /** What the detailed report costs this reader (their level's price). */
  detailCents: number | null;
  /** True while the account's free days last, or the level's price is nothing. */
  detailFree: boolean;
  /** Free for this account as soon as its email address is confirmed. */
  detailNeedsEmail?: boolean;
  detailFreeUntil: string | null;
  /** What this viewer pays: their membership price. */
  deepInsightsCents: number;
  /** The price before any membership discount. */
  listCents: number;
  discountPercent: number;
  level: MembershipLevel;
}

export type MembershipLevel = 'normal' | 'advanced' | 'vip';
export type PaidLevel = 'advanced' | 'vip';
export type MembershipPeriod = 'monthly' | 'yearly';

export interface MembershipPlans {
  advanced: { monthlyCents: number; yearlyCents: number };
  vip: { monthlyCents: number; yearlyCents: number };
}

/** The product a discount applies to: `deep_insights_<category>` or `consultation`. */
export interface DiscountRow {
  product: string;
  advanced: number;
  vip: number;
}

/** What GET /api/pricing says about memberships, to anyone. */
export interface MembershipOffer {
  plans: MembershipPlans;
  trialDays: number;
  trialLevel: PaidLevel;
  /** Days a new account reads detailed reports free. */
  detailFreeDays: number;
  discounts: DiscountRow[];
}

export interface MembershipPeriodRecord {
  level: PaidLevel;
  source: 'purchase' | 'trial' | 'admin';
  startsAt: string;
  endsAt: string;
  current: boolean;
  cardRenewal: boolean;
}

interface Sales { orders: number; cents: number }

export interface TrialRecord {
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

export interface MembershipStatus {
  periods: MembershipPeriodRecord[];
  autoRenews: boolean;
  level: MembershipLevel;
  /** Whole days left of a running trial; null when none is running. */
  trialDaysLeft: number | null;
  endsAt: string | null;
  source: 'purchase' | 'trial' | 'admin' | null;
  trialUsed: boolean;
  /** The trial waits for a confirmed email address. */
  trialNeedsEmail?: boolean;
  trialDays: number;
  trialLevel: PaidLevel;
  plans: MembershipPlans;
}

export interface MemberPrice {
  key: string;
  baseCents: number;
  cents: number;
  discountPercent: number;
}

/** GET /api/pricing: the report prices by category, plus the membership offer. */
export interface PricingResponse {
  membership: MembershipOffer;
  /** True when Stripe is on and set up. */
  cardPayments?: boolean;
  member?: { level: MembershipLevel; prices: MemberPrice[] };
  [category: string]: unknown;
}

/** An order as the server returns it when one is made. */
export interface NewOrder {
  id: string;
  amountCents: number;
  reference?: string;
  status: string;
  productCode?: string;
}

/** The full shape returned by GET /api/readings/:id — drives the whole
 * free reports -> paid Deep Insights UI. */
export type DailyTopic = 'relationships' | 'career' | 'money';

export interface DailyCard {
  id: string;
  date: string;
  topic: DailyTopic | null;
  card: { name: string; reversed: boolean };
  message: string;
}

export type ReportBlock =
  | { type: 'paragraph'; text: string; spaced?: boolean }
  | { type: 'numbered'; start: number; items: string[]; spaced?: boolean }
  | { type: 'bullets'; items: string[]; spaced?: boolean };

/** A report as sections; `spaced` marks a block that follows a blank line. */
export interface ReportDoc {
  version: number;
  sections: { heading: string; blocks: ReportBlock[] }[];
}

export interface ReadingView {
  id: string;
  type: ReadingType;
  category: ReadingCategory | null;
  question: string | null;
  status: string;
  createdAt: string;
  owned: boolean;
  /** Saved to the signed-in account, not an anonymous reading. */
  mine: boolean;
  /** Set while the owner has a share link open. */
  shareKey: string | null;
  /** What the owner says came of it; theirs alone. */
  outcomeNote: string | null;
  outcomeAt: string | null;
  resultBasic: ReadingResult | null;
  simpleReport: string | null;
  simpleReportDoc?: ReportDoc | null;
  detailedUnlocked: boolean;
  detailedPaid: boolean;
  detailedReport: string | null;
  detailedReportDoc?: ReportDoc | null;
  deepInsights: DeepInsightsState;
  pricing: ReadingPricing | null;
}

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

/** What the admin membership page loads and saves. */
export interface MembershipSettings {
  trialDays: number;
  trialLevel: PaidLevel;
  detailFreeDays: number;
  consultationCents: number;
  plans: MembershipPlans;
  discounts: DiscountRow[];
}

export interface MembershipAdminView {
  settings: MembershipSettings;
  /** Every product a discount can apply to, with the list price it starts from. */
  products: { key: string; label: string; baseCents: number | null }[];
}

/** What the admin Stripe page shows: whether the keys are set, never the keys. */
export interface StripeSettingsView {
  enabled: boolean;
  mode: 'test' | 'live';
  hasSecretKey: boolean;
  secretKeyLast4: string;
  hasWebhookSecret: boolean;
  ready: boolean;
  webhookPath: string;
}

/** A visitor's look at a detailed report: its first section. */
export interface DetailPreview {
  preview: string;
  previewDoc: ReportDoc;
  hiddenSections: number;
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

/** What a share link shows: no question, no birth details. */
export interface SharedReading {
  type: ReadingType;
  createdAt: string;
  resultBasic: ReadingResult;
  simpleReport: string;
  simpleReportDoc?: ReportDoc | null;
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
}

export type AiAdapter = 'anthropic' | 'openai' | 'deepseek' | 'openai_compatible';

export interface AiEndpoint {
  id: string;
  name: string;
  adapter: AiAdapter;
  model: string;
  baseUrl: string;
  enabled: boolean;
  order: number;
  hasApiKey?: boolean;
  apiKey?: string;
}

export interface PaymentMethod {
  id: string;
  name: string;
  enabled: boolean;
  qrImage: string;
  order: number;
}

export type TemplateStatus = 'enabled' | 'disabled';
export type EmailTemplateKind =
  | 'email_verification' | 'password_reset' | 'report_ready'
  | 'membership_reminder' | 'trial_reminder' | 'membership_ended' | 'trial_ended';
export type PdfTemplateKind = 'detail' | 'deep_insights';

export interface EmailTemplate {
  id: string;
  name: string;
  kind: EmailTemplateKind;
  status: TemplateStatus;
  subject: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

export interface PdfTemplate {
  id: string;
  name: string;
  kind: PdfTemplateKind;
  status: TemplateStatus;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface FreeformTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  createdAt: string;
  updatedAt: string;
}

/** How an AI draft an admin asked for is getting on; the drafts come once it is done. */
export interface AiDraftProgress {
  status: 'queued' | 'running' | 'done' | 'failed';
  error: string | null;
  deepInsightsDraft?: string | null;
  deepInsightsDraftDoc?: ReportDoc | null;
  followupDraft?: string | null;
}

export interface SiteSettings {
  /** Goes up with every save; sent back, so that a save from an old copy is refused. */
  version?: number;
  siteName: string;
  tagline: string;
  donationEnabled: boolean;
  donationMessage: string;
  supportEmail: string;
  adminNotifyEmail?: string;
  requireEmailVerification: boolean;
  pricing: {
    tarot: { detail: number; deepInsights: number };
    astrology: { detail: number; deepInsights: number };
    spreads: { detail: number; deepInsights: number };
    transit?: { detail: number; deepInsights: number };
    synastry?: { detail: number; deepInsights: number };
    forecast?: { detail: number; deepInsights: number };
    personal?: { detail: number; deepInsights: number };
    relationship?: { detail: number; deepInsights: number };
  };
  aiMechanism: {
    autoGenerateOnPayment: boolean;
    endpoints: AiEndpoint[];
  };
  paymentMethods: PaymentMethod[];
  smtp: SmtpSettings;
  emailTemplates: EmailTemplate[];
  pdfTemplates: PdfTemplate[];
  freeformTemplates: FreeformTemplate[];
}

export interface SmtpSettings {
  enabled: boolean;
  host: string;
  port: number;
  secure: boolean;
  username: string;
  password?: string;
  hasPassword?: boolean;
  fromName: string;
  fromEmail: string;
  replyTo: string;
  publicSiteUrl: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface VisitorDay {
  day: string;
  views: number;
  visitors: number;
  signedInViews: number;
}

export interface VisitorPage {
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
export interface DashboardPeriod {
  users: number;
  readings: number;
  paidOrders: number;
  revenueCents: number;
}

/** Things that went wrong lately, counted on the server. */
export interface DashboardAlerts {
  aiFailures: number;
  emailFailures: number;
  /** Card payments a person has to look at, disputes included. */
  paymentProblems: number;
  consultationsOverdue: number;
  overdueHours: number;
}

export interface DashboardTrendDay {
  day: string;
  users: number;
  readings: number;
  paidOrders: number;
  revenueCents: number;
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
