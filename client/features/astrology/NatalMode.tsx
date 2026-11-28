'use client';

import ReportFlow from '@/features/report/ReportFlow';
import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';
import BirthFields from './BirthFields';
import ChartResult from './ChartResult';
import { birthPayload } from './birth';

export default function NatalMode() {
  const [birth, setBirth] = useDraft('self');
  const [{ question }, setDraft] = useDraft('natal');
  const { loading, error, reading, request, setError } = useReadingRequest('natal');

  function cast() {
    if (!birth.birthDate) { setError('Birth date is required.'); return; }
    request(
      () => ({ type: 'astrology_natal', ...birthPayload(birth), question: question || undefined }),
      'Could not cast the chart. Please try again.',
    );
  }

  return (
    <>
      <p className="form-note" style={{ marginBottom: 30 }}>
        Planet positions need your birth date. The Ascendant, Midheaven and houses
        also need your exact birth time and birth location.
      </p>
      <BirthFields idPrefix="natal" value={birth} onChange={setBirth} />
      <div className="form-field">
        <label htmlFor="natal-question">Your question (optional)</label>
        <textarea id="natal-question" rows={3} value={question} onChange={(e) => setDraft({ question: e.target.value })} placeholder="What should I focus on this year?" />
      </div>

      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Casting…' : 'Cast my chart'}
      </button>
      {error && <p className="form-error" style={{ marginTop: 14 }}>{error}</p>}

      {reading && (
        <div style={{ marginTop: 30 }}>
          <ChartResult chart={reading.resultBasic} />
          <ReportFlow key={reading.id} readingId={reading.id} />
        </div>
      )}
    </>
  );
}
