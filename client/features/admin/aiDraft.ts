import { api, ApiError } from '@/lib/api';
import type { AiDraftProgress } from '@/lib/types';

const ASK_EVERY_MS = 2000;
// A few lost answers in a row are the connection, not the draft.
const LOST_ANSWERS = 5;
const pause = (ms: number) => new Promise((resolve) => { setTimeout(resolve, ms); });

/** Starts an AI draft and waits until it is written. The server carries on if this page is closed. */
export async function writeAiDraft(readingId: string, part: 'deep-insights' | 'follow-up'): Promise<AiDraftProgress> {
  const base = `/api/admin/readings/${readingId}`;
  const { id } = await api.post<{ id: string }>(`${base}/${part}/generate-ai`, {}, true);
  let lost = 0;
  for (;;) {
    await pause(ASK_EVERY_MS);
    try {
      const progress = await api.get<AiDraftProgress>(`${base}/generation/${id}`, true);
      lost = 0;
      if (progress.status === 'done') return progress;
      if (progress.status === 'failed') throw new ApiError(progress.error || 'AI generation failed.', 502, { code: 'FAILED' });
    } catch (e) {
      const passing = e instanceof ApiError && (e.status === 0 || (e.status >= 500 && !e.details));
      lost += 1;
      if (!passing || lost >= LOST_ANSWERS) throw e;
    }
  }
}

export const WRITING = 'The AI is writing. You can leave this page: the draft is saved when it is ready.';
