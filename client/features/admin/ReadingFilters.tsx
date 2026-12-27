import { READING_TYPES } from '@/lib/readingTypes';
import type { AdminReadings } from './useAdminReadings';

export default function ReadingFilters({ list }: { list: AdminReadings }) {
  return (
    <form className="order-filters" onSubmit={(event) => { event.preventDefault(); list.search(); }}>
      <select aria-label="Type" value={list.type} disabled={list.loading} onChange={(e) => list.changeType(e.target.value)}>
        <option value="">All types</option>
        {Object.entries(READING_TYPES).map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
      </select>
      <input
        type="search"
        aria-label="Search readings"
        placeholder="Question, customer or notes"
        maxLength={200}
        value={list.q}
        onChange={(e) => list.setQ(e.target.value)}
      />
      <button className="btn btn-ghost btn-compact" type="submit" disabled={list.loading}>Search</button>
    </form>
  );
}
