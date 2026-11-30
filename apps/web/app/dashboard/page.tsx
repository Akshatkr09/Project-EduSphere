'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, type SessionUser, type Course } from '../../lib';
import { Header } from '../../components/header';

type Enrollment = { id: string; status: string; progressPercent: number; completedLessons: number; totalLessons: number; course: Course };
export default function DashboardPage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [enrollments, setEnrollments] = useState<Enrollment[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    Promise.all([api<{data:SessionUser}>('/auth/me'), api<{data:Enrollment[]}>('/learning/enrollments/me')])
      .then(([profile, learning]) => { setUser(profile.data); setEnrollments(learning.data); })
      .catch((reason: Error) => setError(reason.message))
      .finally(() => setLoading(false));
  }, []);
  return <div className="shell"><Header/><main className="container"><section className="page-head"><div className="eyebrow">Your learning space</div><h1>{user ? `Welcome back, ${user.fullName.split(' ')[0]}.` : 'My learning'}</h1><p className="muted">A clear view of what you are learning and what comes next.</p></section>{loading ? <div className="panel empty">Loading your learning space…</div> : error ? <div className="panel empty"><b>Your dashboard could not be loaded</b><p>{error}</p><Link className="btn primary" href="/login">Sign in again</Link></div> : <><div className="stat-grid"><div className="stat"><b>{enrollments.length}</b><small>Enrolled courses</small></div><div className="stat"><b>{enrollments.filter((item) => item.status === 'COMPLETED').length}</b><small>Completed courses</small></div><div className="stat"><b>{enrollments.reduce((sum, item) => sum + item.completedLessons, 0)}</b><small>Lessons completed</small></div></div><div className="section-head"><div><h2>Continue learning</h2><p>Your enrolled courses and current progress.</p></div><Link className="btn" href="/">Explore courses</Link></div>{enrollments.length ? <div className="course-grid">{enrollments.map((item, index) => <article className="course-card" key={item.id}><div className="course-art"><span className="tag">{item.course.category}</span><span className="art-number">0{index + 1}</span></div><div className="course-body"><div className="eyebrow">{item.course.level}</div><h3>{item.course.title}</h3><p>{item.course.shortDescription}</p><div style={{display:'flex',justifyContent:'space-between',marginTop:18,fontSize:12}}><span className="muted">{item.completedLessons} of {item.totalLessons} lessons</span><b>{item.progressPercent}%</b></div><div className="progress-track"><div className="progress-fill" style={{width:`${item.progressPercent}%`}}/></div><div className="course-foot" style={{marginTop:15}}><span className="muted">{item.status.toLowerCase()}</span><Link className="btn primary" href={`/courses/${item.course.slug}`}>Resume course →</Link></div></div></article>)}</div> : <div className="panel empty"><b>Your learning journey starts here.</b><p>You have not enrolled in a course yet. Explore the library and choose a course to get started.</p><Link className="btn primary" href="/">Browse courses</Link></div>}</>}</main><footer className="footer"><span>EduSphere · Learner workspace</span><span>Keep learning, one lesson at a time.</span></footer></div>;
}
