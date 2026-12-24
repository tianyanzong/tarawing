'use client';

import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';
import BirthFields from './BirthFields';
import ChartFormShell from './ChartFormShell';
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
    <ChartFormShell
      id="natal" question={question} onQuestion={(value) => setDraft({ question: value })}
      placeholder="What should I focus on this year?"
      button="Cast my chart" busyButton="Casting…" loading={loading} error={error} onCast={cast}
      readingId={reading?.id} result={reading && <ChartResult chart={reading.resultBasic} />}
    >
      <p className="form-note" style={{ marginBottom: 30 }}>
        Planet positions need your birth date. The Ascendant, Midheaven and houses
        also need your exact birth time and birth location.
      </p>
      <BirthFields idPrefix="natal" value={birth} onChange={setBirth} />
    </ChartFormShell>
  );
}
