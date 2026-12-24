'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import type { BirthDraft } from './birth';

export interface Place {
  label: string;
  latitude: number;
  longitude: number;
  timeZone: string | null;
}

interface PlaceSearchProps {
  idPrefix: string;
  value: BirthDraft;
  onChange: (value: BirthDraft) => void;
}

/** Finds a city by name and fills in its coordinates and time zone. */
export default function PlaceSearch({ idPrefix, value, onChange }: PlaceSearchProps) {
  const [text, setText] = useState('');
  const [places, setPlaces] = useState<Place[]>([]);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState(-1);
  // Answers that arrive after the next keystroke are dropped.
  const latest = useRef(0);
  // The name a choice put in the field is not something to search for.
  const chosen = useRef('');
  const id = `${idPrefix}-place`;
  // Results stay in state until the next answer; a short text shows none.
  const shown = text.trim().length < 2 ? [] : places;

  useEffect(() => {
    const query = text.trim();
    const ask = ++latest.current;
    if (query.length < 2 || query === chosen.current) return undefined;
    const timer = setTimeout(async () => {
      try {
        const found = await api.get<Place[]>(`/api/places?q=${encodeURIComponent(query)}`);
        if (ask === latest.current) { setPlaces(found); setFailed(false); setActive(-1); }
      } catch {
        if (ask === latest.current) { setPlaces([]); setFailed(true); }
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [text]);

  function choose(place: Place) {
    latest.current += 1;
    chosen.current = place.label.trim();
    setText(place.label);
    setPlaces([]);
    onChange({
      ...value,
      latitude: String(place.latitude),
      longitude: String(place.longitude),
      timeZone: place.timeZone || value.timeZone,
    });
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (!shown.length) return;
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((i) => (i + 1) % shown.length); }
    if (event.key === 'ArrowUp') { event.preventDefault(); setActive((i) => (i <= 0 ? shown.length - 1 : i - 1)); }
    if (event.key === 'Enter' && active >= 0) { event.preventDefault(); choose(shown[active]); }
    if (event.key === 'Escape') setPlaces([]);
  }

  return (
    <div className="form-field place-search">
      <label htmlFor={id}>Birthplace (optional — search a city to fill the fields below)</label>
      <div className="place-search__box">
        <input
          id={id}
          role="combobox"
          aria-expanded={shown.length > 0}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
          autoComplete="off"
          placeholder="e.g. Chengdu or 成都"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
        />
        {shown.length > 0 && (
          <ul className="place-search__list" id={`${id}-list`} role="listbox">
            {shown.map((place, i) => (
              <li
                key={`${place.label}-${place.latitude}-${place.longitude}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'is-active' : undefined}
                onMouseDown={(event) => { event.preventDefault(); choose(place); }}
              >
                {place.label}
              </li>
            ))}
          </ul>
        )}
      </div>
      {failed && <span className="form-note">City search is unavailable. Enter the latitude and longitude below.</span>}
      <span className="form-note">
        City data from <a href="https://www.geonames.org" target="_blank" rel="noopener noreferrer">GeoNames</a> (CC BY 4.0).
        Places under 5,000 people are not listed.
      </span>
    </div>
  );
}
