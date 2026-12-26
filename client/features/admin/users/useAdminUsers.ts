'use client';
import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import type { AdminUser, CursorPage } from '@/lib/types';

const message = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

/** The list of accounts, page by page, and what an admin can change in a row. */
export function useAdminUsers() {
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [error, setError] = useState<string | null>(null);

  function fetchUsers(cursor?: string) {
    const params = new URLSearchParams({ q });
    if (cursor) params.set('cursor', cursor);
    return api.get<CursorPage<AdminUser>>(`/api/admin/users?${params}`, true)
      .then((page) => {
        setUsers((current) => cursor ? [...(current || []), ...page.items] : page.items);
        setNextCursor(page.nextCursor);
      })
      .catch((e) => setError(message(e, 'Could not load users.')))
      .finally(() => setLoading(false));
  }

  function load(cursor?: string) {
    setLoading(true);
    setError(null);
    return fetchUsers(cursor);
  }

  useEffect(() => { fetchUsers(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function setRole(id: string, role: string) {
    try {
      await api.post(`/api/admin/users/${id}/role`, { role }, true);
    } catch (e) {
      setError(message(e, 'Could not change the role.'));
      return;
    }
    load();
  }

  async function remove(id: string) {
    if (!confirm('Delete this user and all their readings/orders?')) return;
    try {
      await api.del(`/api/admin/users/${id}`, true);
    } catch (e) {
      alert(message(e, 'Could not delete the user.'));
      return;
    }
    load();
  }

  return { users, nextCursor, loading, q, setQ, error, load, setRole, remove };
}
