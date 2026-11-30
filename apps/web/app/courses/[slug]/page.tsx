'use client';
import Link from 'next/link';
import { use, useEffect, useMemo, useState } from 'react';
import { api, type Course } from '../../../lib';
import { Header } from '../../../components/header';

type Lesson = { id: string; title: string; summary: string | null; type: string; durationMinutes: number; position: number; isPreview: boolean; content?: string };
type Topic = { id: string; title: string; description: string | null; lessons: Lesson[] };
type CourseDetail = Course & { instructor: { id: string; fullName: string }; topics: Topic[] };
export default function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [selected, setSelected] = useState<Lesson | null>(null);
  const [enrolled, setEnrolled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const lessons = useMemo(() => course?.topics.flatMap((topic) => topic.lessons) ?? [], [course]);
  useEffect(() => { api<{data:CourseDetail}>(`/courses/${slug}`).then((result) => { setCourse(result.data); const first = result.data.topics.flatMap((topic) => topic.lessons)[0]; if (first) setSelected(first); }).catch((reason: Error) => setMessage(reason.message)).finally(() => setLoading(false)); }, [slug]);
  useEffect(() => { if (!course || !localStorage.getItem('edusphere_access_token')) return; api<{data:Array<{course:{id:string}}>} >('/learning/enrollments/me').then((result) => { if (result.data.some((item) => item.course.id === course.id)) setEnrolled(true); }).catch(() => undefined); }, [course]);
  useEffect(() => { if (!selected?.id || !course) return; let alive = true; api<{data:Lesson}>(`/courses/${slug}/lessons/${selected.id}`).then((result) => { if (alive) setSelected((current) => current?.id === selected.id ? { ...current, ...result.data } : current); }).catch((reason: Error) => { if (alive && !selected.isPreview && enrolled) setMessage(reason.message); }).finally(() => {}); return () => { alive = false; }; }, [selected?.id, course, slug, enrolled]);
  async function enroll() {
    if (!localStorage.getItem('edusphere_access_token')) { window.location.href = '/login'; return; }
    setBusy(true); setMessage('');
    try { await api('/learning/enrollments', { method: 'POST', body: JSON.stringify({ courseId: course!.id }) }); setEnrolled(true); setMessage('You are enrolled. Your learning progress will now be saved.'); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Could not enroll.'); }
    finally { setBusy(false); }
  }
  async function completeLesson() {
    if (!selected) return;
    setBusy(true); setMessage('');
    try { await api('/learning/progress', { method: 'POST', body: JSON.stringify({ lessonId: selected.id, completed: true, lastPositionSeconds: 0 }) }); setMessage('Lesson marked as complete.'); }
    catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Could not save progress.'); }
    finally { setBusy(false); }
  }
  if (loading) return <div className="shell"><Header/><main className="container"><div className="panel empty">Loading course…</div></main></div>;
  if (!course) return <div className="shell"><Header/><main className="container"><div className="panel empty"><h2>Course unavailable</h2><p>{message || 'This course may have been unpublished.'}</p><Link href="/" className="btn primary">Back to courses</Link></div></main></div>;
  const active = selected && (selected.isPreview || enrolled);
  return <div className="shell"><Header/><main className="container"><section className="page-head"><Link href="/" className="muted">← Course library</Link><div className="eyebrow" style={{marginTop:20}}>{course.category} · {course.level}</div><h1>{course.title}</h1><p className="muted">{course.shortDescription}</p><div className="meta"><span>By {course.instructor.fullName}</span><span>{course.estimatedMinutes} minutes</span><span>{lessons.length} lessons</span></div>{!enrolled && <button className="btn primary" disabled={busy} onClick={enroll}>{busy ? 'Please wait…' : 'Enroll in this course →'}</button>}</section>{message && <div className="notice" style={{marginBottom:16}} role="status">{message}</div>}<div className="lesson-layout"><aside className="panel"><h3 style={{marginTop:0}}>Course content</h3>{course.topics.map((topic) => <div key={topic.id} style={{marginTop:18}}><b>{topic.title}</b>{topic.lessons.map((lesson) => <button key={lesson.id} className={`lesson-nav-item ${selected?.id === lesson.id ? 'active' : ''}`} style={{width:'100%',textAlign:'left',border:0,cursor:'pointer'}} onClick={() => setSelected(lesson)}>{lesson.title}<small style={{display:'block',opacity:.7,marginTop:4}}>{lesson.durationMinutes} min {lesson.isPreview ? '· Preview' : ''}</small></button>)}</div>)}</aside><section className="panel"><div className="eyebrow">{selected?.type ?? 'LESSON'}</div><h2 style={{fontSize:26,letterSpacing:'-.8px'}}>{selected?.title ?? 'Choose a lesson'}</h2><p className="muted">{selected?.summary}</p>{active ? <><div className="lesson-content" style={{marginTop:25}}>{selected?.content ?? 'Lesson content is available to enrolled learners.'}</div>{enrolled && <button className="btn primary" disabled={busy} onClick={completeLesson} style={{marginTop:24}}>{busy ? 'Saving…' : 'Mark lesson complete'}</button>}</> : <div className="notice" style={{marginTop:24}}>Enroll in this course to unlock this lesson and save your progress. Preview lessons remain available before enrollment.</div>}</section></div></main></div>;
}
