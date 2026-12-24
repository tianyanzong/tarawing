import { api } from './api';

/** The part of the site settings that everybody may see. */
export interface PublicSettings {
  consultationsEnabled?: boolean;
  donationEnabled?: boolean;
  donationMessage?: string;
}

const KEEP_MS = 60_000;
let kept: { at: number; settings: Promise<PublicSettings | null> } | null = null;

/** Asked for once a minute at most, however many parts of a page need it. A failure is not kept. */
export function loadSiteSettings() {
  if (kept && Date.now() - kept.at < KEEP_MS) return kept.settings;
  const asked = { at: Date.now(), settings: api.get<PublicSettings | null>('/api/settings') };
  kept = asked;
  asked.settings.catch(() => { if (kept === asked) kept = null; });
  return asked.settings;
}
