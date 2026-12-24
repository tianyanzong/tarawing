'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { refusalText } from '@/features/admin/useMembershipSettings';
import type { AdminUser, PaidLevel } from '@/lib/types';

interface Props {
  user: AdminUser;
  onClose: () => void;
  onGiven: () => void;
}

/** Gives one account a membership for a number of days, without an order. */
export default function GiftMembershipDialog({ user, onClose, onGiven }: Props) {
  const [level, setLevel] = useState<PaidLevel>('advanced');
  const [days, setDays] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function gift(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.post(`/api/admin/users/${user.id}/membership`, { level, days }, true);
      onGiven();
    } catch (e) {
      setError(refusalText(e, 'Could not give the membership.'));
      setBusy(false);
    }
  }

  return (
    <div className="payment-dialog-backdrop" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onClose();
    }}>
      <form className="payment-dialog" role="dialog" aria-modal="true" aria-labelledby="gift-title" onSubmit={gift}>
        <div className="payment-dialog__heading">
          <div>
            <p className="workspace-header__eyebrow">Give membership</p>
            <h2 id="gift-title" className="level-title">{user.name}</h2>
            <p className="form-note">{user.email}</p>
          </div>
          <button className="btn btn-ghost btn-compact" type="button" onClick={() => onClose()}>Close</button>
        </div>
        <div className="form-field">
          <label htmlFor="gift-level">Level</label>
          <select id="gift-level" value={level} onChange={(e) => setLevel(e.target.value as PaidLevel)}>
            <option value="advanced">Advanced</option>
            <option value="vip">VIP</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="gift-days">Days (1 to 3650)</label>
          <input id="gift-days" type="number" inputMode="numeric" value={days} onChange={(e) => setDays(Number(e.target.value))} />
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="payment-dialog__actions">
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? 'Giving…' : 'Give membership'}</button>
        </div>
      </form>
    </div>
  );
}
