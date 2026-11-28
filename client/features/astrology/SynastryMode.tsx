'use client';

import { useState } from 'react';
import ReportFlow from '@/components/ReportFlow';
import type { SynastryResult } from '@/lib/types';
import BirthFields from './BirthFields';
import PairedResult from './PairedResult';
import { EMPTY_BIRTH, birthPayload, type BirthDraft } from './birth';
import { useReadingRequest } from './useReadingRequest';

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
  const [names, setNames] = useState({ first: '', second: '' });
  const [first, setFirst] = useState(EMPTY_BIRTH);
  const [second, setSecond] = useState(EMPTY_BIRTH);
  const [question, setQuestion] = useState('');
  const { loading, error, reading, request, setError } = useReadingRequest<SynastryResult>();

  function cast() {
    if (!first.birthDate || !second.birthDate) { setError('Both birth dates are required.'); return; }
    request({
      type: 'astrology_synastry',
      name: names.first.trim() || undefined,
      ...birthPayload(first),
      partner: { name: names.second.trim() || undefined, ...birthPayload(second) },
      question: question || undefined,
    });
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
        idPrefix="first" legend="You" name={names.first}
        onName={(name) => setNames({ ...names, first: name })} birth={first} onBirth={setFirst}
      />
      <PersonFields
        idPrefix="second" legend="The other person" name={names.second}
        onName={(name) => setNames({ ...names, second: name })} birth={second} onBirth={setSecond}
      />
      <div className="form-field">
        <label htmlFor="synastry-question">Your question (optional)</label>
        <textarea id="synastry-question" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="How can we understand each other better?" />
      </div>

      <button className="btn btn-primary" onClick={cast} disabled={loading}>
        {loading ? 'Comparing…' : 'Compare charts'}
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
