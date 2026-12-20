'use client';

import { useEffect, useState } from 'react';
import { api, ApiError } from '@/lib/api';
import { useAdminAuth } from '@/lib/auth';

/** Whether customers can ask questions. Only a super admin can change it. */
export default function ConsultationSwitch() {
  const { session: admin } = useAdminAuth();
  const [open, setOpen] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.get<{ consultationsEnabled: boolean }>('/api/admin/features', true)
      .then((features) => setOpen(features.consultationsEnabled))
      .catch(() => setError('Could not check whether consultations are open.'));
  }, []);

  async function change(consultationsEnabled: boolean) {
    setSaving(true); setError(null);
    try {
      await api.put('/api/admin/features', { consultationsEnabled }, true);
      setOpen(consultationsEnabled);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the change.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel" style={{ marginBottom: 20 }}>
      <p>Consultations are <strong>{open === null ? '…' : open ? 'open' : 'closed'}</strong> to customers.</p>
      <p className="form-note">
        While open, a customer who asks a question first orders and pays for it (the price is set under Membership).
        It appears below once an admin has verified the payment under Orders.
      </p>
      {admin?.isSuper && open !== null && (
        <button className="btn btn-ghost btn-compact" onClick={() => change(!open)} disabled={saving}>
          {open ? 'Close consultations' : 'Open consultations'}
        </button>
      )}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}
