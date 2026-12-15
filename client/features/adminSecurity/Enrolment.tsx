'use client';
import { useId, useState } from 'react';

export interface EnrolmentSecret {
  secret: string;
  otpauthUrl: string;
}

/** How to add this account to an authenticator app. */
export function AuthenticatorSecret({ secret, otpauthUrl }: EnrolmentSecret) {
  return (
    <div style={{ marginBottom: 18 }}>
      <p className="form-note">
        In an authenticator app, add an account and enter this setup key, with the type set to time based.
      </p>
      <code className="secret-key">{secret.match(/.{1,4}/g)?.join(' ')}</code>
      <p className="form-note"><a href={otpauthUrl} className="text-link">On a phone, open the authenticator app</a></p>
    </div>
  );
}

export function RecoveryCodes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <div>
      <h2 style={{ fontSize: 18, marginBottom: 8 }}>Recovery codes</h2>
      <p className="form-note">
        Keep these somewhere safe. Each one signs you in once without your phone, and they are not shown again.
      </p>
      <ul className="recovery-codes">{codes.map((code) => <li key={code}><code>{code}</code></li>)}</ul>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        <button type="button" className="btn btn-ghost" onClick={() => {
          navigator.clipboard?.writeText(codes.join('\n')).then(() => setCopied(true)).catch(() => setCopied(false));
        }}>{copied ? 'Copied' : 'Copy codes'}</button>
        <button type="button" className="btn btn-primary" onClick={onDone}>I have saved them</button>
      </div>
    </div>
  );
}

export function CodeField({ value, onChange, label = 'Authentication code', autoFocus = false }: {
  value: string; onChange: (value: string) => void; label?: string; autoFocus?: boolean;
}) {
  // Two of these can be on one page, and each label must reach its own box.
  const id = useId();
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} autoComplete="one-time-code" autoCapitalize="none" spellCheck={false}
        required minLength={6} maxLength={20} autoFocus={autoFocus}
        value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
