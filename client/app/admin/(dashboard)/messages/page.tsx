'use client';
import MessageForm from '@/features/admin/messages/MessageForm';
import MessageTable from '@/features/admin/messages/MessageTable';
import { useAdminMessages } from '@/features/admin/messages/useAdminMessages';
import { useAdminAuth } from '@/lib/auth';

export default function AdminMessagesPage() {
  const { view, error, busy, add, withdraw } = useAdminMessages();
  const isSuper = !!useAdminAuth().session?.isSuper;
  return (
    <div>
      <h1 className="page-title mb-8">Messages</h1>
      <p className="form-note mb-20">Shown under the bell at the top of the site; no email is sent.
        To write to one customer, use Message beside their name under Users.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      {!view && !error && <p className="form-note">Loading…</p>}
      {view && (
        <>
          <div className="panel mb-20">
            <h2 className="panel-title">Write to all customers</h2>
            {isSuper ? (
              <>
                <p className="form-note mb-16">Reaches the {view.customers} accounts that can sign in now. Accounts opened later do not get it.</p>
                <MessageForm
                  path="/api/admin/messages" pages={view.pages} button="Send to all customers" onSent={add}
                  question={`Send this message to all ${view.customers} customers?`}
                />
              </>
            ) : <p className="form-note">Only a super admin can write to all customers.</p>}
          </div>
          <div className="panel mb-20">
            <h2 className="panel-title">Sent</h2>
            <p className="form-note mb-16">The latest 50, to one customer or to all. Kept for 180 days.</p>
            <MessageTable messages={view.messages} busy={busy} isSuper={isSuper} onWithdraw={withdraw} />
          </div>
        </>
      )}
    </div>
  );
}
