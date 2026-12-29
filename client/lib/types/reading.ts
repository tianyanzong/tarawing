// Readings, their reports and what may be done with them.
import type { ReadingCategory, ReadingType } from '../readingTypes';
import type { NatalChartResult, SynastryResult, TransitResult, YearResult } from './chart';
import type { MembershipLevel } from './membership';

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
  // Readings from before the draw could be repeated have none of these.
  positionIndex?: number;
  positionMeaning?: string | null;
  cardId?: string;
  isReversed?: boolean;
}

/** What a draw was dealt from. Only the owner of the reading gets it. */
export interface DrawProof {
  /** Names the way of dealing that the seed was used with. */
  version: number;
  seed: string;
  seedHash: string;
  reversedProbability: number;
  cut: boolean;
}

export interface SpreadResult {
  spread?: string;
  label?: string;
  deck: string;
  cards: DrawnCard[];
}

/** Nothing is computed for a question a person answers. */
export interface PersonalResult {
  kind: 'personal';
}

export type ReadingResult = SpreadResult | NatalChartResult | TransitResult | SynastryResult | YearResult
  | PersonalResult;

export type ReportBlock =
  | { type: 'paragraph'; text: string; spaced?: boolean }
  | { type: 'numbered'; start: number; items: string[]; spaced?: boolean }
  | { type: 'bullets'; items: string[]; spaced?: boolean };

/** A report as sections; `spaced` marks a block that follows a blank line. */
export interface ReportDoc {
  version: number;
  sections: { heading: string; blocks: ReportBlock[] }[];
}

export interface ReadingSummary {
  id: string;
  type: ReadingType;
  category: ReadingCategory | null;
  question: string | null;
  status: string;
  detailedReportReady: boolean;
  deepInsightsReady: boolean;
  /** A search found it by the customer's own note, not by its question. */
  foundInNote?: boolean;
  /** Neither its question nor the note: one of its reports. */
  foundInReport?: boolean;
  createdAt: string;
}

export interface FollowUp {
  question: string;
  askedAt: string;
  answer: string | null;
  answeredAt: string | null;
  /** Still unanswered after the promised three days. */
  late?: boolean;
}

export interface DeepInsightsState {
  /** True once, after the report is published and before anything is asked. */
  canAskFollowUp?: boolean;
  followUp?: FollowUp | null;
  ordered: boolean;
  paid: boolean;
  ready: boolean;
  pending: boolean; // paid, but report not generated yet (manual or failed auto-gen)
  /** Still pending after the promised three days. */
  late?: boolean;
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
  /** How many days a new account reads detailed reports for free; 0 is none. */
  detailFreeDays: number;
  /** What this viewer pays: their membership price. */
  deepInsightsCents: number;
  /** The price before any membership discount. */
  listCents: number;
  discountPercent: number;
  level: MembershipLevel;
}

/** The full shape returned by GET /api/readings/:id — drives the whole
 * free reports -> paid Deep Insights UI. */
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
  /** Null for charts and for readings from before it was kept. */
  drawProof?: DrawProof | null;
  simpleReport: string | null;
  simpleReportDoc?: ReportDoc | null;
  detailedUnlocked: boolean;
  detailedPaid: boolean;
  detailedReport: string | null;
  detailedReportDoc?: ReportDoc | null;
  deepInsights: DeepInsightsState;
  pricing: ReadingPricing | null;
}

/** A visitor's look at a detailed report: its first section. */
export interface DetailPreview {
  preview: string;
  previewDoc: ReportDoc;
  hiddenSections: number;
}

/** What a share link shows: no question, no birth details. */
export interface SharedReading {
  type: ReadingType;
  createdAt: string;
  resultBasic: ReadingResult;
  simpleReport: string;
  simpleReportDoc?: ReportDoc | null;
}

/** What the picture beside a share link shows; a chart has no cards. */
export interface SharedPicture {
  type: ReadingType;
  cards: { position: string; name: string; reversed: boolean; image: string }[];
}

export type DailyTopic = 'relationships' | 'career' | 'money';

export interface DailyCard {
  id: string;
  date: string;
  topic: DailyTopic | null;
  card: { name: string; reversed: boolean };
  message: string;
}
