import type { SiteSettings } from '@/lib/types';

/** Each panel edits its part of the settings; the page saves what changed. */
export interface SettingsPanelProps {
  settings: SiteSettings;
  onChange: (settings: SiteSettings) => void;
}

export function newId(prefix: string) {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return `${prefix}_${suffix}`;
}

/** Swaps an item with its neighbour and numbers the list again. */
export function moveItem<T extends { order: number }>(items: T[], index: number, delta: number) {
  const next = [...items];
  const target = index + delta;
  if (target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next.map((item, order) => ({ ...item, order }));
}
