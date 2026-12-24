'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useAdminAuth } from '@/lib/auth';
import { AuthenticatorSecret, CodeField, RecoveryCodes, type EnrolmentSecret } from '@/features/adminSecurity/Enrolment';

/** `expiresAt` comes with the sign-in cookie; otherwise the server asks for the second step. */
type LoginAnswer =
  | { expiresAt: number; recoveryCodes?: string[] }
  | { step: 'code' }
  | ({ step: 'setup' } & EnrolmentSecret);

export default function AdminLoginPage() {
  const router = useRouter();
  const { signIn } = useAdminAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [answer, setAnswer] = useState<LoginAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function enter(expiresAt: number) {
    await signIn(expiresAt);
    router.push('/admin');
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      const next = await api.post<LoginAnswer>('/api/admin/login', { username, password, ...(answer ? { code } : {}) }, false, { startsSession: true });
      // New recovery codes are shown before the sign-in is noted, which would leave this page.
      if ('expiresAt' in next && !next.recoveryCodes) await enter(next.expiresAt);
      else setAnswer(next);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Sign-in failed.');
    } finally {
      setLoading(false);
    }
  }

  const enrolled = answer && 'expiresAt' in answer ? answer : null;

  return (
    <div className="container container--narrow" style={{ paddingTop: 90, paddingBottom: 80 }}>
      <div className="auth-form">
        <h1 style={{ fontSize: 26, marginBottom: 6 }}>Admin sign in</h1>
        <p className="form-note" style={{ marginBottom: 26 }}>Tarawing internal console.</p>
        {enrolled?.recoveryCodes ? (
          <RecoveryCodes codes={enrolled.recoveryCodes} onDone={() => void enter(enrolled.expiresAt)} />
        ) : (
          <form onSubmit={submit}>
            {!answer && (
              <>
                <div className="form-field">
                  <label htmlFor="admin-username">Username</label>
                  <input id="admin-username" autoComplete="username" autoCapitalize="none" required
                    value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
                </div>
                <div className="form-field">
                  <label htmlFor="admin-password">Password</label>
                  <input id="admin-password" type="password" autoComplete="current-password" required
                    value={password} onChange={(e) => setPassword(e.target.value)} />
                </div>
              </>
            )}
            {answer && 'step' in answer && (
              <>
                {answer.step === 'setup' && (
                  <>
                    <p style={{ marginBottom: 12 }}>This console now needs a code from your phone at every sign-in.</p>
                    <AuthenticatorSecret secret={answer.secret} otpauthUrl={answer.otpauthUrl} />
                  </>
                )}
                <CodeField value={code} onChange={setCode} autoFocus
                  label={answer.step === 'setup' ? 'The six digits the app shows' : 'Code from your app, or a recovery code'} />
              </>
            )}
            {error && <p className="form-error">{error}</p>}
            <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
            {answer && (
              <button type="button" className="btn btn-ghost" style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                onClick={() => { setAnswer(null); setCode(''); setError(null); }}>Start over</button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
