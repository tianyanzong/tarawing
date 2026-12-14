'use client';

import { useEffect, useState } from 'react';
import ReportFlow from '@/features/report/ReportFlow';
import SessionForm from '@/features/readings/SessionForm';
import { useReadingRequest } from '@/features/readings/useReadingRequest';
import BirthFields from '@/features/astrology/BirthFields';
import { birthPayload } from '@/features/astrology/birth';
import { api } from '@/lib/api';
import { money } from '@/lib/labels';
import { useDraft } from '@/state/sessionStore';

/** The current price, or null until it is known. */
function usePersonalPrice() {
  const [cents, setCents] = useState<number | null>(null);
  useEffect(() => {
    api.get<{ personal?: { deepInsights: number } }>('/api/pricing')
      .then((pricing) => setCents(pricing.personal?.deepInsights ?? null))
      .catch(() => {});
  }, []);
  return cents;
}

export default function AskReader() {
  const [birth, setBirth] = useDraft('self');
  const [{ question }, setDraft] = useDraft('personal');
  const { loading, error, reading, request, setError } = useReadingRequest('personal');
  const price = usePersonalPrice();

  function send() {
    if (!question.trim()) { setError('Write the question you want answered.'); return; }
    request(() => ({
      type: 'personal_reading',
      question: question.trim(),
      ...(birth.birthDate ? birthPayload(birth) : {}),
    }), 'Your question could not be sent. Please try again.');
  }

  return (
    <SessionForm>
      <p className="form-note" style={{ marginBottom: 24 }}>
        Ask one question and a reader writes you a personal answer.
        {price !== null && ` ${money(price)} per question.`} Your question stays private.
      </p>
      <div className="form-field">
        <label htmlFor="personal-question">Your question</label>
        <textarea id="personal-question" rows={4} maxLength={500} value={question}
          onChange={(e) => setDraft({ question: e.target.value })}
          placeholder="Describe the situation and what you would like to understand." />
      </div>
      <p className="form-note" style={{ marginBottom: 12 }}>
        Optional: your birth details, if you would like the reader to use your chart.
      </p>
      <BirthFields idPrefix="personal" value={birth} onChange={setBirth} />
      <button className="btn btn-primary" onClick={send} disabled={loading}>
        {loading ? 'Sending…' : 'Continue'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}
      {reading && <ReportFlow key={reading.id} readingId={reading.id} />}
    </SessionForm>
  );
}
