'use client';

import { useSyncExternalStore } from 'react';

/** Today as the visitor's calendar shows it. */
function localToday() {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// The calendar does not change while the page is open.
const neverChanges = () => () => {};

/** Empty on the server, so that server and client markup match. */
export const useToday = () => useSyncExternalStore(neverChanges, localToday, () => '');
