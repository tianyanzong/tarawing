'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { AdminReadingDetail } from '@/lib/types';

/** Mount with the reading's id as key, so one reading's text never reaches another. */
export function useDeepInsights(reading: AdminReadingDetail) {
  const [text, setText] = useState(reading.deepInsightsDraft || reading.deepInsightsReport || '');
  const [published, setPublished] = useState(reading.deepInsightsReport);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `/api/admin/readings/${reading.id}/deep-insights`;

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
    if (text.trim() && !confirm('Replace the text in the editor with a new AI draft?')) return;
    run('AI generation failed.', async () => {
      const res = await api.post<{ deepInsightsDraft: string }>(`${base}/generate-ai`, {}, true);
      setText(res.deepInsightsDraft);
      return 'Draft written. Read it before publishing.';
    });
  }

  const saveDraft = () => run('Could not save the draft.', async () => {
    await api.post(`${base}/save-draft`, { text }, true);
    return 'Draft saved. The customer cannot see it.';
  });

  function publish() {
    if (!confirm(published !== null ? 'Replace the report the customer can already read?' : 'Publish this report to the customer?')) return;
    run('Could not publish the report.', async () => {
      await api.post(`${base}/save-manual`, { text }, true);
      setPublished(text);
      return 'Published.';
    });
  }

  return { text, setText, published, busy, message, error, generate, saveDraft, publish };
}
