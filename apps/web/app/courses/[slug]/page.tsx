'use client';
import Link from 'next/link';
import { use, useEffect, useMemo, useState } from 'react';
import { api, type Course } from '../../../lib';
import { Header } from '../../../components/header';

type Lesson = { id: string; title: string; summary: string | null; type: string; durationMinutes: number; position: number; isPreview: boolean; content?: string };
type Topic = { id: string; title: string; description: string | null; lessons: Lesson[] };
type CourseDetail = Course & { instructor: { id: string; fullName: string }; topics: Topic[] };
type LearnerAssessment = { id:string; title:string; instructions:string|null; type:'QUIZ'|'EXAM'; passingPercent:number; maxAttempts:number; timeLimitMinutes:number|null; availableFrom:string|null; dueAt:string|null; questions:{id:string;prompt:string;options:string[];points:number;position:number}[]; latestAttempt:null|{id:string;attemptNumber:number;status:string;score:number|string|null;maxScore:number|string|null;passed:boolean|null;submittedAt:string|null} };
type LearnerAssignment = {
  id: string; title: string; instructions: string; maxPoints: number; dueAt: string | null; allowLate: boolean;
  rubric: null | { title: string; criteria: { id: string; title: string; description: string | null; maxPoints: number }[] };
  latestSubmission: null | { id: string; status: string; submittedAt: string; totalPoints: number | string | null; feedback: string | null; gradedAt: string | null; scores: { points: number | string; feedback: string | null; criterion: { id: string; title: string; maxPoints: number } }[] };
};
export default function CoursePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const [course, setCourse] = useState<CourseDetail | null>(null);
  const [selected, setSelected] = useState<Lesson | null>(null);
  const [enrolled, setEnrolled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [assignments, setAssignments] = useState<LearnerAssignment[]>([]);
  const [assessments, setAssessments] = useState<LearnerAssessment[]>([]);
  const [activeAttempt, setActiveAttempt] = useState<{id:string;assessmentId:string}|null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<string,string[]>>({});
  const [startingAssessment, setStartingAssessment] = useState<string|null>(null);
  const [assessmentResult, setAssessmentResult] = useState<{assessmentId:string;answers:{questionId:string;isCorrect:boolean;awardedPoints:number;explanation:string|null}[]} | null>(null);
  const [assignmentAnswers, setAssignmentAnswers] = useState<Record<string, string>>({});
  const [assignmentFiles, setAssignmentFiles] = useState<Record<string, string>>({});
  const [submissionKeys, setSubmissionKeys] = useState<Record<string, string>>({});
  const [submittingAssignment, setSubmittingAssignment] = useState<string | null>(null);
  const lessons = useMemo(() => course?.topics.flatMap((topic) => topic.lessons) ?? [], [course]);
  useEffect(() => { api<{data:CourseDetail}>(`/courses/${slug}`).then((result) => { setCourse(result.data); const first = result.data.topics.flatMap((topic) => topic.lessons)[0]; if (first) setSelected(first); }).catch((reason: Error) => setMessage(reason.message)).finally(() => setLoading(false)); }, [slug]);
  useEffect(() => { if (!course || !localStorage.getItem('edusphere_access_token')) return; api<{data:Array<{course:{id:string}}>} >('/learning/enrollments/me').then((result) => { if (result.data.some((item) => item.course.id === course.id)) setEnrolled(true); }).catch(() => undefined); }, [course]);
  useEffect(() => {
    if (!course || !enrolled) return;
    let alive = true;
    api<{data:LearnerAssignment[]}>(`/assignments/courses/${course.id}/mine`)
      .then((result) => { if (alive) setAssignments(result.data); })
      .catch((reason: Error) => { if (alive) setMessage(reason.message); });
    api<{data:LearnerAssessment[]}>(`/assessments/courses/${course.id}/mine`)
      .then((result) => { if (alive) setAssessments(result.data); })
      .catch((reason: Error) => { if (alive) setMessage(reason.message); });
    return () => { alive = false; };
  }, [course, enrolled]);
  async function startAssessment(assessment: LearnerAssessment) {
    if (assessment.latestAttempt?.status === 'IN_PROGRESS') { setActiveAttempt({ id:assessment.latestAttempt.id, assessmentId:assessment.id }); setQuizAnswers({}); return; }
    if (!localStorage.getItem('edusphere_access_token')) { window.location.href = '/login'; return; }
    setStartingAssessment(assessment.id); setMessage('');
    try {
      const result = await api<{data:{id:string}}>(`/assessments/${assessment.id}/attempts`, { method:'POST', body:JSON.stringify({ idempotencyKey:`web-${crypto.randomUUID()}` }) });
      setActiveAttempt({ id:result.data.id, assessmentId:assessment.id }); setQuizAnswers({}); setAssessmentResult(null);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Could not start this assessment.'); }
    finally { setStartingAssessment(null); }
  }
  async function submitAssessment(assessment: LearnerAssessment) {
    if (!activeAttempt || activeAttempt.assessmentId !== assessment.id) return;
    setBusy(true); setMessage('');
    try {
      const answers = assessment.questions.map(question => ({ questionId:question.id, answer:quizAnswers[question.id] || [] }));
      const result = await api<{data:{score:number|string;maxScore:number|string;passed:boolean};answers:{questionId:string;isCorrect:boolean;awardedPoints:number;explanation:string|null}[]}>(`/assessments/attempts/${activeAttempt.id}/submit`, { method:'POST', body:JSON.stringify({ answers }) });
      setAssessmentResult({ assessmentId:assessment.id, answers:result.answers });
      setActiveAttempt(null);
      const refreshed = await api<{data:LearnerAssessment[]}>(`/assessments/courses/${course!.id}/mine`);
      setAssessments(refreshed.data);
      setMessage(`Assessment submitted. Score: ${result.data.score}/${result.data.maxScore}. ${result.data.passed ? 'You passed.' : 'You did not reach the pass mark.'}`);
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Could not submit this assessment.'); }
    finally { setBusy(false); }
  }
  async function submitAssignment(assignmentId: string) {
    const content = (assignmentAnswers[assignmentId] || '').trim();
    const fileUrl = (assignmentFiles[assignmentId] || '').trim();
    if (!content && !fileUrl) { setMessage('Write a response or provide a valid file URL before submitting.'); return; }
    const idempotencyKey = submissionKeys[assignmentId] || `web-${crypto.randomUUID()}`;
    if (!submissionKeys[assignmentId]) setSubmissionKeys((current) => ({ ...current, [assignmentId]: idempotencyKey }));
    setSubmittingAssignment(assignmentId); setMessage('');
    try {
      await api(`/assignments/${assignmentId}/submissions`, {
        method: 'POST',
        body: JSON.stringify({ content, fileUrl, idempotencyKey }),
      });
      const refreshed = await api<{data:LearnerAssignment[]}>(`/assignments/courses/${course!.id}/mine`);
      setAssignments(refreshed.data);
      setSubmissionKeys((current) => { const next = { ...current }; delete next[assignmentId]; return next; });
      setMessage('Assignment submitted successfully.');
    } catch (reason) { setMessage(reason instanceof Error ? reason.message : 'Could not submit this assignment.'); }
    finally { setSubmittingAssignment(null); }
  }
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
  return <div className="shell"><Header/><main className="container"><section className="page-head"><Link href="/" className="muted">← Course library</Link><div className="eyebrow" style={{marginTop:20}}>{course.category} · {course.level}</div><h1>{course.title}</h1><p className="muted">{course.shortDescription}</p><div className="meta"><span>By {course.instructor.fullName}</span><span>{course.estimatedMinutes} minutes</span><span>{lessons.length} lessons</span></div>{!enrolled && <button className="btn primary" disabled={busy} onClick={enroll}>{busy ? 'Please wait…' : 'Enroll in this course →'}</button>}</section>{message && <div className="notice" style={{marginBottom:16}} role="status">{message}</div>}<div className="lesson-layout"><aside className="panel"><h3 style={{marginTop:0}}>Course content</h3>{course.topics.map((topic) => <div key={topic.id} style={{marginTop:18}}><b>{topic.title}</b>{topic.lessons.map((lesson) => <button key={lesson.id} className={`lesson-nav-item ${selected?.id === lesson.id ? 'active' : ''}`} style={{width:'100%',textAlign:'left',border:0,cursor:'pointer'}} onClick={() => setSelected(lesson)}>{lesson.title}<small style={{display:'block',opacity:.7,marginTop:4}}>{lesson.durationMinutes} min {lesson.isPreview ? '· Preview' : ''}</small></button>)}</div>)}</aside><section className="panel"><div className="eyebrow">{selected?.type ?? 'LESSON'}</div><h2 style={{fontSize:26,letterSpacing:'-.8px'}}>{selected?.title ?? 'Choose a lesson'}</h2><p className="muted">{selected?.summary}</p>{active ? <><div className="lesson-content" style={{marginTop:25}}>{selected?.content ?? 'Lesson content is available to enrolled learners.'}</div>{enrolled && <button className="btn primary" disabled={busy} onClick={completeLesson} style={{marginTop:24}}>{busy ? 'Saving…' : 'Mark lesson complete'}</button>}</> : <div className="notice" style={{marginTop:24}}>Enroll in this course to unlock this lesson and save your progress. Preview lessons remain available before enrollment.</div>}</section></div>
      {enrolled && <section className="panel" style={{marginTop:24}}>
        <div className="eyebrow">Knowledge checks</div><h2>Quizzes and exams</h2><p className="muted">Your answers are graded on the server. Correct answers and explanations are shown only after submission.</p>
        {assessments.length === 0 ? <div className="empty">There are no published quizzes or exams for this course yet.</div> : assessments.map(assessment => <article key={assessment.id} className="panel" style={{marginTop:14,boxShadow:'none'}}><div className="meta"><span>{assessment.type}</span><span>Pass mark: {assessment.passingPercent}%</span><span>Attempts: {assessment.latestAttempt?.attemptNumber ?? 0}/{assessment.maxAttempts}</span><span>{assessment.timeLimitMinutes ? `${assessment.timeLimitMinutes} min` : 'No time limit'}</span></div><h3>{assessment.title}</h3>{assessment.instructions && <p>{assessment.instructions}</p>}
          {activeAttempt?.assessmentId === assessment.id ? <><div className="notice">Attempt {assessment.latestAttempt?.attemptNumber ? assessment.latestAttempt.attemptNumber + 1 : 1} is in progress. Select an answer for each question, then submit.</div>{assessment.questions.map((question,index)=><div className="panel" key={question.id} style={{marginTop:12,boxShadow:'none'}}><b>{index+1}. {question.prompt}</b><small className="muted" style={{display:'block',marginTop:6}}>{question.points} points · Select all applicable options</small>{question.options.map(option=><label key={option} className="check-line"><input type="checkbox" checked={(quizAnswers[question.id] || []).includes(option)} onChange={event=>setQuizAnswers(current=>({...current,[question.id]:event.target.checked?[...(current[question.id]||[]),option]:(current[question.id]||[]).filter(value=>value!==option)}))}/>{option}</label>)}</div>)}<button className="btn primary" disabled={busy} onClick={()=>submitAssessment(assessment)}>Submit assessment</button></> : assessment.latestAttempt?.status === 'GRADED' ? <div className="notice"><b>{assessment.latestAttempt.passed ? 'Passed' : 'Not passed'}</b><p>Latest score: {assessment.latestAttempt.score}/{assessment.latestAttempt.maxScore}</p>{assessmentResult?.assessmentId === assessment.id && assessmentResult.answers.map(answer=>{const question=assessment.questions.find(item=>item.id===answer.questionId);return <p key={answer.questionId}><b>{answer.isCorrect?'Correct':'Incorrect'}</b> · {question?.prompt}{answer.explanation ? ` — ${answer.explanation}` : ''}</p>;})}</div> : <><p className="muted">{assessment.questions.length} questions · {assessment.latestAttempt?.attemptNumber ?? 0} attempts used</p><button className="btn primary" disabled={startingAssessment!==null || (assessment.latestAttempt?.attemptNumber ?? 0)>=assessment.maxAttempts} onClick={()=>startAssessment(assessment)}>{startingAssessment===assessment.id?'Starting…':assessment.latestAttempt?.status==='IN_PROGRESS'?'Resume attempt →':'Start assessment →'}</button></>}</article>)}
      </section>}
      {enrolled && <section className="panel" style={{marginTop:24}}>
        <div className="eyebrow">Course assessment</div><h2>Assignments</h2>
        <p className="muted">Submit your work here and return to this course to check your grade and feedback.</p>
        {assignments.length === 0 ? <div className="empty">There are no published assignments for this course yet.</div> : assignments.map((assignment) => <article key={assignment.id} className="panel" style={{marginTop:14,boxShadow:'none'}}>
          <div className="meta"><span>{assignment.maxPoints} points</span><span>{assignment.dueAt ? `Due ${new Date(assignment.dueAt).toLocaleString()}` : 'No deadline'}</span><span>{assignment.allowLate ? 'Late submissions accepted' : 'Late submissions not accepted'}</span></div>
          <h3>{assignment.title}</h3><p style={{whiteSpace:'pre-wrap'}}>{assignment.instructions}</p>
          {assignment.rubric && <div style={{margin:'12px 0'}}><b>{assignment.rubric.title}</b><ul>{assignment.rubric.criteria.map((criterion) => <li key={criterion.id}>{criterion.title} — {criterion.maxPoints} points{criterion.description ? ` · ${criterion.description}` : ''}</li>)}</ul></div>}
          {assignment.latestSubmission ? <div className="notice" role="status"><b>Submission: {assignment.latestSubmission.status.replace('_',' ')}</b>{assignment.latestSubmission.status === 'GRADED' && <><p>Score: {assignment.latestSubmission.totalPoints ?? 0} / {assignment.maxPoints}</p>{assignment.latestSubmission.feedback && <p>Feedback: {assignment.latestSubmission.feedback}</p>}{assignment.latestSubmission.scores.map((score) => <p key={score.criterion.id}>{score.criterion.title}: {score.points}/{score.criterion.maxPoints}{score.feedback ? ` — ${score.feedback}` : ''}</p>)}</>}</div> : <><div className="field"><label htmlFor={`assignment-${assignment.id}`}>Your submission</label><textarea id={`assignment-${assignment.id}`} rows={5} maxLength={30000} value={assignmentAnswers[assignment.id] || ''} onChange={(event) => setAssignmentAnswers((current) => ({...current,[assignment.id]:event.target.value}))} placeholder="Write your response here…"/></div><div className="field"><label htmlFor={`assignment-file-${assignment.id}`}>File URL (optional)</label><input id={`assignment-file-${assignment.id}`} type="url" value={assignmentFiles[assignment.id] || ''} onChange={(event) => setAssignmentFiles((current) => ({...current,[assignment.id]:event.target.value}))} placeholder="https://…"/></div><button className="btn primary" disabled={submittingAssignment !== null} onClick={() => submitAssignment(assignment.id)}>{submittingAssignment === assignment.id ? 'Submitting…' : 'Submit assignment'}</button></>}
        </article>)}
      </section>}
    </main></div>;
}
