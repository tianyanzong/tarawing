'use client';

import { useState } from 'react';
import { preloadDeckArt } from '@/features/draw/art/load';
import { api, ApiError } from '@/lib/api';
import type { ReadingType } from '@/lib/types';
import type { ResultBySurface, StoredReading, Surface } from '@/state/reducer';
import { useSession } from '@/state/sessionStore';
import { drawEnded, drawNumber } from './drawNumber';

type ReadingBody = Record<string, unknown> & { type: ReadingType; question?: string };

// A year chart is the slowest: the server gives it 30 seconds.
const DRAW_TIMEOUT_MS = 45_000;
let requests = 0;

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

  async function request(buildBody: () => ReadingBody | Promise<ReadingBody>, fallback: string) {
    requests += 1;
    const requestId = `${Date.now()}-${requests}`;
    // If the state is discarded before the answer arrives, the answer is refused.
    const { epoch } = state;
    setError(null);
    dispatch({ type: 'requested', surface, requestId });
    try {
      const body = await buildBody();
      preloadDeckArt(body.type);
      const response = await api.post<{ id: string; resultBasic: ResultBySurface[S] }>(
        '/api/readings', { ...body, requestId: drawNumber(surface, epoch, body) }, false, { timeoutMs: DRAW_TIMEOUT_MS },
      );
      drawEnded(surface, 201);
      dispatch({
        type: 'received',
        surface,
        requestId,
        epoch,
        reading: { id: response.id, type: body.type, resultBasic: response.resultBasic },
        question: body.question ?? '',
        createdAt: new Date().toISOString(),
      });
    } catch (e) {
      if (e instanceof ApiError) drawEnded(surface, e.status);
      dispatch({ type: 'failed', surface, requestId });
      setError(messageFor(e, fallback));
    }
  }

  return {
    loading: !!state.pending[surface],
    error,
    // Out of sight while a new one is on its way, and back if that fails.
    reading: (state.pending[surface] ? undefined : state.results[surface]) as StoredReading<S> | undefined,
    request,
    setError,
    clear() {
      setError(null);
      dispatch({ type: 'cleared', surface });
    },
  };
}
