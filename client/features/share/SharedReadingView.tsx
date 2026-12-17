'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import ReadingResult from '@/features/readings/ReadingResult';
import ReportText from '@/features/report/ReportText';
import { api, ApiError } from '@/lib/api';
import { typeLabel } from '@/lib/labels';
import type { SharedReading } from '@/lib/types';

export default function SharedReadingView({ shareKey }: { shareKey: string }) {
  const [reading, setReading] = useState<SharedReading | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<SharedReading>(`/api/share/${encodeURIComponent(shareKey)}`)
      .then(setReading)
      .catch((e) => setError(e instanceof ApiError && e.status === 404
        ? 'This link is no longer shared.'
        : 'Could not load this reading.'));
  }, [shareKey]);

  if (error) return <p className="form-error">{error}</p>;
  if (!reading) return <p className="form-note">Loading…</p>;

  return (
    <>
      <h1 className="heading-tarot" style={{ fontSize: 30, marginBottom: 20 }}>{typeLabel(reading.type)}</h1>
      <ReadingResult result={reading.resultBasic} />
      <div id="report" className="panel report-anchor" style={{ marginTop: 24 }}>
        <ReportText doc={reading.simpleReportDoc} text={reading.simpleReport} />
      </div>
      <p style={{ marginTop: 24 }}><Link href="/" className="btn btn-primary">Get your own reading</Link></p>
    </>
  );
}
