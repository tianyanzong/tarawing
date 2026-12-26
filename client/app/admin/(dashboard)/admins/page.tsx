'use client';
import { useEffect, useState, type ComponentProps } from 'react';
import PasswordDialog from '@/features/admin/PasswordDialog';
import { api, ApiError } from '@/lib/api';
import { useAdminAuth } from '@/lib/auth';
import type { AdminAccount } from '@/lib/types';

const PERMS = ['users', 'orders', 'readings', 'consults', 'settings', 'content'];

export default function AdminAccountsPage() {
  const { session: self } = useAdminAuth();
  const [rows, setRows] = useState<AdminAccount[] | null>(null);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'admin' | 'super'>('admin');
  const [perms, setPerms] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  // What waits for this admin's password.
  const [asking, setAsking] = useState<Omit<ComponentProps<typeof PasswordDialog>, 'onClose'> | null>(null);

  async function load() { setRows(await api.get<AdminAccount[]>('/api/admin/admins', true)); }
  useEffect(() => { load().catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load admins.')); }, []);

  async function change(request: Promise<unknown>) {
    await request;
    setError(null);
    await load().catch(() => setError('It was done, but the list could not be loaded again.'));
  }

  function create(e: React.FormEvent) {
    e.preventDefault();
    setAsking({
      title: 'Create admin',
      message: `${username} will be able to sign in to this admin area${role === 'super' ? ' and change everything in it' : ''}.`,
      action: 'Create',
      onConfirm: async (currentPassword) => {
        await change(api.post('/api/admin/admins', { username, password, role, permissions: perms, currentPassword }, true));
        setUsername(''); setPassword(''); setPerms([]);
      },
    });
  }

  function remove(admin: AdminAccount) {
    setAsking({
      title: 'Delete admin',
      message: `${admin.username} will no longer be able to sign in.`,
      action: 'Delete',
      onConfirm: (currentPassword) => change(api.del(`/api/admin/admins/${admin.id}`, true, { currentPassword })),
    });
  }

  function reset(admin: AdminAccount) {
    setAsking({
      title: 'Reset two-step sign-in',
      message: `${admin.username} is signed out and sets it up again.`,
      action: 'Reset',
      onConfirm: (currentPassword) => change(api.post(`/api/admin/admins/${admin.id}/reset-2fa`, { currentPassword }, true)),
    });
  }

  if (!self?.isSuper) return <p className="form-error">Super admin only.</p>;

  return (
    <div className="split">
      <div>
        <h1 className="page-title">Admin accounts</h1>
        {error && <p className="form-error">{error}</p>}
        <table className="data-table data-table--cards">
          <thead><tr><th>Username</th><th>Role</th><th>Status</th><th>Two-step</th><th></th></tr></thead>
          <tbody>
            {rows?.map((a) => (
              <tr key={a.id}>
                <td data-label="Username">{a.username}</td><td data-label="Role">{a.role}</td><td data-label="Status">{a.status}</td>
                <td data-label="Two-step">{a.twoFactor ? 'Set up' : 'No'}</td>
                <td>
                  {a.id !== self.id && (
                    <div className="table-actions">
                      {a.twoFactor && <button className="btn btn-ghost" onClick={() => reset(a)}>Reset 2FA</button>}
                      <button className="btn btn-ghost" onClick={() => remove(a)}>Delete</button>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form onSubmit={create} className="panel">
        <h2 className="panel-title mb-16">New admin</h2>
        <div className="form-field"><label htmlFor="admin-username">Username</label><input id="admin-username" required value={username} onChange={(e) => setUsername(e.target.value)} /></div>
        <div className="form-field"><label htmlFor="admin-password">Password (min. 12 characters)</label><input id="admin-password" type="password" required minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        <div className="form-field">
          <label htmlFor="admin-role">Role</label>
          <select id="admin-role" value={role} onChange={(e) => setRole(e.target.value as 'admin' | 'super')}>
            <option value="admin">admin</option>
            <option value="super">super</option>
          </select>
        </div>
        {role === 'admin' && (
          <div className="form-field">
            <label>Permission domains</label>
            {PERMS.map((p) => (
              <label key={p} className="check-line">
                <input
                  type="checkbox"
                  checked={perms.includes(p)}
                  onChange={(e) => setPerms(e.target.checked ? [...perms, p] : perms.filter((x) => x !== p))}
                  className="check-box"
                />
                {p}
              </label>
            ))}
          </div>
        )}
        <button className="btn btn-primary" type="submit">Create admin</button>
      </form>
      {asking && <PasswordDialog {...asking} onClose={() => setAsking(null)} />}
    </div>
  );
}
