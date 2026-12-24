'use client';

import { useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { AdminReadingDetail } from '@/lib/types';
import { WRITING, writeAiDraft } from './aiDraft';
import { toMarkedText, toSections, type EditedSection } from './reportSections';

// Keys keep each pair of fields with its section when one is removed.
const keyed = (list: EditedSection[], from = 0) => list.map((section, i) => ({ ...section, key: from + i }));

/** Mount with the reading's id as key, so one reading's text never reaches another. */
export function useDeepInsights(reading: AdminReadingDetail) {
  const [sections, setSections] = useState(() => keyed(reading.deepInsightsDraft
    ? toSections(reading.deepInsightsDraftDoc, reading.deepInsightsDraft)
    : toSections(reading.deepInsightsReportDoc, reading.deepInsightsReport || '')));
  const [published, setPublished] = useState(!!reading.deepInsightsReport);
  const text = toMarkedText(sections);
  const edit = (key: number, patch: Partial<EditedSection>) => setSections(
    (list) => list.map((section) => (section.key === key ? { ...section, ...patch } : section)),
  );
  const nextKey = (list: { key: number }[]) => Math.max(-1, ...list.map((section) => section.key)) + 1;
  const add = () => setSections((list) => [...list, ...keyed([{ title: '', body: '' }], nextKey(list))]);
  const remove = (key: number) => setSections((list) => list.filter((section) => section.key !== key));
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
      setMessage(WRITING);
      const res = await writeAiDraft(reading.id, 'deep-insights').catch((e) => { setMessage(null); throw e; });
      // Fresh keys, so no field keeps what was typed into the old draft.
      setSections((list) => keyed(toSections(res.deepInsightsDraftDoc, res.deepInsightsDraft || ''), nextKey(list)));
      return 'Draft written. Read it before publishing.';
    });
  }

  const saveDraft = () => run('Could not save the draft.', async () => {
    await api.post(`${base}/save-draft`, { text }, true);
    return 'Draft saved. The customer cannot see it.';
  });

  function publish() {
    if (!confirm(published ? 'Replace the report the customer can already read?' : 'Publish this report to the customer?')) return;
    run('Could not publish the report.', async () => {
      await api.post(`${base}/save-manual`, { text }, true);
      setPublished(true);
      return 'Published.';
    });
  }

  return { sections, length: text.length, edit, add, remove, published, busy, message, error, generate, saveDraft, publish };
}
