'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { API, type SessionUser, roleName } from '../lib';

export function Header() {
  const [user, setUser] = useState<SessionUser | null>(null);
  useEffect(() => {
    const token = localStorage.getItem('edusphere_access_token');
    if (!token) return;
    fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } }).then(async (response) => {
      if (!response.ok) throw new Error('Session expired');
      const result = await response.json(); setUser(result.data);
    }).catch(() => { localStorage.removeItem('edusphere_access_token'); localStorage.removeItem('edusphere_user'); });
  }, []);
  function signOut() { localStorage.removeItem('edusphere_access_token'); localStorage.removeItem('edusphere_user'); window.location.href = '/'; }
  return <header className="topbar"><Link href="/" className="brand">Edu<span>Sphere</span></Link><nav className="nav"><Link href="/">Explore courses</Link>{user?.role === 'LEARNER' && <Link href="/dashboard">My learning</Link>}{user && user.role !== 'LEARNER' && <Link href="/workspace">Workspace</Link>}</nav><div className="nav-actions">{user ? <><span className="muted">{user.fullName} · {roleName(user.role)}</span><Link className="btn" href="/dashboard">Dashboard</Link><button className="btn" onClick={signOut}>Sign out</button></> : <><Link className="btn" href="/login">Sign in</Link><Link className="btn primary" href="/login">Get started</Link></>}</div></header>;
}
