// What the admin settings pages load and save.
import type { ReadingCategory } from '../readingTypes';
import type { DiscountRow, MembershipPlans, PaidLevel } from './membership';
import type { PaymentMethod } from './order';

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

/** A notice in the words of an admin. */
export interface NotificationTemplate {
  kind: string;
  title: string;
  message: string;
  updatedAt: string;
}

/** A notice the site sends, in its built-in words. */
export interface NoticeWording {
  kind: string;
  label: string;
  title: string;
  message: string;
  placeholders: { name: string; meaning: string }[];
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

/** Prices in cents. Only the first three categories are in every saved row. */
type CategoryPrice = { detail: number; deepInsights: number };
type LaunchCategory = 'tarot' | 'astrology' | 'spreads';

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
  pricing: Record<LaunchCategory, CategoryPrice> & Partial<Record<ReadingCategory, CategoryPrice>>;
  aiMechanism: {
    autoGenerateOnPayment: boolean;
    endpoints: AiEndpoint[];
  };
  paymentMethods: PaymentMethod[];
  smtp: SmtpSettings;
  emailTemplates: EmailTemplate[];
  pdfTemplates: PdfTemplate[];
  freeformTemplates: FreeformTemplate[];
  /** Only the notices whose words were changed. */
  notificationTemplates?: NotificationTemplate[];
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
  /** The accounts that may pay with test cards in Test mode. */
  testEmails: string[];
}
