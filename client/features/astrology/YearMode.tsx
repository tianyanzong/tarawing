'use client';

import { useSyncExternalStore } from 'react';
import ReportFlow from '@/features/report/ReportFlow';
import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';
import BirthFields from './BirthFields';
import YearResult from './YearResult';
import { birthPayload } from './birth';

/** Today as the visitor's calendar shows it. */
function localToday() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The calendar does not change while the page is open.
const neverChanges = () => () => {};

export default function YearMode() {
  const [birth, setBirth] = useDraft('self');
  const [draft, setDraft] = useDraft('yearly');
  // Empty on the server so that server and client markup match.
  const today = useSyncExternalStore(neverChanges, localToday, () => '');
  const { loading, error, reading, request, setError } = useReadingRequest('yearly');
  // An untouched date follows the calendar, so it is not saved.
  const start = draft.start ?? today;
  const { question } = draft;

  function cast() {
    if (!birth.birthDate) { setError('Birth date is required.'); return; }
    request(() => ({
      type: 'astrology_yearly',
      ...birthPayload(birth),
      transitDate: start || undefined,
      question: question || undefined,
    }), 'Could not work out the year. Please try again.');
  }

  return (
    <>
      <p className="form-note" style={{ marginBottom: 30 }}>
        The twelve months ahead: the dates the slower planets meet your birth chart, month by month.
      </p>
      <BirthFields idPrefix="yearly" value={birth} onChange={setBirth} />
      <div className="form-field">
        <label htmlFor="yearly-start">Starting from</label>
        <input id="yearly-start" type="date" value={start} onChange={(e) => setDraft({ start: e.target.value })} />
      </div>
      <div className="form-field">
        <label htmlFor="yearly-question">Your question (optional)</label>
        <textarea id="yearly-question" rows={3} value={question} onChange={(e) => setDraft({ question: e.target.value })} placeholder="What does this year hold for my work?" />
      </div>

      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Calculating…' : 'Show my year'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {reading && (
        <div style={{ marginTop: 30 }}>
          <YearResult result={reading.resultBasic} />
          <ReportFlow key={reading.id} readingId={reading.id} />
        </div>
      )}
    </>
  );
}
