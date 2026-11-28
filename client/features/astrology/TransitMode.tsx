'use client';

import { useEffect, useState } from 'react';
import ReportFlow from '@/features/report/ReportFlow';
import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';
import BirthFields from './BirthFields';
import PairedResult from './PairedResult';
import { birthPayload } from './birth';

/** Today as the visitor's calendar shows it. */
function localToday() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function TransitMode() {
  const [birth, setBirth] = useDraft('self');
  const [draft, setDraft] = useDraft('transit');
  const [today, setToday] = useState('');
  const { loading, error, reading, request, setError } = useReadingRequest('transit');
  // An untouched date follows the calendar, so it is not saved.
  const date = draft.date ?? today;
  const { time, question } = draft;

  // Set after mount so server and client markup match.
  useEffect(() => {
    setToday(localToday());
  }, []);

  function cast() {
    if (!birth.birthDate) { setError('Birth date is required.'); return; }
    request(() => ({
      type: 'astrology_transit',
      ...birthPayload(birth),
      transitDate: date || undefined,
      transitTime: time || undefined,
      question: question || undefined,
    }), 'Could not cast the chart. Please try again.');
  }

  return (
    <>
      <p className="form-note" style={{ marginBottom: 30 }}>
        See where the planets on a chosen date touch your birth chart.
      </p>
      <BirthFields idPrefix="transit" value={birth} onChange={setBirth} />
      <div className="form-row">
        <div className="form-field">
          <label htmlFor="transit-date">Transit date</label>
          <input id="transit-date" type="date" value={date} onChange={(e) => setDraft({ date: e.target.value })} />
        </div>
        <div className="form-field">
          <label htmlFor="transit-time">Transit time (optional, noon if empty)</label>
          <input id="transit-time" type="time" value={time} onChange={(e) => setDraft({ time: e.target.value })} />
        </div>
      </div>
      <div className="form-field">
        <label htmlFor="transit-question">Your question (optional)</label>
        <textarea id="transit-question" rows={3} value={question} onChange={(e) => setDraft({ question: e.target.value })} placeholder="What is this period asking of me?" />
      </div>

      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Calculating…' : 'Show transits'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {reading && (
        <div style={{ marginTop: 30 }}>
          <PairedResult result={reading.resultBasic} />
          <ReportFlow key={reading.id} readingId={reading.id} />
        </div>
      )}
    </>
  );
}
