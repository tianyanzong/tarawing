'use client';
import { useOutcomeNote } from './useOutcomeNote';

export default function OutcomeNote({ readingId, initial }: { readingId: string; initial: string | null }) {
  const { note, change, save, busy, saved, error } = useOutcomeNote(readingId, initial);

  return (
    <form className="panel outcome-note" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className="form-field">
        <label htmlFor="outcome-note">What happened later?</label>
        <textarea id="outcome-note" rows={4} maxLength={1000} value={note} onChange={(e) => change(e.target.value)} />
      </div>
      <button type="submit" className="btn btn-ghost btn-compact" disabled={busy}>Save note</button>
      <p className="form-note">{saved ? 'Saved. Only you can see this.' : 'Only you can see this note.'}</p>
      {error && <p className="form-error">{error}</p>}
    </form>
  );
}
