'use client';
import { useState } from 'react';
import ContactUserDialog from '@/features/admin/users/ContactUserDialog';
import CouponsDialog from '@/features/admin/users/CouponsDialog';
import GiftMembershipDialog from '@/features/admin/users/GiftMembershipDialog';
import MessageUserDialog from '@/features/admin/users/MessageUserDialog';
import { useAdminUsers } from '@/features/admin/users/useAdminUsers';
import { LEVEL_NAME } from '@/lib/labels';
import type { AdminUser } from '@/lib/types';

export default function AdminUsersPage() {
  const { users, nextCursor, loading, q, setQ, error, load, setRole, remove } = useAdminUsers();
  const [contactTarget, setContactTarget] = useState<AdminUser | null>(null);
  const [messageTarget, setMessageTarget] = useState<AdminUser | null>(null);
  const [couponTarget, setCouponTarget] = useState<AdminUser | null>(null);
  const [giftTarget, setGiftTarget] = useState<AdminUser | null>(null);

  return (
    <div>
      <h1 className="page-title">Users</h1>
      <div className="row mb-20">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') load(); }}
          placeholder="Search name or email"
          aria-label="Search name or email"
          className="user-search"
        />
        <button className="btn btn-ghost" onClick={() => load()} disabled={loading}>Search</button>
      </div>
      {error && <p className="form-error">{error}</p>}
      <table className="data-table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Membership</th><th>Last active</th><th></th></tr></thead>
        <tbody>
          {users?.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td>
              <td>{u.email}</td>
              <td>
                <select aria-label={`Role for ${u.email}`} value={u.role} onChange={(e) => setRole(u.id, e.target.value)} className="role-select">
                  <option value="normal">normal</option>
                  <option value="banned_temp">banned_temp</option>
                  <option value="banned_perm">banned_perm</option>
                </select>
              </td>
              <td>
                {LEVEL_NAME[u.membershipLevel]}
                {u.membershipEndsAt && <span className="form-note"> until {new Date(u.membershipEndsAt).toLocaleDateString()}</span>}
              </td>
              <td>{u.lastActive ? new Date(u.lastActive).toLocaleString() : '—'}</td>
              <td>
                <div className="table-actions">
                  <button className="btn btn-ghost" onClick={() => remove(u.id)}>Delete</button>
                  <button className="btn btn-ghost" onClick={() => setContactTarget(u)}>Contact</button>
                  <button className="btn btn-ghost" onClick={() => setMessageTarget(u)}>Message</button>
                  <button className="btn btn-ghost" onClick={() => setGiftTarget(u)}>Give membership</button>
                  <button className="btn btn-ghost" onClick={() => setCouponTarget(u)}>Coupons</button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {nextCursor && (
        <button className="btn btn-ghost mt-16" onClick={() => load(nextCursor)} disabled={loading}>
          {loading ? 'Loading…' : 'Load more users'}
        </button>
      )}

      {giftTarget && (
        <GiftMembershipDialog
          user={giftTarget}
          onClose={() => setGiftTarget(null)}
          onGiven={() => { setGiftTarget(null); load(); }}
        />
      )}
      {couponTarget && <CouponsDialog user={couponTarget} onClose={() => setCouponTarget(null)} />}
      {messageTarget && <MessageUserDialog user={messageTarget} onClose={() => setMessageTarget(null)} />}
      {contactTarget && <ContactUserDialog user={contactTarget} onClose={() => setContactTarget(null)} />}
    </div>
  );
}
