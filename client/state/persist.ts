// The only code that reads or writes sessionStorage. The browser empties it when
// the tab is closed; the store empties it when a signed-in session ends.
import {
  EMPTY_STATE, HISTORY_LIMIT,
  type HistoryEntry, type SessionState, type StoredReading, type Surface,
} from './reducer';

export const SESSION_KEY = 'tarawing_session_v1';
// Raise this, and the key, when a stored shape stops being readable.
const VERSION = 1;

type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
type Unknown = Record<string, unknown>;

const isObject = (value: unknown): value is Unknown => !!value && typeof value === 'object' && !Array.isArray(value);
const isText = (value: unknown): value is string => typeof value === 'string';

const RESULT_SHAPE: Record<Surface, (result: Unknown) => boolean> = {
  tarot: (result) => Array.isArray(result.cards),
  spreads: (result) => Array.isArray(result.cards),
  planets: (result) => Array.isArray(result.cards),
  natal: (result) => isObject(result.sun),
  transit: (result) => result.kind === 'transit' && isObject(result.natal) && isObject(result.transit),
  synastry: (result) => result.kind === 'synastry' && isObject(result.first) && isObject(result.second),
  yearly: (result) => result.kind === 'yearly' && isObject(result.natal) && Array.isArray(result.events),
  personal: (result) => result.kind === 'personal',
};

/** Takes each saved value only where it has the same shape as the empty one. */
function matching<T>(empty: T, saved: unknown): T {
  // A null default stands for "optional text".
  if (empty === null) return (isText(saved) ? saved : null) as T;
  if (isObject(empty)) {
    const source = isObject(saved) ? saved : {};
    return Object.fromEntries(
      Object.entries(empty).map(([key, value]) => [key, matching(value, source[key])]),
    ) as T;
  }
  return typeof saved === typeof empty ? saved as T : empty;
}

function readResults(saved: unknown): SessionState['results'] {
  if (!isObject(saved)) return {};
  return Object.fromEntries(Object.entries(RESULT_SHAPE).flatMap(([surface, fits]) => {
    const item = saved[surface];
    const valid = isObject(item) && isText(item.id) && isText(item.type)
      && isObject(item.resultBasic) && fits(item.resultBasic);
    return valid ? [[surface, item as unknown as StoredReading]] : [];
  }));
}

function readDraws(saved: unknown): SessionState['draws'] {
  if (!isObject(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter(
    ([surface, draw]) => Object.hasOwn(RESULT_SHAPE, surface) && isObject(draw) && isText(draw.number) && isText(draw.of),
  ));
}

function readHistory(saved: unknown): HistoryEntry[] {
  if (!Array.isArray(saved)) return [];
  return saved.filter((item): item is HistoryEntry => isObject(item)
    && isText(item.id) && isText(item.type) && isText(item.question) && isText(item.createdAt))
    .slice(0, HISTORY_LIMIT);
}

function readDocs(saved: unknown): SessionState['simpleReportDocs'] {
  if (!isObject(saved)) return {};
  return Object.fromEntries(Object.entries(saved).filter(
    ([, doc]) => isObject(doc) && Array.isArray(doc.sections),
  )) as SessionState['simpleReportDocs'];
}

export function loadState(storage: StorageLike | null): SessionState {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(SESSION_KEY) ?? 'null');
    if (!isObject(parsed) || parsed.version !== VERSION || !isObject(parsed.state)) return EMPTY_STATE;
    const saved = parsed.state;
    const reports = isObject(saved.simpleReports) ? Object.entries(saved.simpleReports) : [];
    return {
      owner: isText(saved.owner) ? saved.owner : null,
      epoch: typeof saved.epoch === 'number' ? saved.epoch : 0,
      drafts: matching(EMPTY_STATE.drafts, saved.drafts),
      results: readResults(saved.results),
      history: readHistory(saved.history),
      simpleReports: Object.fromEntries(reports.filter((entry): entry is [string, string] => isText(entry[1]))),
      simpleReportDocs: readDocs(saved.simpleReportDocs),
      draws: readDraws(saved.draws),
      pending: {},
    };
  } catch {
    return EMPTY_STATE;
  }
}

export function saveState(storage: StorageLike | null, state: SessionState): void {
  try {
    storage?.setItem(SESSION_KEY, JSON.stringify({ version: VERSION, state: { ...state, pending: {} } }));
  } catch {
    // Full or blocked storage: the page keeps working, only without restore.
  }
}

const SAVE_EVERY_MS = 300;

/**
 * Writes the state a few times a second instead of at every key. A change of person
 * is written at once, so that nothing of one stays behind for the next.
 */
export function createSaver(storage: StorageLike | null) {
  let last: SessionState | null = null;
  let waiting = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (waiting && last) saveState(storage, last);
    waiting = false;
  }
  function save(state: SessionState) {
    const samePerson = last?.owner === state.owner && last.epoch === state.epoch;
    last = state;
    waiting = true;
    if (!samePerson) flush();
    else timer ??= setTimeout(flush, SAVE_EVERY_MS);
  }
  return { flush, save };
}
