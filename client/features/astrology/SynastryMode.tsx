'use client';

import ReportFlow from '@/features/report/ReportFlow';
import { useReadingRequest } from '@/features/readings/useReadingRequest';
import { useDraft } from '@/state/sessionStore';
import BirthFields from './BirthFields';
import PairedResult from './PairedResult';
import { birthPayload, type BirthDraft } from './birth';

interface PersonFieldsProps {
  idPrefix: string;
  legend: string;
  name: string;
  onName: (name: string) => void;
  birth: BirthDraft;
  onBirth: (birth: BirthDraft) => void;
}

function PersonFields({ idPrefix, legend, name, onName, birth, onBirth }: PersonFieldsProps) {
  return (
    <fieldset className="person-fields">
      <legend>{legend}</legend>
      <div className="form-field">
        <label htmlFor={`${idPrefix}-name`}>Name (optional)</label>
        <input id={`${idPrefix}-name`} maxLength={40} value={name} onChange={(e) => onName(e.target.value)} />
      </div>
      <BirthFields idPrefix={idPrefix} value={birth} onChange={onBirth} />
    </fieldset>
  );
}

export default function SynastryMode() {
  const [first, setFirst] = useDraft('self');
  const [second, setSecond] = useDraft('partner');
  const [{ name, partnerName, question, yearAhead }, setDraft] = useDraft('synastry');
  const { loading, error, reading, request, setError } = useReadingRequest('synastry');

  function cast() {
    if (!first.birthDate || !second.birthDate) { setError('Both birth dates are required.'); return; }
    request(() => ({
      type: yearAhead ? 'astrology_relationship' : 'astrology_synastry',
      name: name.trim() || undefined,
      ...birthPayload(first),
      partner: { name: partnerName.trim() || undefined, ...birthPayload(second) },
      question: question || undefined,
    }), 'Could not cast the chart. Please try again.');
  }

  return (
    <>
      <p className="form-note" style={{ marginBottom: 12 }}>
        Compare two birth charts: where they connect, and whose planets fall in whose houses.
      </p>
      <p className="form-note" style={{ marginBottom: 24 }}>
        Enter another person&apos;s birth details only with their permission. They are saved with the reading.
      </p>
      <PersonFields
        idPrefix="first" legend="You" name={name}
        onName={(value) => setDraft({ name: value })} birth={first} onBirth={setFirst}
      />
      <PersonFields
        idPrefix="second" legend="The other person" name={partnerName}
        onName={(value) => setDraft({ partnerName: value })} birth={second} onBirth={setSecond}
      />
      <div className="form-field">
        <label htmlFor="synastry-question">Your question (optional)</label>
        <textarea id="synastry-question" rows={3} value={question} onChange={(e) => setDraft({ question: e.target.value })} placeholder="How can we understand each other better?" />
      </div>

      <label className="form-check">
        <input type="checkbox" checked={yearAhead} onChange={(e) => setDraft({ yearAhead: e.target.checked })} />
        <span>Relationship report: add the next twelve months for both of you</span>
      </label>
      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Comparing…' : 'Compare charts'}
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
