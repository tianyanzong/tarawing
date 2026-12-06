'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import type { Notification } from '@/lib/types';

export function useNotices() {
  const [notices, setNotices] = useState<Notification[]>([]);

  useEffect(() => {
    api.get<Notification[]>('/api/notifications')
      .then((all) => setNotices((all ?? []).filter((notice) => !notice.isRead).slice(0, 5)))
      // The dashboard works without them.
      .catch(() => setNotices([]));
  }, []);

  function dismiss(id: string) {
    setNotices((current) => current.filter((notice) => notice.id !== id));
    api.post(`/api/notifications/${id}/read`).catch(() => undefined);
  }

  return { notices, dismiss };
}
