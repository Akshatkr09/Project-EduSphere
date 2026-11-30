'use client';
import Link from 'next/link';
import { useState } from 'react';
import { z } from 'zod';
import { API } from '../../lib';
import { Header } from '../../components/header';

const loginSchema = z.object({ email: z.string().trim().email('Enter a valid email address.'), password: z.string().min(1, 'Enter your password.').max(128, 'Password is too long.') });

const demoAccounts = [
  { label: 'Learner', email: 'learner@edusphere.local' },
  { label: 'Instructor', email: 'instructor@edusphere.local' },
  { label: 'Course author', email: 'author@edusphere.local' },
  { label: 'Assessor', email: 'assessor@edusphere.local' },
  { label: 'Administrator', email: 'admin@edusphere.local' },
];
export default function LoginPage() {
  const [email, setEmail] = useState(demoAccounts[0].email);
  const [password, setPassword] = useState('Learn@2026!');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError('');
    const validated = loginSchema.safeParse({ email, password });
    if (!validated.success) { setError(validated.error.issues[0]?.message || 'Check your sign-in details.'); return; }
    setBusy(true);
    try {
      const response = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message || 'Sign in failed.');
      localStorage.setItem('edusphere_access_token', result.data.accessToken);
      localStorage.setItem('edusphere_user', JSON.stringify(result.data.user));
      window.location.href = result.data.user.role === 'LEARNER' ? '/dashboard' : '/workspace';
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to sign in.'); }
    finally { setBusy(false); }
  }
  return <div className="shell"><Header/><main className="form-card panel"><div className="eyebrow">Welcome back</div><h1>Sign in to EduSphere</h1><p className="muted">Continue learning or open your workspace.</p>{error && <div className="alert" role="alert">{error}</div>}<form onSubmit={submit}><div className="field"><label htmlFor="email">Demo account</label><select id="email" value={email} onChange={(event) => setEmail(event.target.value)}>{demoAccounts.map((account) => <option key={account.email} value={account.email}>{account.label} — {account.email}</option>)}</select></div><div className="field"><label htmlFor="password">Password</label><input id="password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password"/></div><button className="btn primary" type="submit" disabled={busy} style={{width:'100%',marginTop:8}}>{busy ? 'Signing in…' : 'Sign in securely →'}</button></form><div className="notice" style={{marginTop:18}}>Demo password: <b>Learn@2026!</b><br/>These seeded accounts are for local demonstration only. Change or remove them before any public deployment.</div><p className="muted" style={{marginTop:18,fontSize:12}}>New here? <Link href="/" style={{color:'var(--brand)',fontWeight:700}}>Explore the course library</Link></p></main></div>;
}
