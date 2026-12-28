'use client';

import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { preloadDeckArt } from '@/features/draw/art/load';
import { api, ApiError } from '@/lib/api';
import type { DrawProof, ReadingType } from '@/lib/types';
import type { Drafts, ResultBySurface, StoredReading, Surface } from '@/state/reducer';
import { useSession } from '@/state/sessionStore';
import { isSettled, openDraw } from './drawNumber';

type ReadingBody = Record<string, unknown> & { type: ReadingType; question?: string };

// A year chart is the slowest: the server gives it 30 seconds.
const DRAW_TIMEOUT_MS = 45_000;
let requests = 0;

/** A request no answer came to, to be sent again once there is a connection. */
interface Unsent { body: ReadingBody; fallback: string; offline: boolean; drafts: Drafts; epoch: number }

/** Too slow an answer is no lost connection: that one is for the visitor to try again. */
const isCutOff = (e: unknown): e is ApiError => e instanceof ApiError && e.status === 0
  && (e.details as { code?: string } | undefined)?.code !== 'TIMEOUT';
const OFFLINE_MESSAGE = 'You are offline. This will be sent by itself once you are connected again.';

function messageFor(e: unknown, fallback: string) {
  if (!(e instanceof ApiError)) return fallback;
  // Validation errors say which field is wrong; prefer that to the summary.
  const detail = Array.isArray(e.details) ? (e.details[0] as { message?: string } | undefined)?.message : undefined;
  return detail ?? e.message;
}

/** Creates a reading for one surface; the result is kept in the tab's store. */
export function useReadingRequest<S extends Surface>(surface: S) {
  const { state, dispatch } = useSession();
  const [error, setError] = useState<string | null>(null);
  const [unsent, setUnsent] = useState<Unsent | null>(null);
  // The form as it was asked with. Taken after the click is done: a page may save the chosen deck in it.
  const asked = useRef<Drafts | null>(null);
  const pendingId = state.pending[surface];
  const noteForm = useEffectEvent(() => { asked.current = state.drafts; });
  useEffect(() => { if (pendingId) noteForm(); }, [pendingId]);
  // Whoever changed the form since, or signed out, no longer asks for that.
  const waiting = unsent && unsent.drafts === state.drafts && unsent.epoch === state.epoch ? unsent : null;

  async function request(buildBody: () => ReadingBody | Promise<ReadingBody>, fallback: string) {
    requests += 1;
    const requestId = `${Date.now()}-${requests}`;
    // If the state is discarded before the answer arrives, the answer is refused.
    const { epoch } = state;
    setError(null);
    setUnsent(null);
    dispatch({ type: 'requested', surface, requestId });
    let draw = state.draws[surface];
    const settle = () => { if (draw) dispatch({ type: 'drawSettled', surface, epoch, number: draw.number }); };
    let body: ReadingBody | undefined;
    try {
      body = await buildBody();
      draw = openDraw(draw, body);
      dispatch({ type: 'drawOpened', surface, epoch, draw });
      preloadDeckArt(body.type);
      const response = await api.post<{ id: string; resultBasic: ResultBySurface[S]; drawProof?: DrawProof | null }>(
        '/api/readings', { ...body, requestId: draw.number }, false, { timeoutMs: DRAW_TIMEOUT_MS },
      );
      settle();
      dispatch({
        type: 'received',
        surface,
        requestId,
        epoch,
        reading: { id: response.id, type: body.type, resultBasic: response.resultBasic, drawProof: response.drawProof },
        question: body.question ?? '',
        createdAt: new Date().toISOString(),
      });
    } catch (e) {
      if (e instanceof ApiError && isSettled(e.status)) settle();
      dispatch({ type: 'failed', surface, requestId });
      setError(messageFor(e, fallback));
      if (body && asked.current && isCutOff(e)) {
        setUnsent({ body, fallback, offline: !navigator.onLine, drafts: asked.current, epoch });
      }
    }
  }

  // Under the same number: if the first request did arrive, its cards come back.
  const sendAgain = useEffectEvent((last: Unsent) => { void request(() => last.body, last.fallback); });
  useEffect(() => {
    if (!waiting) return;
    const again = () => sendAgain(waiting);
    window.addEventListener('online', again, { once: true });
    // The connection may have come back before anybody listened for it.
    const timer = waiting.offline && navigator.onLine ? setTimeout(again, 0) : undefined;
    return () => {
      clearTimeout(timer);
      window.removeEventListener('online', again);
    };
  }, [waiting]);

  return {
    loading: !!pendingId,
    error: error && waiting?.offline ? OFFLINE_MESSAGE : error,
    // Out of sight while a new one is on its way, and back if that fails.
    reading: (pendingId ? undefined : state.results[surface]) as StoredReading<S> | undefined,
    request,
    setError,
    clear() {
      setError(null);
      setUnsent(null);
      dispatch({ type: 'cleared', surface });
    },
  };
}
