'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { ReadingView, SpreadResult, NatalChartResult, SynastryResult, TransitResult, YearResult as Year } from '@/lib/types';
import CardDisplay from '@/features/draw/components/CardDisplay';
import ReportFlow from '@/features/report/ReportFlow';
import { useDeleteReading } from '@/features/account/useDeleteReading';
import { useUserAuth } from '@/lib/auth';
import { typeLabel } from '@/lib/labels';
import ChartResult from '@/features/astrology/ChartResult';
import PairedResult from '@/features/astrology/PairedResult';
import YearResult from '@/features/astrology/YearResult';

function isChart(basic: unknown): basic is NatalChartResult {
  return !!basic && typeof basic === 'object' && 'sun' in (basic as object);
}
function isSpread(basic: unknown): basic is SpreadResult {
  return !!basic && typeof basic === 'object' && 'cards' in (basic as object);
}

const kindOf = (basic: unknown) => (basic as { kind?: string } | null)?.kind;

function isPaired(basic: unknown): basic is TransitResult | SynastryResult {
  return kindOf(basic) === 'transit' || kindOf(basic) === 'synastry';
}
function isYear(basic: unknown): basic is Year {
  return kindOf(basic) === 'yearly';
}

export default function ReadingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [view, setView] = useState<ReadingView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();
  const { status } = useUserAuth();
  const deletion = useDeleteReading(() => router.push('/dashboard'));

  useEffect(() => {
    api.get<ReadingView>(`/api/readings/${id}`).then(setView).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load this reading.'));
  }, [id]);

  if (error) return <div className="container container--narrow" style={{ paddingTop: 60 }}><p className="form-error">{error}</p></div>;
  if (!view) return <div className="container container--narrow" style={{ paddingTop: 60 }}><p className="form-note">Loading…</p></div>;

  return (
    <div className="container container--narrow" style={{ paddingTop: 50, paddingBottom: 70 }}>
      <h1 className="heading-tarot" style={{ fontSize: 30, marginBottom: 8 }}>{typeLabel(view.type)}</h1>
      {view.question && <p className="form-note" style={{ marginBottom: 20 }}>Question: {view.question}</p>}

      {isSpread(view.resultBasic) && <CardDisplay cards={view.resultBasic.cards} />}
      {isPaired(view.resultBasic) && <PairedResult result={view.resultBasic} />}
      {isYear(view.resultBasic) && <YearResult result={view.resultBasic} />}
      {isChart(view.resultBasic) && view.resultBasic.planets && <ChartResult chart={view.resultBasic} />}
      {isChart(view.resultBasic) && !view.resultBasic.planets && (
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 20 }}>
          {view.resultBasic.sun && <span className="tag tag--gold">Sun: {view.resultBasic.sun.sign}</span>}
          {view.resultBasic.moon && <span className="tag tag--gold">Moon: {view.resultBasic.moon.sign}</span>}
          {view.resultBasic.ascendant && <span className="tag tag--gold">Ascendant: {view.resultBasic.ascendant.sign}</span>}
        </div>
      )}

      <ReportFlow readingId={view.id} />

      {status === 'authenticated' && view.owned && (
        <div style={{ marginTop: 32 }}>
          {deletion.error && <p className="form-error">{deletion.error}</p>}
          <button className="btn btn-ghost btn-compact" onClick={() => deletion.remove(view.id)} disabled={deletion.deleting === view.id}>
            Delete this reading
          </button>
        </div>
      )}
    </div>
  );
}
