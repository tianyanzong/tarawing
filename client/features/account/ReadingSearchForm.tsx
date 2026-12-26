'use client';

import { useState } from 'react';
import { READING_TYPES } from '@/lib/readingTypes';
import { NO_SEARCH, type ReadingSearch } from './useReadingList';

interface Props {
  /** The list on the page is what a search found. */
  searching: boolean;
  loading: boolean;
  onSearch: (search: ReadingSearch) => void;
}

/** Finds saved readings by question, note, report, type and day. */
export default function ReadingSearchForm({ searching, loading, onSearch }: Props) {
  const [form, setForm] = useState(NO_SEARCH);
  const change = (patch: Partial<ReadingSearch>) => setForm((current) => ({ ...current, ...patch }));

  return (
    <form
      className="reading-search"
      role="search"
      aria-label="Your readings"
      onSubmit={(event) => {
        event.preventDefault();
        onSearch(form);
      }}
    >
      <div className="form-field">
        <label htmlFor="reading-q">Question, note or report contains</label>
        <input id="reading-q" type="search" maxLength={200} value={form.q} onChange={(e) => change({ q: e.target.value })} />
      </div>
      <div className="form-field">
        <label htmlFor="reading-type">Type</label>
        <select id="reading-type" value={form.type} onChange={(e) => change({ type: e.target.value })}>
          <option value="">All types</option>
          {Object.entries(READING_TYPES).map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
        </select>
      </div>
      <div className="form-field">
        <label htmlFor="reading-from">From date</label>
        <input id="reading-from" type="date" max={form.to || undefined} value={form.from} onChange={(e) => change({ from: e.target.value })} />
      </div>
      <div className="form-field">
        <label htmlFor="reading-to">To date</label>
        <input id="reading-to" type="date" min={form.from || undefined} value={form.to} onChange={(e) => change({ to: e.target.value })} />
      </div>
      <div className="row">
        <button className="btn btn-primary" type="submit" disabled={loading}>Search</button>
        {searching && (
          <button
            className="btn btn-ghost"
            type="button"
            onClick={() => {
              setForm(NO_SEARCH);
              onSearch(NO_SEARCH);
            }}
          >
            Show all
          </button>
        )}
      </div>
    </form>
  );
}
