'use client';

import { useEffect, useState } from 'react';
import type { BirthDraft } from './birth';
import PlaceSearch from './PlaceSearch';

interface BirthFieldsProps {
  /** Keeps ids unique when two people are entered on one page. */
  idPrefix: string;
  value: BirthDraft;
  onChange: (value: BirthDraft) => void;
}

export default function BirthFields({ idPrefix, value, onChange }: BirthFieldsProps) {
  const [zones, setZones] = useState<string[]>([]);
  // Filled after mount: the list comes from the visitor's browser.
  useEffect(() => {
    setZones(Intl.supportedValuesOf('timeZone'));
  }, []);

  const bind = (field: keyof BirthDraft) => ({
    id: `${idPrefix}-${field}`,
    value: value[field],
    onChange: (event: { target: { value: string } }) => onChange({ ...value, [field]: event.target.value }),
  });
  const label = (field: keyof BirthDraft, text: string) => <label htmlFor={`${idPrefix}-${field}`}>{text}</label>;

  return (
    <>
      <div className="form-field">
        {label('birthDate', 'Birth date')}
        <input type="date" {...bind('birthDate')} />
      </div>
      <div className="form-field">
        {label('birthTime', 'Birth time (optional, improves accuracy)')}
        <input type="time" {...bind('birthTime')} />
      </div>
      <PlaceSearch idPrefix={idPrefix} value={value} onChange={onChange} />
      <div className="form-row">
        <div className="form-field">
          {label('latitude', 'Latitude (optional — needed for houses)')}
          <input type="number" step="0.0001" placeholder="e.g. 40.7128" {...bind('latitude')} />
        </div>
        <div className="form-field">
          {label('longitude', 'Longitude')}
          <input type="number" step="0.0001" placeholder="e.g. -74.0060" {...bind('longitude')} />
        </div>
      </div>
      <div className="form-row">
        <div className="form-field">
          {label('timeZone', 'Time zone (optional — detected from the birthplace)')}
          <input list={`${idPrefix}-zones`} placeholder="e.g. Asia/Shanghai" {...bind('timeZone')} />
          <datalist id={`${idPrefix}-zones`}>
            {zones.map((zone) => <option key={zone} value={zone} />)}
          </datalist>
          <span className="form-note">Daylight saving for the birth date is applied automatically.</span>
          {value.timeZone === 'Asia/Urumqi' && (
            <div className="mt-8">
              <p className="form-note mb-8">Many records in Xinjiang use Beijing time, two hours ahead of Asia/Urumqi. Which one does yours use?</p>
              <button type="button" className="btn btn-ghost btn-compact" onClick={() => onChange({ ...value, timeZone: 'Asia/Shanghai' })}>
                Use Beijing time
              </button>
            </div>
          )}
        </div>
        <div className="form-field">
          {label('utcOffset', 'UTC offset in minutes (optional manual override)')}
          <input type="number" placeholder="e.g. 480 or -300" {...bind('utcOffset')} />
        </div>
      </div>
    </>
  );
}
