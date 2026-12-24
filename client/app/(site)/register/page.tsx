'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { api, ApiError } from '@/lib/api';
import { useUserAuth } from '@/lib/auth';
import type { User } from '@/lib/types';

export default function RegisterPage() {
  const router = useRouter();
  const { signIn } = useUserAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [createdMessage, setCreatedMessage] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError(null);
    try {
      const res = await api.post<{
        user: User;
        expiresAt?: number;
        verificationRequired?: boolean;
        verificationEmailSent?: boolean;
      }>('/api/auth/register', { name, email, password }, false, { startsSession: true });
      if (res.expiresAt) {
        await signIn(res.expiresAt, res.user);
        router.push('/dashboard');
      } else {
        setCreatedMessage(res.verificationEmailSent
          ? 'Account created. Check your email for the verification link before signing in.'
          : 'Account created. Email verification is required, but the verification email could not be sent. Contact support or try resending later.');
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create the account.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container container--narrow page-body--roomy">
      <div className="auth-form">
        <h1 className="page-title--form">Create your account</h1>
        <form onSubmit={submit}>
          <div className="form-field">
            <label htmlFor="register-name">Name</label>
            <input id="register-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="register-email">Email</label>
            <input id="register-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="form-field">
            <label htmlFor="register-password">Password (min. 8 characters)</label>
            <input id="register-password" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          {error && <p className="form-error">{error}</p>}
          {createdMessage && <p className="form-success">{createdMessage}</p>}
          <button className="btn btn-primary btn-block" type="submit" disabled={loading}>
            {loading ? 'Creating…' : 'Create account'}
          </button>
        </form>
        <p className="form-note" style={{ marginTop: 18 }}>
          Already have an account? <Link href="/login" className="accent">Sign in</Link>.
        </p>
      </div>
    </div>
  );
}
