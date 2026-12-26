'use client';

import { useState } from 'react';
import { ApiError, downloadFile } from '@/lib/api';
import type { ReadingSummary } from '@/lib/types';

export type ReportTier = 'detail' | 'deep_insights';

const keyOf = (id: string, tier: ReportTier) => `${id}-${tier}`;

/** Saves the PDF of one of a reading's reports. */
export function useReportDownload() {
  const [downloading, setDownloading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function start(reading: ReadingSummary, tier: ReportTier) {
    setDownloading(keyOf(reading.id, tier));
    setError(null);
    try {
      const query = tier === 'deep_insights' ? '?tier=deep_insights' : '';
      const filename = `${reading.type.replaceAll('_', '-')}-${tier === 'deep_insights' ? 'deep-insights' : 'detailed'}.pdf`;
      await downloadFile(`/api/readings/${reading.id}/export-pdf${query}`, filename);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not download the report.');
    } finally {
      setDownloading(null);
    }
  }

  return { error, start, isBusy: (id: string, tier: ReportTier) => downloading === keyOf(id, tier) };
}
