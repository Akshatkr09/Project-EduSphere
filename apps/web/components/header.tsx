'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { API, type SessionUser, roleName } from '../lib';

export function Header() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    let active = true;
    const token = localStorage.getItem('edusphere_access_token');
    if (!token) { setChecked(true); return; }
    fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' })
      .then(async (response) => {
        if (response.status === 401) {
          localStorage.removeItem('edusphere_access_token');
          localStorage.removeItem('edusphere_user');
          if (active) setUser(null);
          return;
        }
        if (!response.ok) return; // A transient API failure must not destroy a locally stored session.
        const result = await response.json();
        if (active) { setUser(result.data); localStorage.setItem('edusphere_user', JSON.stringify(result.data)); }
      })
      .catch(() => { /* Keep the session; the API may be temporarily unreachable. */ })
      .finally(() => { if (active) setChecked(true); });
    return () => { active = false; };
  }, []);
  function signOut() {
    localStorage.removeItem('edusphere_access_token');
    localStorage.removeItem('edusphere_user');
    setUser(null);
    window.location.href = '/';
  }
  return <header className="topbar"><Link href="/" className="brand">Edu<span>Sphere</span></Link><nav className="nav"><Link href="/">Explore courses</Link>{user?.role === 'LEARNER' && <Link href="/dashboard">My learning</Link>}{user && user.role !== 'LEARNER' && <Link href="/workspace">Workspace</Link>}</nav><div className="nav-actions">{user ? <><span className="muted header-user">{user.fullName} · {roleName(user.role)}</span><Link className="btn" href={user.role === 'LEARNER' ? '/dashboard' : '/workspace'}>Dashboard</Link><button className="btn" onClick={signOut}>Sign out</button></> : <><Link className="btn" href="/login">Sign in</Link><Link className="btn primary" href="/login">Get started</Link></>}</div></header>;
}
