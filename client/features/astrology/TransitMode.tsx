'use client';

import { useEffect, useState } from 'react';
import ReportFlow from '@/components/ReportFlow';
import type { TransitResult } from '@/lib/types';
import BirthFields from './BirthFields';
import PairedResult from './PairedResult';
import { EMPTY_BIRTH, birthPayload } from './birth';
import { useReadingRequest } from './useReadingRequest';

/** Today as the visitor's calendar shows it. */
function localToday() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export default function TransitMode() {
  const [birth, setBirth] = useState(EMPTY_BIRTH);
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [question, setQuestion] = useState('');
  const { loading, error, reading, request, setError } = useReadingRequest<TransitResult>();

  // Set after mount so server and client markup match.
  useEffect(() => {
    setDate(localToday());
  }, []);

  function cast() {
    if (!birth.birthDate) { setError('Birth date is required.'); return; }
    request({
      type: 'astrology_transit',
      ...birthPayload(birth),
      transitDate: date || undefined,
      transitTime: time || undefined,
      question: question || undefined,
    });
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
          <input id="transit-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </div>
        <div className="form-field">
          <label htmlFor="transit-time">Transit time (optional, noon if empty)</label>
          <input id="transit-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      </div>
      <div className="form-field">
        <label htmlFor="transit-question">Your question (optional)</label>
        <textarea id="transit-question" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What is this period asking of me?" />
      </div>

      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Calculating…' : 'Show transits'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {reading && (
        <div style={{ marginTop: 30 }}>
          <PairedResult result={reading.result} />
          <ReportFlow readingId={reading.id} />
        </div>
      )}
    </>
  );
}
