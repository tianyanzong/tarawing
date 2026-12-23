'use client';
import { useStripeSettings } from '@/features/admin/useStripeSettings';

export default function AdminStripePage() {
  const { view, draft, error, notice, busy, change, save, check } = useStripeSettings();

  if (!view || !draft) {
    return (
      <div>
        <h1 style={{ fontSize: 28, marginBottom: 20 }}>Stripe</h1>
        {error ? <p className="form-error">{error}</p> : <p className="form-note">Loading…</p>}
      </div>
    );
  }

  return (
    <div>
      <h1 style={{ fontSize: 28, marginBottom: 8 }}>Stripe</h1>
      <p className="form-note" style={{ marginBottom: 20 }}>
        Card payments and automatic membership renewal. Until this is on, every payment is checked by hand as before.
        Keys are stored encrypted and never shown again; leave a key blank to keep the saved one.
      </p>

      <div className="panel" style={{ marginBottom: 20 }}>
        <p className="form-note" role="status" style={{ marginBottom: 12 }}>
          Status: <strong>{view.ready ? 'on and ready' : view.enabled ? 'on, but not complete' : 'off'}</strong>
        </p>
        <div className="form-field">
          <label>
            <input type="checkbox" checked={draft.enabled} onChange={(e) => change({ enabled: e.target.checked })} />
            {' '}Take card payments
          </label>
        </div>
        <div className="form-field">
          <label htmlFor="stripe-mode">Mode</label>
          <select id="stripe-mode" value={draft.mode} onChange={(e) => change({ mode: e.target.value as 'test' | 'live' })}>
            <option value="test">Test (no real money)</option>
            <option value="live">Live (real money)</option>
          </select>
        </div>
        <div className="form-field">
          <label htmlFor="stripe-key">Secret key {view.hasSecretKey ? `(saved, ends ${view.secretKeyLast4})` : '(not set)'}</label>
          <input id="stripe-key" type="password" autoComplete="off" placeholder={draft.mode === 'live' ? 'sk_live_…' : 'sk_test_…'}
            value={draft.secretKey} onChange={(e) => change({ secretKey: e.target.value })} />
        </div>
        <div className="form-field" style={{ marginBottom: 0 }}>
          <label htmlFor="stripe-webhook">Webhook signing secret {view.hasWebhookSecret ? '(saved)' : '(not set)'}</label>
          <input id="stripe-webhook" type="password" autoComplete="off" placeholder="whsec_…"
            value={draft.webhookSecret} onChange={(e) => change({ webhookSecret: e.target.value })} />
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>Set up in Stripe</h2>
        <ol className="form-note" style={{ paddingLeft: 20 }}>
          <li>In the Stripe dashboard, add a webhook endpoint pointing at <code>{view.webhookPath}</code> on this site, using API version 2024-06-20.</li>
          <li>Send it these events: checkout.session.completed, checkout.session.async_payment_succeeded, checkout.session.async_payment_failed, checkout.session.expired, invoice.paid, invoice.payment_failed, customer.subscription.deleted, charge.refunded, charge.dispute.created.</li>
          <li>Copy the endpoint&apos;s signing secret and the account&apos;s secret key into the fields above.</li>
          <li>Try it in Test mode first. Switching Stripe off hides card payment; subscriptions already running keep renewing until they are cancelled in Stripe.</li>
        </ol>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      {notice && <p className="form-success" role="status">{notice}</p>}
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
        <button className="btn btn-primary" onClick={save} disabled={busy !== null}>{busy === 'save' ? 'Saving…' : 'Save Stripe settings'}</button>
        <button className="btn btn-ghost" onClick={check} disabled={busy !== null || !view.hasSecretKey}>
          {busy === 'check' ? 'Checking…' : 'Check the saved key'}
        </button>
      </div>
    </div>
  );
}
