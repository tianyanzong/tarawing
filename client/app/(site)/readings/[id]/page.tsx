'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import Notice from '@/features/site/Notice';
import type { ReadingView } from '@/lib/types';
import DrawProofPanel from '@/features/draw/components/DrawProofPanel';
import OutcomeNote from '@/features/readings/OutcomeNote';
import ReadingResult from '@/features/readings/ReadingResult';
import ShareImageButton from '@/features/share/ShareImageButton';
import SharePanel from '@/features/share/SharePanel';
import ReportFlow from '@/features/report/ReportFlow';
import { useDeleteReading } from '@/features/account/useDeleteReading';
import { useUserAuth } from '@/lib/auth';
import { typeLabel } from '@/lib/labels';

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

  if (error) return <Notice title="We could not show this" message={error} />;
  if (!view) return <div className="container container--narrow page-top--roomy"><p className="form-note">Loading…</p></div>;

  return (
    <div className="container container--narrow page-body">
      <h1 className="heading-tarot page-title page-title--form mb-8">{typeLabel(view.type)}</h1>
      {view.question && <p className="form-note mb-20">Question: {view.question}</p>}

      <ReadingResult result={view.resultBasic} />
      {view.resultBasic && 'cards' in view.resultBasic && (
        <DrawProofPanel deck={view.resultBasic.deck} cards={view.resultBasic.cards} proof={view.drawProof} />
      )}

      {view.resultBasic && 'cards' in view.resultBasic && <ShareImageButton type={view.type} cards={view.resultBasic.cards} />}

      <ReportFlow key={view.id} readingId={view.id} loaded={view} />

      {status === 'authenticated' && view.mine && <OutcomeNote readingId={view.id} initial={view.outcomeNote} />}

      {status === 'authenticated' && view.mine && view.type !== 'personal_reading' && (
        <SharePanel readingId={view.id} initialKey={view.shareKey} />
      )}

      {status === 'authenticated' && view.owned && (
        <div className="mt-32">
          {deletion.error && <p className="form-error">{deletion.error}</p>}
          <button className="btn btn-ghost btn-compact" onClick={() => deletion.remove(view.id)} disabled={deletion.deleting === view.id}>
            Delete this reading
          </button>
        </div>
      )}
    </div>
  );
}
