'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import type { Notification } from '@/lib/types';

// Going quickly from page to page does not ask at every step.
const ASK_AGAIN_MS = 10_000;

/** How many notices are unread, looked at on every page and when the tab comes back; the list only when asked for. */
export function useNotices() {
  const pathname = usePathname();
  const [unread, setUnread] = useState(0);
  const [notices, setNotices] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const askedAt = useRef(0);

  const count = useCallback(() => {
    if (Date.now() - askedAt.current < ASK_AGAIN_MS) return;
    askedAt.current = Date.now();
    api.get<{ count: number }>('/api/notifications/unread-count')
      .then((answer) => setUnread(answer?.count ?? 0))
      // The site works without it; the next page asks again.
      .catch(() => { askedAt.current = 0; });
  }, []);

  useEffect(() => { count(); }, [pathname, count]);
  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === 'visible') count(); };
    document.addEventListener('visibilitychange', onReturn);
    return () => document.removeEventListener('visibilitychange', onReturn);
  }, [count]);

  function load() {
    setError(null);
    api.get<Notification[]>('/api/notifications')
      .then((all) => setNotices(all ?? []))
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load your notifications.'));
  }

  const showRead = (isNow: (notice: Notification) => boolean) => setNotices(
    (all) => all && all.map((notice) => (isNow(notice) ? { ...notice, isRead: true } : notice)),
  );

  async function markRead(notice: Notification) {
    if (notice.isRead) return;
    showRead(({ id }) => id === notice.id);
    setUnread((before) => Math.max(0, before - 1));
    await api.post(`/api/notifications/${notice.id}/read`).catch(() => undefined);
  }

  async function markAllRead() {
    if (!notices?.length) return;
    try {
      // Up to the newest one shown: what arrived since is still new.
      await api.post('/api/notifications/read-all', { until: notices[0].createdAt });
      showRead(() => true);
      setUnread(0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not mark them as read.');
    }
  }

  return { unread, notices, error, load, markRead, markAllRead };
}
