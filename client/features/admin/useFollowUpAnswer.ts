'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { AdminReadingDetail } from '@/lib/types';
import { WRITING, writeAiDraft } from './aiDraft';

/** Mount with the reading's id as key, so one reading's answer never reaches another. */
export function useFollowUpAnswer(reading: AdminReadingDetail) {
  const [text, setText] = useState(reading.followupDraft || reading.followupAnswer || '');
  const [published, setPublished] = useState(!!reading.followupAnswer);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/admin/readings/${reading.id}/follow-up`;

  async function run(fallback: string, action: () => Promise<string>) {
    setBusy(true); setError(null); setMessage(null);
    try {
      setMessage(await action());
    } catch (e) {
      setError(e instanceof ApiError ? e.message : fallback);
    } finally {
      setBusy(false);
    }
  }

  function generate() {
    if (text.trim() && !confirm('Replace the answer in the editor with a new AI draft?')) return;
    run('AI generation failed.', async () => {
      setMessage(WRITING);
      const written = await writeAiDraft(reading.id, 'follow-up').catch((e) => { setMessage(null); throw e; });
      setText(written.followupDraft || '');
      return 'Draft written. Read it before publishing.';
    });
  }

  const saveDraft = () => run('Could not save the draft.', async () => {
    await api.post(`${base}/save-draft`, { text }, true);
    return 'Draft saved. The customer cannot see it.';
  });

  function publish() {
    if (!confirm(published ? 'Replace the answer the customer can already read?' : 'Publish this answer to the customer?')) return;
    run('Could not publish the answer.', async () => {
      await api.post(`${base}/save-manual`, { text }, true);
      setPublished(true);
      return 'Answer published.';
    });
  }

  return { text, setText, published, busy, message, error, generate, saveDraft, publish };
}
