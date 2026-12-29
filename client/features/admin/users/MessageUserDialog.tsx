'use client';
import { useState } from 'react';
import MessageForm from '@/features/admin/messages/MessageForm';
import { useAdminMessages } from '@/features/admin/messages/useAdminMessages';
import type { AdminUser } from '@/lib/types';

/** Writes one message to one customer, shown under their bell. */
export default function MessageUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { view, error } = useAdminMessages();
  const [sent, setSent] = useState(false);

  return (
    <div className="payment-dialog-backdrop" onMouseDown={(event) => {
      if (event.currentTarget === event.target) onClose();
    }}>
      <section className="payment-dialog" role="dialog" aria-modal="true" aria-labelledby="message-user-title">
        <div className="payment-dialog__heading">
          <div>
            <p className="workspace-header__eyebrow">Message under the bell</p>
            <h2 id="message-user-title" className="level-title">{user.name}</h2>
            <p className="form-note">{user.email}</p>
          </div>
          <button className="btn btn-ghost btn-compact" type="button" onClick={onClose}>Close</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {!view && !error && <p className="form-note">Loading…</p>}
        {sent && <p className="form-success">{user.name} will find it under the bell.</p>}
        {view && !sent && (
          <>
            <p className="form-note mb-16">No email is sent. It can be withdrawn under Messages.</p>
            <MessageForm path={`/api/admin/users/${user.id}/message`} pages={view.pages} button="Send message" onSent={() => setSent(true)} />
          </>
        )}
      </section>
    </div>
  );
}
