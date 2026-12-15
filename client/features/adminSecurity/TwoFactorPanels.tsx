'use client';
import { useState } from 'react';
import { useAdminAuth } from '@/lib/auth';
import { AuthenticatorSecret, CodeField, RecoveryCodes } from './Enrolment';
import { useTwoFactor } from './useTwoFactor';

type TwoFactor = ReturnType<typeof useTwoFactor>;

function Authenticator({ twoFactor }: { twoFactor: TwoFactor }) {
  const [password, setPassword] = useState('');
  const [current, setCurrent] = useState('');
  const [code, setCode] = useState('');
  const { status, secret, recoveryCodes, busy } = twoFactor;
  if (recoveryCodes) return <RecoveryCodes codes={recoveryCodes} onDone={twoFactor.dismissRecoveryCodes} />;
  if (secret) {
    return (
      <form onSubmit={async (e) => { e.preventDefault(); await twoFactor.confirm(code); setCode(''); }}>
        <AuthenticatorSecret {...secret} />
        <CodeField value={code} onChange={setCode} label="The six digits the app shows" autoFocus />
        <button className="btn btn-primary" type="submit" disabled={busy}>Confirm</button>
      </form>
    );
  }
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      await twoFactor.start(password, status?.enrolled ? current : undefined);
      setPassword(''); setCurrent('');
    }}>
      <p className="form-note" style={{ marginBottom: 14 }}>
        {status?.enrolled
          ? `Your authenticator is set up. ${status.recoveryCodesLeft} recovery codes left. You can move it to another phone.`
          : 'No authenticator set up yet.'}
      </p>
      <div className="form-field">
        <label htmlFor="two-factor-password">Current password</label>
        <input id="two-factor-password" type="password" autoComplete="current-password" required
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {status?.enrolled && <CodeField value={current} onChange={setCurrent} label="Current code, or a recovery code" />}
      <button className="btn btn-ghost" type="submit" disabled={busy}>
        {status?.enrolled ? 'Set up again' : 'Set up authenticator'}
      </button>
    </form>
  );
}

/** The super admin's switch. It stays off until turned on here. */
function Requirement({ twoFactor }: { twoFactor: TwoFactor }) {
  const [code, setCode] = useState('');
  const { status, busy } = twoFactor;
  if (!status) return null;
  return (
    <form className="panel" style={{ marginTop: 20 }}
      onSubmit={async (e) => { e.preventDefault(); await twoFactor.setRequired(!status.required, code); setCode(''); }}>
      <h2 style={{ fontSize: 18, marginBottom: 8 }}>Require it for every admin</h2>
      <p className="form-note" style={{ marginBottom: 14 }}>
        <span className={status.required ? 'tag tag--sky' : 'tag'}>{status.required ? 'On' : 'Off'}</span>{' '}
        {status.required
          ? 'Every admin needs a code to sign in.'
          : 'Admins sign in with a password. Turning this on signs out everyone who has not entered a code; they set up an authenticator at their next sign-in.'}
      </p>
      {status.enrolled ? (
        <>
          <CodeField value={code} onChange={setCode} label="Your code, or a recovery code" />
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {status.required ? 'Turn off' : 'Turn on'}
          </button>
        </>
      ) : <p className="form-note">Set up your own authenticator first.</p>}
    </form>
  );
}

export default function TwoFactorPanels() {
  const { session } = useAdminAuth();
  const twoFactor = useTwoFactor();
  return (
    <>
      <div className="panel" style={{ marginTop: 20 }}>
        <h2 style={{ fontSize: 18, marginBottom: 8 }}>Two-step sign-in</h2>
        {twoFactor.status ? <Authenticator twoFactor={twoFactor} /> : <p className="form-note">Loading…</p>}
        {twoFactor.error && <p className="form-error" style={{ marginTop: 12 }}>{twoFactor.error}</p>}
      </div>
      {session?.isSuper && <Requirement twoFactor={twoFactor} />}
    </>
  );
}
