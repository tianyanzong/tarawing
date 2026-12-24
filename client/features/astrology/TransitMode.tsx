'use client';

import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';
import BirthFields from './BirthFields';
import ChartFormShell from './ChartFormShell';
import PairedResult from './PairedResult';
import { birthPayload } from './birth';
import { useToday } from './useToday';

export default function TransitMode() {
  const [birth, setBirth] = useDraft('self');
  const [draft, setDraft] = useDraft('transit');
  const today = useToday();
  const { loading, error, reading, request, setError } = useReadingRequest('transit');
  // An untouched date follows the calendar, so it is not saved.
  const date = draft.date ?? today;
  const { time, question } = draft;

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
    <ChartFormShell
      id="transit" question={question} onQuestion={(value) => setDraft({ question: value })}
      placeholder="What is this period asking of me?"
      button="Show transits" busyButton="Calculating…" loading={loading} error={error} onCast={cast}
      readingId={reading?.id} result={reading && <PairedResult result={reading.resultBasic} />}
    >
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
    </ChartFormShell>
  );
}
