'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, type SessionUser } from '../../lib';
import { Header } from '../../components/header';

type CourseRow = { id: string; slug: string; title: string; shortDescription: string; status: string; updatedAt: string; _count: { topics: number; enrollments: number; assessments: number; assignments: number } };
type Lesson = { id: string; title: string; summary: string | null; content: string; type: 'ARTICLE'|'VIDEO'|'FILE'; mediaUrl: string | null; durationMinutes: number; isPreview: boolean; isPublished: boolean };
type Topic = { id: string; title: string; description: string | null; lessons: Lesson[] };
type ManageCourse = { id: string; title: string; status: string; topics: Topic[]; assessments: {id:string;title:string;type:string;version:number;isPublished:boolean;passingPercent:number;maxAttempts:number;_count?:{questions:number}}[]; assignments: {id:string;title:string;isPublished:boolean}[] };
type AssignmentRow = { id: string; title: string; instructions: string; maxPoints: number; dueAt: string | null; allowLate: boolean; isPublished?: boolean; rubric?: { title: string; criteria: { id: string; title: string; description: string | null; maxPoints: number }[] }; latestSubmission?: { id: string; status: string; submittedAt: string; totalPoints: number | null; feedback: string | null; gradedAt: string | null } | null };
type LearnerCourse = { course: { id: string; title: string } };
type ReviewItem = { id: string; content: string | null; fileUrl: string | null; status: string; submittedAt: string; learner: { id: string; fullName: string; email: string }; assignment: { id: string; title: string; instructions: string; maxPoints: number; course: { id: string; title: string }; rubric: null | { id: string; title: string; criteria: { id: string; title: string; description: string | null; maxPoints: number; position: number }[] } } };
const blankCourse = { title: '', shortDescription: '', description: '', category: 'Development', level: 'BEGINNER', estimatedMinutes: '90' };
const blankLesson: { title: string; summary: string; content: string; type: Lesson['type']; mediaUrl: string; durationMinutes: string; isPreview: boolean } = { title: '', summary: '', content: '', type: 'ARTICLE', mediaUrl: '', durationMinutes: '5', isPreview: false };

export default function WorkspacePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [selected, setSelected] = useState<ManageCourse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [courseForm, setCourseForm] = useState(blankCourse);
  const [topicTitle, setTopicTitle] = useState('');
  const [topicDescription, setTopicDescription] = useState('');
  const [lessonTopic, setLessonTopic] = useState('');
  const [lessonForm, setLessonForm] = useState(blankLesson);
  const [reviewQueue, setReviewQueue] = useState<ReviewItem[]>([]);
  const [reviewHistory, setReviewHistory] = useState<Array<{id:string;status:string;submittedAt:string;gradedAt:string|null;totalPoints:number|null;feedback:string|null;learner:{id:string;fullName:string;email:string};assignment:{id:string;title:string;maxPoints:number;course:{id:string;title:string}}}>>([]);
  const [gradedToday, setGradedToday] = useState(0);
  const [reviewing, setReviewing] = useState<ReviewItem | null>(null);
  const [scoreValues, setScoreValues] = useState<Record<string, string>>({});
  const [scoreFeedback, setScoreFeedback] = useState<Record<string, string>>({});
  const [overallFeedback, setOverallFeedback] = useState('');
  const [assignmentTitle, setAssignmentTitle] = useState('');
  const [assignmentInstructions, setAssignmentInstructions] = useState('');
  const [assignmentDueAt, setAssignmentDueAt] = useState('');
  const [assignmentMax, setAssignmentMax] = useState('100');
  const [rubricOne, setRubricOne] = useState('Understanding');
  const [rubricTwo, setRubricTwo] = useState('Application');
  const [rubricOnePoints, setRubricOnePoints] = useState('50');
  const [rubricTwoPoints, setRubricTwoPoints] = useState('50');
  const [allowLate, setAllowLate] = useState(false);
  const [assessmentTitle, setAssessmentTitle] = useState('');
  const [assessmentType, setAssessmentType] = useState<'QUIZ'|'EXAM'>('QUIZ');
  const [assessmentPassing, setAssessmentPassing] = useState('60');
  const [assessmentAttempts, setAssessmentAttempts] = useState('3');
  const [assessmentTime, setAssessmentTime] = useState('');
  const [activeAssessmentId, setActiveAssessmentId] = useState('');
  const [questionPrompt, setQuestionPrompt] = useState('');
  const [questionOptions, setQuestionOptions] = useState('');
  const [questionCorrect, setQuestionCorrect] = useState('');
  const [questionPoints, setQuestionPoints] = useState('1');
  const [learnerAssignments, setLearnerAssignments] = useState<Array<AssignmentRow & { courseTitle: string; courseId: string }>>([]);
  const [submissionText, setSubmissionText] = useState<Record<string, string>>({});
  const [submissionFiles, setSubmissionFiles] = useState<Record<string, string>>({});
  const [submissionKeys, setSubmissionKeys] = useState<Record<string, string>>({});


  const loadCourses = useCallback(async () => {
    const result = await api<{data:CourseRow[]}>('/authoring/courses/mine');
    setCourses(result.data);
  }, []);
  const loadReviewQueue = useCallback(async () => {
    const [result, history] = await Promise.all([api<{data:ReviewItem[]}>('/review/queue'), api<{data:Array<{id:string;status:string;submittedAt:string;gradedAt:string|null;totalPoints:number|null;feedback:string|null;learner:{id:string;fullName:string;email:string};assignment:{id:string;title:string;maxPoints:number;course:{id:string;title:string}}}>;summary:{gradedToday:number}}>('/review/history?limit=50')]);
    setReviewQueue(result.data);
    setReviewHistory(history.data);
    setGradedToday(history.summary.gradedToday);
  }, []);
  const loadCourse = useCallback(async (id: string) => {
    const result = await api<{data:ManageCourse}>(`/authoring/courses/${id}/manage`);
    setSelected(result.data);
    setLessonTopic(result.data.topics[0]?.id || '');
  }, []);
  useEffect(() => {
    let active = true;
    async function initializeWorkspace() {
      try {
        const profile = await api<{data:SessionUser}>('/auth/me');
        if (!active) return;
        setUser(profile.data);
        if (profile.data.role === 'ASSESSOR') {
          const [queue, history] = await Promise.all([api<{data:ReviewItem[]}>('/review/queue'), api<{data:Array<{id:string;status:string;submittedAt:string;gradedAt:string|null;totalPoints:number|null;feedback:string|null;learner:{id:string;fullName:string;email:string};assignment:{id:string;title:string;maxPoints:number;course:{id:string;title:string}}}>;summary:{gradedToday:number}}>('/review/history?limit=50')]);
          if (active) { setReviewQueue(queue.data); setReviewHistory(history.data); setGradedToday(history.summary.gradedToday); }
        } else if (profile.data.role === 'LEARNER') {
          const enrolled = await api<{data:LearnerCourse[]}>('/learning/enrollments/me');
          const rows = await Promise.all(enrolled.data.map(async (entry) => {
            const result = await api<{data:AssignmentRow[]}>(`/assignments/courses/${entry.course.id}/mine`);
            return result.data.map((assignment) => ({ ...assignment, courseTitle: entry.course.title, courseId: entry.course.id }));
          }));
          if (active) setLearnerAssignments(rows.flat());
        } else if (['INSTRUCTOR', 'COURSE_AUTHOR', 'ADMIN'].includes(profile.data.role)) {
          const list = await api<{data:CourseRow[]}>('/authoring/courses/mine');
          if (active) setCourses(list.data);
        }
      } catch (reason) {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load this workspace.');
      } finally {
        if (active) setLoading(false);
      }
    }
    void initializeWorkspace();
    return () => { active = false; };
  }, []);

  async function action(work: () => Promise<void>, success: string) {
    setBusy(true); setError(''); setNotice('');
    try { await work(); setNotice(success); await loadCourses(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The action could not be completed.'); }
    finally { setBusy(false); }
  }
  async function createCourse(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await action(async () => {
      await api('/courses', { method: 'POST', body: JSON.stringify({ ...courseForm, estimatedMinutes: Number(courseForm.estimatedMinutes) }) });
      setCourseForm(blankCourse);
    }, 'Course draft created. Open it below to add topics and lessons.');
  }
  async function addTopic(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    await action(async () => { await api(`/authoring/courses/${selected.id}/topics`, { method: 'POST', body: JSON.stringify({ title: topicTitle, description: topicDescription }) }); setTopicTitle(''); setTopicDescription(''); await loadCourse(selected.id); }, 'Topic added to the course.');
  }
  async function addLesson(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!lessonTopic || !selected) return;
    await action(async () => { await api(`/authoring/topics/${lessonTopic}/lessons`, { method: 'POST', body: JSON.stringify({ ...lessonForm, durationMinutes: Number(lessonForm.durationMinutes) }) }); setLessonForm(blankLesson); await loadCourse(selected.id); }, 'Lesson added successfully.');
  }
  async function toggleLesson(lesson: Lesson) {
    if (!selected) return;
    await action(async () => { await api(`/authoring/lessons/${lesson.id}`, { method: 'PATCH', body: JSON.stringify({ isPublished: !lesson.isPublished }) }); await loadCourse(selected.id); }, lesson.isPublished ? 'Lesson moved back to draft.' : 'Lesson published.');
  }
  async function createAssignment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const max = Number(assignmentMax);
    const first = Number(rubricOnePoints);
    const second = Number(rubricTwoPoints);
    if (first + second !== max) { setError('Rubric criterion points must add up to the assignment maximum.'); return; }
    await action(async () => {
      await api(`/assignments/courses/${selected.id}`, { method: 'POST', body: JSON.stringify({
        title: assignmentTitle, instructions: assignmentInstructions, maxPoints: max,
        dueAt: assignmentDueAt ? new Date(assignmentDueAt).toISOString() : null, allowLate,
        rubric: { title: 'Assignment rubric', criteria: [
          { title: rubricOne, description: '', maxPoints: first },
          { title: rubricTwo, description: '', maxPoints: second },
        ] },
      }) });
      setAssignmentTitle(''); setAssignmentInstructions(''); setAssignmentDueAt('');
      await loadCourse(selected.id);
    }, 'Assignment and rubric created. Publish it when ready for learners.');
  }
  async function createAssessment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected) return;
    await action(async () => {
      const result = await api<{data:{id:string}}>(`/assessments/courses/${selected.id}`, { method: 'POST', body: JSON.stringify({ title: assessmentTitle, type: assessmentType, passingPercent: Number(assessmentPassing), maxAttempts: Number(assessmentAttempts), timeLimitMinutes: assessmentTime ? Number(assessmentTime) : null }) });
      setActiveAssessmentId(result.data.id); setAssessmentTitle(''); await loadCourse(selected.id);
    }, 'Assessment draft created. Add questions, then publish it.');
  }
  async function addAssessmentQuestion(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selected || !activeAssessmentId) return;
    const options = questionOptions.split('\n').map(value => value.trim()).filter(Boolean);
    await action(async () => {
      await api(`/assessments/${activeAssessmentId}/questions`, { method: 'POST', body: JSON.stringify({ prompt: questionPrompt, options, correctAnswer: questionCorrect.split(',').map(value => value.trim()).filter(Boolean).length > 1 ? questionCorrect.split(',').map(value => value.trim()) : questionCorrect.trim(), points: Number(questionPoints) }) });
      setQuestionPrompt(''); setQuestionOptions(''); setQuestionCorrect(''); setQuestionPoints('1'); await loadCourse(selected.id);
    }, 'Question added to the assessment.');
  }
  async function createAssessmentVersion(assessmentId: string) {
    if (!selected) return;
    await action(async () => { const result = await api<{data:{id:string}}>(`/assessments/${assessmentId}/versions`, { method:'POST', body:JSON.stringify({}) }); setActiveAssessmentId(result.data.id); await loadCourse(selected.id); }, 'New assessment version created as a draft.');
  }
  async function publishAssessment(assessmentId: string) {
    if (!selected) return;
    await action(async () => { await api(`/assessments/${assessmentId}/publish`, { method: 'POST', body: JSON.stringify({}) }); setActiveAssessmentId(''); await loadCourse(selected.id); }, 'Assessment published to enrolled learners.');
  }
  async function publishAssignment(assignmentId: string) {
    if (!selected) return;
    await action(async () => { await api(`/assignments/${assignmentId}/publish`, { method: 'PATCH', body: JSON.stringify({}) }); await loadCourse(selected.id); }, 'Assignment published for enrolled learners.');
  }
  async function submitLearnerAssignment(assignment: AssignmentRow & { courseTitle: string; courseId: string }) {
    setBusy(true); setError(''); setNotice('');
    try {
      const idempotencyKey = submissionKeys[assignment.id] || `workspace-${crypto.randomUUID()}`;
      if (!submissionKeys[assignment.id]) setSubmissionKeys((current) => ({ ...current, [assignment.id]: idempotencyKey }));
      await api(`/assignments/${assignment.id}/submissions`, { method: 'POST', body: JSON.stringify({ content: submissionText[assignment.id] || '', fileUrl: submissionFiles[assignment.id] || '', idempotencyKey }) });
      const refreshed = await api<{data:AssignmentRow[]}>(`/assignments/courses/${assignment.courseId}/mine`);
      const refreshedById = new Map(refreshed.data.map((row) => [row.id, row]));
      setLearnerAssignments((current) => current.map((item) => {
        if (item.courseId !== assignment.courseId) return item;
        const fresh = refreshedById.get(item.id);
        return fresh ? { ...fresh, courseId: item.courseId, courseTitle: item.courseTitle } : item;
      }));
      setSubmissionKeys((current) => { const next = { ...current }; delete next[assignment.id]; return next; });
      setNotice('Your assignment has been submitted successfully.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not submit this assignment.'); }
    finally { setBusy(false); }
  }

  async function submitReview() {
    if (!selected) return;
    await action(async () => { await api(`/authoring/courses/${selected.id}/submit-review`, { method: 'POST', body: JSON.stringify({}) }); await loadCourse(selected.id); }, 'Course submitted for administrator review.');
  }


  async function submitGrade(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!reviewing?.assignment.rubric) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const scores = reviewing.assignment.rubric.criteria.map((criterion) => ({
        criterionId: criterion.id,
        points: Number(scoreValues[criterion.id] ?? 0),
        feedback: scoreFeedback[criterion.id] || '',
      }));
      await api(`/review/submissions/${reviewing.id}/grade`, {
        method: 'POST',
        body: JSON.stringify({ feedback: overallFeedback, scores }),
      });
      setNotice(`Grading saved for ${reviewing.learner.fullName}'s submission.`);
      setReviewing(null); setOverallFeedback(''); setScoreValues({}); setScoreFeedback({});
      await loadReviewQueue();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this grade.');
    } finally {
      setBusy(false);
    }
  }

  function openReview(item: ReviewItem) {
    setReviewing(item);
    setOverallFeedback('');
    setScoreValues(Object.fromEntries((item.assignment.rubric?.criteria || []).map((criterion) => [criterion.id, '0'])));
    setScoreFeedback({});
  }

  const counts = useMemo(() => ({ topics: selected?.topics.length || 0, lessons: selected?.topics.reduce((sum, topic) => sum + topic.lessons.length, 0) || 0 }), [selected]);
  if (loading) return <div className="shell"><Header/><main className="container"><div className="panel empty">Loading your workspace…</div></main></div>;
  if (!user) return <div className="shell"><Header/><main className="container"><div className="panel empty"><h2>Workspace unavailable</h2><p>{error || 'Please sign in to continue.'}</p><Link className="btn primary" href="/login">Sign in</Link></div></main></div>;
  if (user.role === 'LEARNER') return <div className="shell"><Header/><main className="container workspace-page"><div className="page-head"><div className="eyebrow">Learner workspace</div><h1>Your assignments</h1><p className="muted">View published work, submit your response and check assessor feedback.</p><Link className="btn" href="/dashboard">Open my learning →</Link></div>{error && <div className="alert">{error}</div>}{notice && <div className="notice workspace-notice">{notice}</div>}{learnerAssignments.length ? <div className="manage-course-list">{learnerAssignments.map((assignment) => <article className="panel" key={assignment.id}><div className="panel-heading"><div><div className="eyebrow">{assignment.courseTitle}</div><h2>{assignment.title}</h2></div><span className="tag">{assignment.latestSubmission?.status || 'Not submitted'}</span></div><p>{assignment.instructions}</p>{assignment.rubric && <div className="rubric-summary"><b>{assignment.rubric.title}</b><ul>{assignment.rubric.criteria.map((criterion) => <li key={criterion.id}>{criterion.title} — {criterion.maxPoints} points</li>)}</ul></div>}<p className="muted">Maximum: {assignment.maxPoints} points {assignment.dueAt ? `· Due ${new Date(assignment.dueAt).toLocaleString()}` : '· No deadline'}</p>{assignment.latestSubmission ? <div className="notice">Submitted {new Date(assignment.latestSubmission.submittedAt).toLocaleString()}{assignment.latestSubmission.gradedAt ? ` · Grade: ${assignment.latestSubmission.totalPoints}/${assignment.maxPoints}` : ' · Awaiting assessor review'}{assignment.latestSubmission.feedback && <p>{assignment.latestSubmission.feedback}</p>}</div> : <div className="builder-form"><div className="field"><label>Written response</label><textarea value={submissionText[assignment.id] || ''} onChange={e=>setSubmissionText({...submissionText,[assignment.id]:e.target.value})} maxLength={30000} placeholder="Write your submission…"/></div><div className="field"><label>File URL (optional)</label><input type="url" value={submissionFiles[assignment.id] || ''} onChange={e=>setSubmissionFiles({...submissionFiles,[assignment.id]:e.target.value})} placeholder="https://…"/></div><button className="btn primary" disabled={busy || (!(submissionText[assignment.id] || '').trim() && !(submissionFiles[assignment.id] || '').trim())} onClick={()=>submitLearnerAssignment(assignment)}>Submit assignment →</button></div>}</article>)}</div> : <div className="panel empty">No published assignments are available in your enrolled courses yet.</div>}</main></div>;
  if (user.role === 'ASSESSOR') return <div className="shell"><Header/><main className="container workspace-page">
    <section className="page-head"><div className="eyebrow">Assessment operations</div><h1>Submission review queue</h1><p className="muted">Review learner assignment submissions against the course rubric, record criterion scores and return actionable feedback.</p></section>
    {error && <div className="alert" role="alert">{error}</div>}{notice && <div className="notice workspace-notice" role="status">{notice}</div>}
    <div className="workspace-stats"><div className="stat"><b>{reviewQueue.length}</b><small>Awaiting review</small></div><div className="stat"><b>{reviewQueue.filter(item => item.assignment.rubric).length}</b><small>Ready to grade</small></div><div className="stat"><b>{reviewQueue.filter(item => !item.assignment.rubric).length}</b><small>Missing rubric</small></div><div className="stat"><b>{gradedToday}</b><small>Graded today</small></div></div>
    {reviewing && <section className="panel authoring-panel"><div className="panel-heading"><div><div className="eyebrow">Grade submission</div><h2>{reviewing.assignment.title}</h2><p className="muted">{reviewing.learner.fullName} · {reviewing.assignment.course.title}</p></div><button type="button" className="btn" onClick={() => setReviewing(null)}>Close</button></div>
      <div className="notice">{reviewing.assignment.instructions}</div>
      <div className="panel" style={{marginTop:16}}><h3>Learner response</h3><p style={{whiteSpace:'pre-wrap'}}>{reviewing.content || 'No written response was provided.'}</p>{reviewing.fileUrl && <p><a href={reviewing.fileUrl} target="_blank" rel="noreferrer">Open submitted file ↗</a></p>}</div>
      {reviewing.assignment.rubric ? <form onSubmit={submitGrade} className="builder-form" style={{marginTop:16}}><h3>{reviewing.assignment.rubric.title}</h3>{reviewing.assignment.rubric.criteria.map(criterion=><div className="panel" key={criterion.id}><div className="panel-heading"><b>{criterion.title}</b><span className="tag">Max {criterion.maxPoints} points</span></div>{criterion.description && <p className="muted">{criterion.description}</p>}<div className="field"><label>Points awarded</label><input type="number" min="0" max={criterion.maxPoints} step="0.5" required value={scoreValues[criterion.id] ?? '0'} onChange={e=>setScoreValues({...scoreValues,[criterion.id]:e.target.value})}/></div><div className="field"><label>Criterion feedback</label><textarea value={scoreFeedback[criterion.id] || ''} onChange={e=>setScoreFeedback({...scoreFeedback,[criterion.id]:e.target.value})} maxLength={2000}/></div></div>)}<div className="field"><label>Overall feedback for learner</label><textarea value={overallFeedback} onChange={e=>setOverallFeedback(e.target.value)} maxLength={5000} placeholder="Summarize strengths and next steps…"/></div><button className="btn primary" disabled={busy}>{busy ? 'Saving grade…' : 'Submit grade and feedback'}</button></form> : <div className="alert">This assignment has no rubric yet. Ask the course instructor to configure a rubric before grading.</div>}
    </section>}
    <section className="panel"><div className="panel-heading"><div><div className="eyebrow">Pending work</div><h2>Submissions awaiting review</h2></div><span className="tag">{reviewQueue.length} pending</span></div>
      {reviewQueue.length ? <div className="manage-course-list">{reviewQueue.map(item=><article className="manage-course" key={item.id}><div className="manage-course-top"><div><span className="status-pill status-in_review">{item.status.replace('_',' ')}</span><h3>{item.assignment.title}</h3><p className="muted">{item.assignment.course.title} · {item.learner.fullName} ({item.learner.email})</p><small className="muted">Submitted {new Date(item.submittedAt).toLocaleString()}</small></div><button className="btn primary" disabled={busy || !item.assignment.rubric} onClick={()=>openReview(item)}>{item.assignment.rubric ? 'Review submission →' : 'Rubric required'}</button></div></article>)}</div> : <div className="empty"><b>Your review queue is clear.</b><p>New learner submissions will appear here when assignments are submitted.</p></div>}
    </section>
    <section className="panel" style={{marginTop:18}}><div className="panel-heading"><div><div className="eyebrow">Completed work</div><h2>Recent grading history</h2><p className="muted">The latest completed assignment reviews across the platform.</p></div><span className="tag">{reviewHistory.length} shown</span></div>
      {reviewHistory.length ? <div className="manage-course-list">{reviewHistory.map(item=><article className="manage-course" key={item.id}><div className="manage-course-top"><div><span className="status-pill status-published">Graded</span><h3>{item.assignment.title}</h3><p className="muted">{item.assignment.course.title} · {item.learner.fullName} ({item.learner.email})</p><small className="muted">Submitted {new Date(item.submittedAt).toLocaleString()} · Graded {item.gradedAt ? new Date(item.gradedAt).toLocaleString() : '—'}</small>{item.feedback && <p>{item.feedback}</p>}</div><strong>{item.totalPoints ?? 0} / {item.assignment.maxPoints}</strong></div></article>)}</div> : <div className="empty"><b>No completed reviews yet.</b><p>Once an assessor grades a learner's assignment, it will be recorded here.</p></div>}
    </section>
  </main></div>;
  if (user.role === 'ADMIN') return <div className="shell"><Header/><main className="container"><div className="page-head"><div className="eyebrow">Platform operations</div><h1>Administrator workspace</h1><p className="muted">Review course submissions and manage platform governance.</p></div><section className="panel"><h2>Courses awaiting review</h2>{courses.filter(c=>c.status==='IN_REVIEW').length ? courses.filter(c=>c.status==='IN_REVIEW').map(c=><div className="list-row" key={c.id}><div><b>{c.title}</b><div className="muted">{c._count.topics} topics · {c._count.enrollments} learners</div></div><button className="btn primary" disabled={busy} onClick={()=>action(async()=>{await api(`/authoring/courses/${c.id}/publish`,{method:'POST',body:JSON.stringify({})});},'Course published.')}>Approve & publish</button></div>) : <div className="empty">No courses are waiting for review.</div>}</section></main></div>;

  return <div className="shell"><Header/><main className="container workspace-page">
    <section className="page-head"><div className="eyebrow">{user.role === 'COURSE_AUTHOR' ? 'Curriculum development studio' : 'Instructor control centre'}</div><h1>{user.role === 'COURSE_AUTHOR' ? 'Create and prepare course content' : 'Manage your courses'}</h1><p className="muted">{user.role === 'COURSE_AUTHOR' ? 'Own the learning design: structure topics, write lessons, prepare assessment content and submit curriculum for administrator approval.' : 'Own course delivery: manage your teaching courses, assignments, learner submissions and assessment activity.'}</p></section>
    {error && <div className="alert" role="alert">{error}</div>}{notice && <div className="notice workspace-notice" role="status">{notice}</div>}
    <div className="workspace-stats"><div className="stat"><b>{courses.length}</b><small>Your courses</small></div><div className="stat"><b>{courses.filter(c=>c.status==='PUBLISHED').length}</b><small>Published</small></div><div className="stat"><b>{courses.reduce((n,c)=>n+c._count.enrollments,0)}</b><small>Total learners</small></div><div className="stat"><b>{courses.filter(c=>c.status==='DRAFT').length}</b><small>Drafts</small></div></div>
    <div className="workspace-columns">
      <section className="workspace-main">
        <div className="panel"><div className="panel-heading"><div><div className="eyebrow">{user.role === 'COURSE_AUTHOR' ? 'Curriculum you author' : 'Courses you teach'}</div><h2>{user.role === 'COURSE_AUTHOR' ? 'Your authored curriculum' : 'Your teaching courses'}</h2></div><span className="tag">{courses.length} total</span></div>
          {courses.length ? <div className="manage-course-list">{courses.map(course=><article className={`manage-course ${selected?.id===course.id?'selected':''}`} key={course.id}><div className="manage-course-top"><div><span className={`status-pill status-${course.status.toLowerCase()}`}>{course.status.replace('_',' ')}</span><h3>{course.title}</h3><p className="muted">{course.shortDescription}</p></div><button className="btn" onClick={()=>loadCourse(course.id)}>Manage course →</button></div><div className="manage-course-meta"><span>{course._count.topics} topics</span><span>{course._count.enrollments} learners</span><span>{course._count.assessments} assessments</span><span>{course._count.assignments} assignments</span></div></article>)}</div> : <div className="empty"><b>Your teaching workspace starts here.</b><p>Create your first course, then build its learning structure.</p></div>}
        </div>
        {selected && <section className="panel authoring-panel"><div className="panel-heading"><div><div className="eyebrow">Course builder</div><h2>{selected.title}</h2><p className="muted">Build your course one topic and lesson at a time.</p></div><span className={`status-pill status-${selected.status.toLowerCase()}`}>{selected.status.replace('_',' ')}</span></div>
          <div className="builder-summary"><div><b>{counts.topics}</b><small>Topics</small></div><div><b>{counts.lessons}</b><small>Lessons</small></div><div><b>{selected.assessments.length}</b><small>Assessments</small></div><div><b>{selected.assignments.length}</b><small>Assignments</small></div></div>
          <div className="builder-grid"><form className="builder-form" onSubmit={addTopic}><h3>1. Add a topic</h3><div className="field"><label>Topic title</label><input required minLength={2} maxLength={120} value={topicTitle} onChange={e=>setTopicTitle(e.target.value)} placeholder="e.g. Java fundamentals"/></div><div className="field"><label>Description (optional)</label><textarea value={topicDescription} onChange={e=>setTopicDescription(e.target.value)} placeholder="What will learners cover?"/></div><button className="btn primary" disabled={busy}>Add topic</button></form>
          <form className="builder-form" onSubmit={addLesson}><h3>2. Add a lesson</h3><div className="field"><label>Topic</label><select required value={lessonTopic} onChange={e=>setLessonTopic(e.target.value)}><option value="">Select a topic</option>{selected.topics.map(t=><option key={t.id} value={t.id}>{t.title}</option>)}</select></div><div className="field"><label>Lesson title</label><input required minLength={2} value={lessonForm.title} onChange={e=>setLessonForm({...lessonForm,title:e.target.value})} placeholder="e.g. Variables and data types"/></div><div className="field"><label>Summary</label><input value={lessonForm.summary} onChange={e=>setLessonForm({...lessonForm,summary:e.target.value})} placeholder="Short lesson overview"/></div><div className="field"><label>Lesson content</label><textarea required minLength={10} value={lessonForm.content} onChange={e=>setLessonForm({...lessonForm,content:e.target.value})} placeholder="Write the lesson content…"/></div><div className="builder-inline"><div className="field"><label>Content type</label><select value={lessonForm.type} onChange={e=>setLessonForm({...lessonForm,type:e.target.value as Lesson['type']})}><option value="ARTICLE">Article</option><option value="VIDEO">Video</option><option value="FILE">File</option></select></div><div className="field"><label>Minutes</label><input type="number" min="1" max="1440" value={lessonForm.durationMinutes} onChange={e=>setLessonForm({...lessonForm,durationMinutes:e.target.value})}/></div></div>{lessonForm.type !== 'ARTICLE' && <div className="field"><label>Media URL</label><input type="url" required value={lessonForm.mediaUrl} onChange={e=>setLessonForm({...lessonForm,mediaUrl:e.target.value})} placeholder="https://…"/></div>}<label className="check-line"><input type="checkbox" checked={lessonForm.isPreview} onChange={e=>setLessonForm({...lessonForm,isPreview:e.target.checked})}/> Available as a free preview</label><button className="btn primary" disabled={busy || !selected.topics.length}>Add lesson</button></form></div>
          <section className="panel" style={{marginTop:22}}><div className="panel-heading"><div><div className="eyebrow">Assessment workflow</div><h3>Assignments and rubric</h3></div><span className="tag">{selected.assignments.length} created</span></div><form className="builder-form" onSubmit={createAssignment}><div className="field"><label>Assignment title</label><input required minLength={3} maxLength={160} value={assignmentTitle} onChange={e=>setAssignmentTitle(e.target.value)} placeholder="e.g. Build a REST API"/></div><div className="field"><label>Instructions</label><textarea required minLength={10} maxLength={12000} value={assignmentInstructions} onChange={e=>setAssignmentInstructions(e.target.value)} placeholder="Describe the task and submission requirements…"/></div><div className="builder-inline"><div className="field"><label>Maximum points</label><input type="number" min="1" max="10000" value={assignmentMax} onChange={e=>setAssignmentMax(e.target.value)}/></div><div className="field"><label>Due date (optional)</label><input type="datetime-local" value={assignmentDueAt} onChange={e=>setAssignmentDueAt(e.target.value)}/></div></div><div className="builder-inline"><div className="field"><label>Rubric criterion 1</label><input required value={rubricOne} onChange={e=>setRubricOne(e.target.value)}/><input aria-label="Criterion 1 points" type="number" min="1" value={rubricOnePoints} onChange={e=>setRubricOnePoints(e.target.value)}/></div><div className="field"><label>Rubric criterion 2</label><input required value={rubricTwo} onChange={e=>setRubricTwo(e.target.value)}/><input aria-label="Criterion 2 points" type="number" min="1" value={rubricTwoPoints} onChange={e=>setRubricTwoPoints(e.target.value)}/></div></div><label className="check-line"><input type="checkbox" checked={allowLate} onChange={e=>setAllowLate(e.target.checked)}/> Accept late submissions</label><p className="muted">Rubric total: {Number(rubricOnePoints)+Number(rubricTwoPoints)} / {Number(assignmentMax)} points. These totals must match.</p><button className="btn primary" disabled={busy || Number(rubricOnePoints)+Number(rubricTwoPoints)!==Number(assignmentMax)}>Create assignment</button></form>{selected.assignments.length > 0 && <div className="manage-course-list" style={{marginTop:16}}>{selected.assignments.map((item)=><div className="lesson-row" key={item.id}><div><b>{item.title}</b><small>{item.isPublished ? 'Published to enrolled learners' : 'Draft · not visible to learners'}</small></div>{!item.isPublished && <button className="btn btn-small" disabled={busy} onClick={()=>publishAssignment(item.id)}>Publish assignment</button>}</div>)}</div>}</section>
          <section className="panel" style={{marginTop:22}}><div className="panel-heading"><div><div className="eyebrow">Quiz and exam engine</div><h3>Assessments</h3></div><span className="tag">{selected.assessments.length} created</span></div>
            <form className="builder-form" onSubmit={createAssessment}><div className="field"><label>Assessment title</label><input required minLength={3} maxLength={160} value={assessmentTitle} onChange={e=>setAssessmentTitle(e.target.value)} placeholder="e.g. Java fundamentals quiz"/></div>
              <div className="builder-inline"><div className="field"><label>Type</label><select value={assessmentType} onChange={e=>setAssessmentType(e.target.value as 'QUIZ'|'EXAM')}><option value="QUIZ">Quiz</option><option value="EXAM">Exam</option></select></div><div className="field"><label>Pass percentage</label><input type="number" min="1" max="100" value={assessmentPassing} onChange={e=>setAssessmentPassing(e.target.value)}/></div><div className="field"><label>Maximum attempts</label><input type="number" min="1" max="20" value={assessmentAttempts} onChange={e=>setAssessmentAttempts(e.target.value)}/></div><div className="field"><label>Time limit (minutes)</label><input type="number" min="1" max="600" value={assessmentTime} onChange={e=>setAssessmentTime(e.target.value)}/></div></div><button className="btn primary" disabled={busy}>Create assessment draft</button></form>
            {selected.assessments.length > 0 && <div className="manage-course-list" style={{marginTop:16}}>{selected.assessments.map(item=><div className="lesson-row" key={item.id}><div><b>{item.title}</b><small>{item.type} v{item.version} · {item._count?.questions ?? 0} questions · Pass {item.passingPercent}% · {item.maxAttempts} attempts · {item.isPublished?'Published':'Draft'}</small></div><div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{!item.isPublished ? <><button className="btn btn-small" onClick={()=>setActiveAssessmentId(item.id)}>Add questions</button><button className="btn btn-small" disabled={busy || (item._count?.questions ?? 0) < 1} onClick={()=>publishAssessment(item.id)}>Publish</button></> : <button className="btn btn-small" disabled={busy} onClick={()=>createAssessmentVersion(item.id)}>New version</button>}</div></div>)}</div>}
            {activeAssessmentId && <form className="builder-form" onSubmit={addAssessmentQuestion} style={{marginTop:18}}><h4>Add question</h4><div className="field"><label>Question prompt</label><textarea required minLength={5} value={questionPrompt} onChange={e=>setQuestionPrompt(e.target.value)} placeholder="Enter the question…"/></div><div className="field"><label>Options (one per line)</label><textarea required value={questionOptions} onChange={e=>setQuestionOptions(e.target.value)} placeholder={'Option A\nOption B\nOption C\nOption D'}/></div><div className="field"><label>Correct answer(s) - exact option text; comma-separate multiple answers</label><input required value={questionCorrect} onChange={e=>setQuestionCorrect(e.target.value)} placeholder="Option A"/></div><div className="field"><label>Points</label><input type="number" min="1" max="1000" value={questionPoints} onChange={e=>setQuestionPoints(e.target.value)}/></div><div style={{display:'flex',gap:8}}><button className="btn primary" disabled={busy}>Add question</button><button type="button" className="btn" onClick={()=>setActiveAssessmentId('')}>Close editor</button></div></form>}
          </section>
          <div className="topic-outline"><h3>Course structure</h3>{selected.topics.length ? selected.topics.map((topic,index)=><div className="topic-block" key={topic.id}><div className="topic-title"><b><span className="outline-number">{String(index+1).padStart(2,'0')}</span>{topic.title}</b><span className="muted">{topic.lessons.length} lessons</span></div>{topic.lessons.length ? topic.lessons.map(lesson=><div className="lesson-row" key={lesson.id}><div><b>{lesson.title}</b><small>{lesson.type} · {lesson.durationMinutes} min {lesson.isPreview?'· Preview':''}</small></div><button className="btn btn-small" disabled={busy} onClick={()=>toggleLesson(lesson)}>{lesson.isPublished?'Unpublish':'Publish lesson'}</button></div>) : <p className="muted outline-empty">No lessons in this topic yet.</p>}</div>) : <div className="empty">Add your first topic to begin building the course.</div>}</div>
          <div className="publish-bar"><div><b>Ready for review?</b><p className="muted">Add at least one lesson to every topic before submitting.</p></div><button className="btn primary" disabled={busy || selected.status==='PUBLISHED' || selected.status==='IN_REVIEW' || !counts.topics || !counts.lessons} onClick={submitReview}>{busy?'Saving…':'Submit for review →'}</button></div>
        </section>}
      </section>
      <aside className="workspace-side"><section className="panel create-course-panel"><div className="eyebrow">{user.role === 'COURSE_AUTHOR' ? 'New curriculum' : 'Start teaching'}</div><h2>{user.role === 'COURSE_AUTHOR' ? 'Create a course draft' : 'Create a course'}</h2><p className="muted">{user.role === 'COURSE_AUTHOR' ? 'Define the learning outcomes, then build topics and lessons before submitting for review.' : 'Set the course details first. You can add its topics and lessons after saving.'}</p><form onSubmit={createCourse}><div className="field"><label>Course title</label><input required minLength={4} maxLength={120} value={courseForm.title} onChange={e=>setCourseForm({...courseForm,title:e.target.value})} placeholder="e.g. Full-stack development"/></div><div className="field"><label>Short description</label><input required minLength={10} maxLength={240} value={courseForm.shortDescription} onChange={e=>setCourseForm({...courseForm,shortDescription:e.target.value})} placeholder="What will learners achieve?"/></div><div className="field"><label>Course description</label><textarea required minLength={30} value={courseForm.description} onChange={e=>setCourseForm({...courseForm,description:e.target.value})} placeholder="Describe the learning outcomes and content…"/></div><div className="builder-inline"><div className="field"><label>Category</label><input required value={courseForm.category} onChange={e=>setCourseForm({...courseForm,category:e.target.value})}/></div><div className="field"><label>Level</label><select value={courseForm.level} onChange={e=>setCourseForm({...courseForm,level:e.target.value})}><option value="BEGINNER">Beginner</option><option value="INTERMEDIATE">Intermediate</option><option value="ADVANCED">Advanced</option></select></div></div><div className="field"><label>Estimated duration (minutes)</label><input type="number" min="1" max="100000" value={courseForm.estimatedMinutes} onChange={e=>setCourseForm({...courseForm,estimatedMinutes:e.target.value})}/></div><button className="btn primary full-width" disabled={busy}>{busy?'Creating…':'Create course draft →'}</button></form></section><section className="panel workflow-panel"><div className="eyebrow">{user.role === 'COURSE_AUTHOR' ? 'Author responsibilities' : 'Instructor responsibilities'}</div><h3>{user.role === 'COURSE_AUTHOR' ? 'Design the learning experience' : 'Run the learning experience'}</h3>{user.role === 'COURSE_AUTHOR' ? <ol><li><b>Plan curriculum</b><small>Define course outcomes and structure</small></li><li><b>Create learning content</b><small>Build topics, lessons and assessment material</small></li><li><b>Submit for approval</b><small>Send completed curriculum to an administrator</small></li><li><b>Maintain quality</b><small>Revise content through a new approved cycle</small></li></ol> : <ol><li><b>Manage teaching courses</b><small>Use your assigned course space</small></li><li><b>Set learner work</b><small>Create assignments, rubrics, quizzes and exams</small></li><li><b>Monitor delivery</b><small>Track learner participation and submissions</small></li><li><b>Coordinate evaluation</b><small>Assessors handle independent rubric grading</small></li></ol>}</section></aside>
    </div>
  </main></div>;
}
