'use client';

import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';
import BirthFields from './BirthFields';
import ChartFormShell from './ChartFormShell';
import YearResult from './YearResult';
import { birthPayload } from './birth';
import { useToday } from './useToday';

export default function YearMode() {
  const [birth, setBirth] = useDraft('self');
  const [draft, setDraft] = useDraft('yearly');
  const today = useToday();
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
    <ChartFormShell
      id="yearly" question={question} onQuestion={(value) => setDraft({ question: value })}
      placeholder="What does this year hold for my work?"
      button="Show my year" busyButton="Calculating…" loading={loading} error={error} onCast={cast}
      readingId={reading?.id} result={reading && <YearResult result={reading.resultBasic} />}
    >
      <p className="form-note" style={{ marginBottom: 30 }}>
        The twelve months ahead: the dates the slower planets meet your birth chart, month by month.
      </p>
      <BirthFields idPrefix="yearly" value={birth} onChange={setBirth} />
      <div className="form-field">
        <label htmlFor="yearly-start">Starting from</label>
        <input id="yearly-start" type="date" value={start} onChange={(e) => setDraft({ start: e.target.value })} />
      </div>
    </ChartFormShell>
  );
}
