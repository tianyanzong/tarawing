// Everything the visitor has typed and drawn in this tab. Pure: no React and no
// browser storage, so each change can be tested and traced to one action.
import type { ReportDoc } from '../lib/types';
import { EMPTY_BIRTH, type BirthDraft } from '../features/astrology/birth';
import type {
  DrawnCard, DrawProof, NatalChartResult, PersonalResult, ReadingType, SpreadResult, SynastryResult, TransitResult, YearResult,
} from '../lib/types';

/** Each place that creates readings keeps its own current result. */
export interface ResultBySurface {
  tarot: { deck?: string; cards: DrawnCard[] };
  spreads: SpreadResult;
  planets: SpreadResult;
  natal: NatalChartResult;
  transit: TransitResult;
  synastry: SynastryResult;
  yearly: YearResult;
  personal: PersonalResult;
}
export type Surface = keyof ResultBySurface;

export interface StoredReading<S extends Surface = Surface> {
  id: string;
  type: ReadingType;
  resultBasic: ResultBySurface[S];
  drawProof?: DrawProof | null;
}

export interface HistoryEntry {
  id: string;
  type: ReadingType;
  question: string;
  createdAt: string;
}

/** A draw whose answer never came: its number, and what it asked for. */
export interface OpenDraw { number: string; of: string }

export interface Drafts {
  tarot: { deck: string; question: string };
  spreads: { spread: string; question: string };
  planets: { question: string };
  astrology: { mode: string };
  /** The visitor's own birth data, shared by natal, transit and synastry. */
  self: BirthDraft;
  partner: BirthDraft;
  natal: { question: string };
  /** A null date means today. */
  transit: { date: string | null; time: string; question: string };
  synastry: { name: string; partnerName: string; question: string; yearAhead: boolean };
  /** A null start means today. */
  yearly: { start: string | null; question: string };
  personal: { question: string };
  consult: { question: string };
  /** From an invitation link, until an account is opened. */
  register: { invite: string };
  /** The discount code of a link, offered when paying. */
  promotion: { code: string };
}

export interface SessionState {
  /** The account this state belongs to; null for a visitor who is not signed in. */
  owner: string | null;
  /** Counts how often the state was discarded, so late answers can be refused. */
  epoch: number;
  drafts: Drafts;
  results: { [S in Surface]?: StoredReading<S> };
  history: HistoryEntry[];
  /** Free reports the server does not keep, by reading id. */
  simpleReports: Record<string, string>;
  simpleReportDocs: Record<string, ReportDoc>;
  /** Draws to ask for again under the same number, per surface. */
  draws: { [S in Surface]?: OpenDraw };
  /** The newest request still waiting for an answer, per surface. */
  pending: { [S in Surface]?: string };
}

export const HISTORY_LIMIT = 20;

export const EMPTY_STATE: SessionState = {
  owner: null,
  epoch: 0,
  drafts: {
    tarot: { deck: 'tarot', question: '' },
    spreads: { spread: 'lenormand_pair', question: '' },
    planets: { question: '' },
    astrology: { mode: 'natal' },
    self: EMPTY_BIRTH,
    partner: EMPTY_BIRTH,
    natal: { question: '' },
    transit: { date: null, time: '', question: '' },
    synastry: { name: '', partnerName: '', question: '', yearAhead: false },
    yearly: { start: null, question: '' },
    personal: { question: '' },
    consult: { question: '' },
    register: { invite: '' },
    promotion: { code: '' },
  },
  results: {},
  history: [],
  simpleReports: {},
  simpleReportDocs: {},
  draws: {},
  pending: {},
};

export type DraftAction = {
  [K in keyof Drafts]: { type: 'draft'; slice: K; patch: Partial<Drafts[K]> };
}[keyof Drafts];

export type SessionAction =
  | DraftAction
  | { type: 'restore'; state: SessionState }
  | { type: 'owner'; userId: string | null }
  | { type: 'requested'; surface: Surface; requestId: string }
  | {
    type: 'received'; surface: Surface; requestId: string; epoch: number;
    reading: StoredReading; question: string; createdAt: string;
  }
  | { type: 'failed'; surface: Surface; requestId: string }
  | { type: 'cleared'; surface: Surface }
  | { type: 'drawOpened'; surface: Surface; epoch: number; draw: OpenDraw }
  | { type: 'drawSettled'; surface: Surface; epoch: number; number: string }
  | { type: 'forgot'; id: string }
  | { type: 'simpleReport'; id: string; epoch: number; text: string; doc?: ReportDoc | null };

function without<T extends object>(record: T, key: keyof T): T {
  const next = { ...record };
  delete next[key];
  return next;
}

/** Keeps anonymous work at sign-in; discards everything when the identity otherwise changes. */
function ownedBy(state: SessionState, userId: string | null): SessionState {
  if (state.owner === userId) return state;
  if (state.owner === null) return { ...state, owner: userId };
  return { ...EMPTY_STATE, owner: userId, epoch: state.epoch + 1 };
}

function received(state: SessionState, action: Extract<SessionAction, { type: 'received' }>): SessionState {
  if (action.epoch !== state.epoch) return state;
  const { surface, reading } = action;
  const entry = { id: reading.id, type: reading.type, question: action.question, createdAt: action.createdAt };
  const history = [entry, ...state.history.filter((item) => item.id !== reading.id)].slice(0, HISTORY_LIMIT);
  const latest = state.pending[surface] === action.requestId;
  const results = latest ? { ...state.results, [surface]: reading } : state.results;
  const kept = new Set([...history.map((item) => item.id), ...Object.values(results).map((item) => item.id)]);
  return {
    ...state,
    history,
    results,
    pending: latest ? without(state.pending, surface) : state.pending,
    simpleReports: Object.fromEntries(Object.entries(state.simpleReports).filter(([id]) => kept.has(id))),
    simpleReportDocs: Object.fromEntries(Object.entries(state.simpleReportDocs).filter(([id]) => kept.has(id))),
  };
}

function forgot(state: SessionState, id: string): SessionState {
  return {
    ...state,
    history: state.history.filter((item) => item.id !== id),
    results: Object.fromEntries(Object.entries(state.results).filter(([, item]) => item.id !== id)),
    simpleReports: without(state.simpleReports, id),
    simpleReportDocs: without(state.simpleReportDocs, id),
  };
}

export function sessionReducer(state: SessionState, action: SessionAction): SessionState {
  switch (action.type) {
    case 'restore':
      // Anything discarded or requested before the restore stays settled.
      return { ...action.state, epoch: Math.max(state.epoch, action.state.epoch) };
    case 'owner':
      return ownedBy(state, action.userId);
    case 'draft':
      return {
        ...state,
        drafts: { ...state.drafts, [action.slice]: { ...state.drafts[action.slice], ...action.patch } },
      };
    case 'requested':
      return {
        ...state,
        // The last result stays until the new one arrives: a failed draw loses nothing.
        pending: { ...state.pending, [action.surface]: action.requestId },
      };
    case 'received':
      return received(state, action);
    case 'failed':
      return state.pending[action.surface] === action.requestId
        ? { ...state, pending: without(state.pending, action.surface) }
        : state;
    case 'cleared':
      return {
        ...state,
        results: without(state.results, action.surface),
        pending: without(state.pending, action.surface),
      };
    case 'drawOpened':
      if (action.epoch !== state.epoch) return state;
      return { ...state, draws: { ...state.draws, [action.surface]: action.draw } };
    case 'drawSettled':
      if (action.epoch !== state.epoch || state.draws[action.surface]?.number !== action.number) return state;
      return { ...state, draws: without(state.draws, action.surface) };
    case 'forgot':
      return forgot(state, action.id);
    case 'simpleReport':
      if (action.epoch !== state.epoch) return state;
      return {
        ...state,
        simpleReports: { ...state.simpleReports, [action.id]: action.text },
        simpleReportDocs: action.doc
          ? { ...state.simpleReportDocs, [action.id]: action.doc }
          : without(state.simpleReportDocs, action.id),
      };
    default:
      return state;
  }
}
