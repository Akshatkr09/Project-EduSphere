import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, allowRoles } from '../middleware/auth';

export const assessmentsRouter = Router();
const authorRoles = ['INSTRUCTOR', 'COURSE_AUTHOR', 'ADMIN'] as const;
const learnerRoles = ['LEARNER'] as const;
const idParam = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

const createAssessmentSchema = z.object({
  title: z.string().trim().min(3).max(160),
  instructions: z.string().trim().max(6000).optional().default(''),
  type: z.enum(['QUIZ', 'EXAM']).default('QUIZ'),
  passingPercent: z.number().int().min(1).max(100).default(60),
  maxAttempts: z.number().int().min(1).max(20).default(3),
  timeLimitMinutes: z.number().int().min(1).max(600).nullable().optional(),
  availableFrom: z.string().datetime().nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
});
const questionSchema = z.object({
  prompt: z.string().trim().min(5).max(4000),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(8),
  correctAnswer: z.union([z.string().trim().min(1), z.array(z.string().trim().min(1)).min(1).max(8)]),
  explanation: z.string().trim().max(2000).optional().default(''),
  points: z.number().int().min(1).max(1000).default(1),
}).superRefine((value, ctx) => {
  const answers = Array.isArray(value.correctAnswer) ? value.correctAnswer : [value.correctAnswer];
  if (new Set(value.options).size !== value.options.length) ctx.addIssue({ code: 'custom', path: ['options'], message: 'Answer options must be unique.' });
  if (answers.some((answer) => !value.options.includes(answer))) ctx.addIssue({ code: 'custom', path: ['correctAnswer'], message: 'Every correct answer must match one of the answer options.' });
});
const startSchema = z.object({ idempotencyKey: z.string().trim().min(8).max(120) });
const submitSchema = z.object({ answers: z.array(z.object({ questionId: z.string().min(1), answer: z.union([z.string(), z.array(z.string())]) })).max(200) });

export function normalizeAnswer(value: unknown): string[] {
  const values = Array.isArray(value) ? value : [value];
  return values.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean).sort();
}
export function isAnswerCorrect(answer: unknown, correctAnswer: unknown): boolean {
  const actual = normalizeAnswer(answer);
  const expected = normalizeAnswer(correctAnswer);
  return actual.length === expected.length && actual.every((value, index) => value === expected[index]);
}
export function isSameAssessmentAttemptReplay(existing: { assessmentId: string; learnerId: string }, assessmentId: string, learnerId: string) {
  return existing.assessmentId === assessmentId && existing.learnerId === learnerId;
}
export function calculateAssessmentScore(rows: Array<{ answer: unknown; correctAnswer: unknown; points: number }>) {
  const maxScore = rows.reduce((sum, row) => sum + row.points, 0);
  const score = rows.reduce((sum, row) => sum + (isAnswerCorrect(row.answer, row.correctAnswer) ? row.points : 0), 0);
  return { score, maxScore, percent: maxScore ? (score / maxScore) * 100 : 0 };
}
async function canManageCourse(courseId: string, userId: string, role: string) {
  return prisma.course.findFirst({
    where: { id: courseId, ...(role === 'ADMIN' ? {} : { OR: [{ instructorId: userId }, { authorId: userId }] }) },
    select: { id: true },
  });
}
async function withSerializableRetry<T>(work: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try { return await work(); }
    catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (!retryable || attempt >= attempts) throw error;
    }
  }
}

// Authoring: assessment drafts and questions are private until explicitly published.
assessmentsRouter.post('/courses/:courseId', authenticate, allowRoles(...authorRoles), async (req, res, next) => {
  try {
    const courseId = idParam(req.params.courseId);
    if (!courseId || !(await canManageCourse(courseId, req.auth!.userId, req.auth!.role))) return res.status(404).json({ error: { code: 'COURSE_NOT_FOUND', message: 'Course not found or you do not have access.' } });
    const input = createAssessmentSchema.parse(req.body);
    if (input.availableFrom && input.dueAt && new Date(input.availableFrom) >= new Date(input.dueAt)) return res.status(400).json({ error: { code: 'INVALID_ASSESSMENT_WINDOW', message: 'The due date must be after the availability date.' } });
    const assessment = await prisma.assessment.create({ data: {
      courseId, title: input.title, instructions: input.instructions || null, type: input.type,
      passingPercent: input.passingPercent, maxAttempts: input.maxAttempts,
      timeLimitMinutes: input.timeLimitMinutes ?? null,
      availableFrom: input.availableFrom ? new Date(input.availableFrom) : null,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
    }, select: { id: true, courseId: true, title: true, type: true, version: true, passingPercent: true, maxAttempts: true, timeLimitMinutes: true, availableFrom: true, dueAt: true, isPublished: true } });
    await prisma.auditLog.create({ data: { actorId: req.auth!.userId, action: 'ASSESSMENT_CREATED', entityType: 'Assessment', entityId: assessment.id, requestId: req.requestId } });
    return res.status(201).json({ data: assessment });
  } catch (error) { return next(error); }
});

assessmentsRouter.post('/:assessmentId/questions', authenticate, allowRoles(...authorRoles), async (req, res, next) => {
  try {
    const assessmentId = idParam(req.params.assessmentId);
    const assessment = assessmentId ? await prisma.assessment.findUnique({ where: { id: assessmentId }, select: { id: true, courseId: true, isPublished: true } }) : null;
    if (!assessment || !(await canManageCourse(assessment.courseId, req.auth!.userId, req.auth!.role))) return res.status(404).json({ error: { code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found or you do not have access.' } });
    if (assessment.isPublished) return res.status(409).json({ error: { code: 'ASSESSMENT_LOCKED', message: 'Published assessments cannot be edited. Create a new version instead.' } });
    const input = questionSchema.parse(req.body);
    const position = await prisma.assessmentQuestion.count({ where: { assessmentId } });
    const question = await prisma.assessmentQuestion.create({ data: {
      assessment: { connect: { id: assessment.id } }, prompt: input.prompt, options: input.options as Prisma.InputJsonValue,
      correctAnswer: input.correctAnswer as Prisma.InputJsonValue, explanation: input.explanation || null,
      points: input.points, position,
    }, select: { id: true, prompt: true, options: true, explanation: true, points: true, position: true } });
    return res.status(201).json({ data: question });
  } catch (error) { return next(error); }
});

assessmentsRouter.post('/:assessmentId/publish', authenticate, allowRoles(...authorRoles), async (req, res, next) => {
  try {
    const assessmentId = idParam(req.params.assessmentId);
    const assessment = assessmentId ? await prisma.assessment.findUnique({ where: { id: assessmentId }, select: { id: true, courseId: true, isPublished: true, questions: { select: { id: true, points: true } } } }) : null;
    if (!assessment || !(await canManageCourse(assessment.courseId, req.auth!.userId, req.auth!.role))) return res.status(404).json({ error: { code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found or you do not have access.' } });
    if (assessment.isPublished) return res.json({ data: { id: assessment.id, isPublished: true }, replayed: true });
    if (assessment.questions.length < 1 || assessment.questions.reduce((sum, question) => sum + question.points, 0) <= 0) return res.status(409).json({ error: { code: 'QUESTIONS_REQUIRED', message: 'Add at least one valid question before publishing.' } });
    const published = await prisma.$transaction(async (tx) => {
      const updated = await tx.assessment.update({ where: { id: assessment.id }, data: { isPublished: true }, select: { id: true, isPublished: true } });
      await tx.auditLog.create({ data: { actorId: req.auth!.userId, action: 'ASSESSMENT_PUBLISHED', entityType: 'Assessment', entityId: assessment.id, requestId: req.requestId } });
      return updated;
    });
    return res.json({ data: published });
  } catch (error) { return next(error); }
});

// Published assessments are immutable. Authors create a new draft version to change content.
assessmentsRouter.post('/:assessmentId/versions', authenticate, allowRoles(...authorRoles), async (req, res, next) => {
  try {
    const assessmentId = idParam(req.params.assessmentId);
    const source = assessmentId ? await prisma.assessment.findUnique({ where: { id: assessmentId }, include: { questions: { orderBy: { position: 'asc' } } } }) : null;
    if (!source || !(await canManageCourse(source.courseId, req.auth!.userId, req.auth!.role))) return res.status(404).json({ error: { code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found or you do not have access.' } });
    const version = await prisma.assessment.aggregate({ where: { courseId: source.courseId, title: source.title }, _max: { version: true } });
    const nextVersion = (version._max.version ?? source.version) + 1;
    const created = await prisma.$transaction(async (tx) => {
      const draft = await tx.assessment.create({ data: {
        courseId: source.courseId, title: source.title, instructions: source.instructions, type: source.type,
        version: nextVersion, passingPercent: source.passingPercent, maxAttempts: source.maxAttempts,
        timeLimitMinutes: source.timeLimitMinutes, availableFrom: source.availableFrom, dueAt: source.dueAt,
        questions: { create: source.questions.map((question) => ({ prompt: question.prompt, options: question.options ?? Prisma.JsonNull, correctAnswer: question.correctAnswer ?? Prisma.JsonNull, explanation: question.explanation, points: question.points, position: question.position })) },
      }, select: { id: true, title: true, version: true, isPublished: true } });
      await tx.auditLog.create({ data: { actorId: req.auth!.userId, action: 'ASSESSMENT_VERSION_CREATED', entityType: 'Assessment', entityId: draft.id, requestId: req.requestId, metadata: { sourceAssessmentId: source.id, version: nextVersion } } });
      return draft;
    });
    return res.status(201).json({ data: created });
  } catch (error) { return next(error); }
});

// Learner listing never exposes correctAnswer or explanation before submission.
assessmentsRouter.get('/courses/:courseId/mine', authenticate, allowRoles(...learnerRoles), async (req, res, next) => {
  try {
    const courseId = idParam(req.params.courseId);
    if (!courseId) return res.status(400).json({ error: { code: 'COURSE_ID_REQUIRED', message: 'A course ID is required.' } });
    const enrollment = await prisma.enrollment.findUnique({ where: { learnerId_courseId: { learnerId: req.auth!.userId, courseId } }, select: { id: true, status: true } });
    if (!enrollment || enrollment.status === 'CANCELLED') return res.status(403).json({ error: { code: 'ENROLLMENT_REQUIRED', message: 'Enroll in this course to access assessments.' } });
    const rows = await prisma.assessment.findMany({ where: { courseId, isPublished: true }, orderBy: { createdAt: 'asc' }, select: {
      id: true, title: true, instructions: true, type: true, passingPercent: true, maxAttempts: true, timeLimitMinutes: true, availableFrom: true, dueAt: true,
      questions: { orderBy: { position: 'asc' }, select: { id: true, prompt: true, options: true, points: true, position: true } },
      attempts: { where: { learnerId: req.auth!.userId }, orderBy: { attemptNumber: 'desc' }, take: 1, select: { id: true, attemptNumber: true, status: true, score: true, maxScore: true, passed: true, submittedAt: true } },
    } });
    return res.json({ data: rows.map((row) => ({ ...row, latestAttempt: row.attempts[0] ?? null, attempts: undefined })) });
  } catch (error) { return next(error); }
});

assessmentsRouter.post('/:assessmentId/attempts', authenticate, allowRoles(...learnerRoles), async (req, res, next) => {
  try {
    const assessmentId = idParam(req.params.assessmentId);
    const input = startSchema.parse(req.body);
    if (!assessmentId) return res.status(400).json({ error: { code: 'ASSESSMENT_ID_REQUIRED', message: 'An assessment ID is required.' } });
    const learnerId = req.auth!.userId;
    const existingKey = await prisma.assessmentAttempt.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true, assessmentId: true, learnerId: true, attemptNumber: true, status: true, startedAt: true } });
    if (existingKey) {
      if (!isSameAssessmentAttemptReplay(existingKey, assessmentId, learnerId)) return res.status(409).json({ error: { code: 'IDEMPOTENCY_KEY_CONFLICT', message: 'This attempt key has already been used.' } });
      return res.json({ data: existingKey, replayed: true });
    }
    const result = await withSerializableRetry(() => prisma.$transaction(async (tx) => {
      const assessment = await tx.assessment.findFirst({ where: { id: assessmentId, isPublished: true }, select: { id: true, courseId: true, maxAttempts: true, availableFrom: true, dueAt: true, questions: { select: { id: true } } } });
      if (!assessment) return { kind: 'NOT_FOUND' as const };
      const now = new Date();
      if (assessment.availableFrom && now < assessment.availableFrom) return { kind: 'NOT_OPEN' as const };
      if (assessment.dueAt && now > assessment.dueAt) return { kind: 'CLOSED' as const };
      const enrollment = await tx.enrollment.findUnique({ where: { learnerId_courseId: { learnerId, courseId: assessment.courseId } }, select: { id: true, status: true } });
      if (!enrollment || enrollment.status === 'CANCELLED') return { kind: 'NOT_ENROLLED' as const };
      const count = await tx.assessmentAttempt.count({ where: { assessmentId, learnerId } });
      if (count >= assessment.maxAttempts) return { kind: 'MAX_ATTEMPTS' as const };
      if (!assessment.questions.length) return { kind: 'NO_QUESTIONS' as const };
      const attempt = await tx.assessmentAttempt.create({ data: { assessmentId, enrollmentId: enrollment.id, learnerId, attemptNumber: count + 1, idempotencyKey: input.idempotencyKey }, select: { id: true, assessmentId: true, attemptNumber: true, status: true, startedAt: true } });
      await tx.auditLog.create({ data: { actorId: learnerId, action: 'ASSESSMENT_ATTEMPT_STARTED', entityType: 'AssessmentAttempt', entityId: attempt.id, requestId: req.requestId } });
      return { kind: 'STARTED' as const, attempt };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
    if (result.kind === 'NOT_FOUND') return res.status(404).json({ error: { code: 'ASSESSMENT_NOT_FOUND', message: 'Assessment not found or not published.' } });
    if (result.kind === 'NOT_OPEN') return res.status(409).json({ error: { code: 'ASSESSMENT_NOT_OPEN', message: 'This assessment is not available yet.' } });
    if (result.kind === 'CLOSED') return res.status(409).json({ error: { code: 'ASSESSMENT_CLOSED', message: 'The assessment deadline has passed.' } });
    if (result.kind === 'NOT_ENROLLED') return res.status(403).json({ error: { code: 'ENROLLMENT_REQUIRED', message: 'An active enrollment is required.' } });
    if (result.kind === 'MAX_ATTEMPTS') return res.status(409).json({ error: { code: 'MAX_ATTEMPTS_REACHED', message: 'You have used all available attempts.' } });
    if (result.kind === 'NO_QUESTIONS') return res.status(409).json({ error: { code: 'QUESTIONS_REQUIRED', message: 'This assessment has no questions.' } });
    return res.status(201).json({ data: result.attempt });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const key = typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : '';
      if (key) {
        const existing = await prisma.assessmentAttempt.findUnique({ where: { idempotencyKey: key }, select: { id: true, assessmentId: true, learnerId: true, attemptNumber: true, status: true, startedAt: true } });
        if (existing && isSameAssessmentAttemptReplay(existing, idParam(req.params.assessmentId) || '', req.auth!.userId)) return res.json({ data: existing, replayed: true });
        if (existing) return res.status(409).json({ error: { code: 'IDEMPOTENCY_KEY_CONFLICT', message: 'This attempt key has already been used.' } });
      }
    }
    return next(error);
  }
});

assessmentsRouter.post('/attempts/:attemptId/submit', authenticate, allowRoles(...learnerRoles), async (req, res, next) => {
  try {
    const attemptId = idParam(req.params.attemptId);
    const input = submitSchema.parse(req.body);
    if (!attemptId) return res.status(400).json({ error: { code: 'ATTEMPT_ID_REQUIRED', message: 'An attempt ID is required.' } });
    const learnerId = req.auth!.userId;
    const result = await withSerializableRetry(() => prisma.$transaction(async (tx) => {
      const attempt = await tx.assessmentAttempt.findFirst({ where: { id: attemptId, learnerId }, include: { assessment: { include: { questions: { orderBy: { position: 'asc' } } } } } });
      if (!attempt) return { kind: 'NOT_FOUND' as const };
      if (attempt.status !== 'IN_PROGRESS') return { kind: 'ALREADY_SUBMITTED' as const, attempt };
      const now = new Date();
      if (attempt.assessment.timeLimitMinutes && now.getTime() > attempt.startedAt.getTime() + attempt.assessment.timeLimitMinutes * 60000) {
        const expired = await tx.assessmentAttempt.update({ where: { id: attempt.id }, data: { status: 'EXPIRED', submittedAt: now }, select: { id: true, status: true } });
        return { kind: 'EXPIRED' as const, attempt: expired };
      }
      if (attempt.assessment.dueAt && now > attempt.assessment.dueAt) {
        const expired = await tx.assessmentAttempt.update({ where: { id: attempt.id }, data: { status: 'EXPIRED', submittedAt: now }, select: { id: true, status: true } });
        return { kind: 'EXPIRED' as const, attempt: expired };
      }
      const ids = new Set(attempt.assessment.questions.map((question) => question.id));
      if (input.answers.some((answer) => !ids.has(answer.questionId)) || new Set(input.answers.map((answer) => answer.questionId)).size !== input.answers.length) return { kind: 'INVALID_ANSWERS' as const };
      const answerById = new Map(input.answers.map((answer) => [answer.questionId, answer.answer]));
      const gradingRows = attempt.assessment.questions.map((question) => ({
        questionId: question.id, answer: answerById.get(question.id) ?? '', correctAnswer: question.correctAnswer,
        points: question.points, explanation: question.explanation,
      }));
      const scoreData = calculateAssessmentScore(gradingRows);
      await tx.assessmentAnswer.createMany({ data: gradingRows.map((row) => ({
        attemptId: attempt.id, questionId: row.questionId,
        answer: (row.answer as Prisma.InputJsonValue),
        isCorrect: isAnswerCorrect(row.answer, row.correctAnswer),
        awardedPoints: isAnswerCorrect(row.answer, row.correctAnswer) ? row.points : 0,
      })) });
      const updated = await tx.assessmentAttempt.update({ where: { id: attempt.id }, data: {
        status: 'GRADED', submittedAt: now, score: scoreData.score, maxScore: scoreData.maxScore,
        passed: scoreData.percent >= attempt.assessment.passingPercent,
      }, select: { id: true, status: true, attemptNumber: true, score: true, maxScore: true, passed: true, submittedAt: true } });
      await tx.auditLog.create({ data: { actorId: learnerId, action: 'ASSESSMENT_ATTEMPT_GRADED', entityType: 'AssessmentAttempt', entityId: attempt.id, requestId: req.requestId } });
      return { kind: 'GRADED' as const, attempt: updated, answers: gradingRows.map((row) => ({ questionId: row.questionId, isCorrect: isAnswerCorrect(row.answer, row.correctAnswer), awardedPoints: isAnswerCorrect(row.answer, row.correctAnswer) ? row.points : 0, explanation: row.explanation })) };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));
    if (result.kind === 'NOT_FOUND') return res.status(404).json({ error: { code: 'ATTEMPT_NOT_FOUND', message: 'Attempt not found.' } });
    if (result.kind === 'ALREADY_SUBMITTED') return res.status(409).json({ error: { code: 'ATTEMPT_ALREADY_SUBMITTED', message: 'This attempt has already been submitted.' } });
    if (result.kind === 'EXPIRED') return res.status(409).json({ error: { code: 'ATTEMPT_EXPIRED', message: 'The assessment time limit or deadline has passed.', data: result.attempt } });
    if (result.kind === 'INVALID_ANSWERS') return res.status(400).json({ error: { code: 'INVALID_ANSWERS', message: 'Answers must reference unique questions from this assessment.' } });
    return res.json({ data: result.attempt, answers: result.answers });
  } catch (error) { return next(error); }
});

assessmentsRouter.get('/attempts/:attemptId', authenticate, allowRoles(...learnerRoles), async (req, res, next) => {
  try {
    const attemptId = idParam(req.params.attemptId);
    const attempt = attemptId ? await prisma.assessmentAttempt.findFirst({ where: { id: attemptId, learnerId: req.auth!.userId }, select: {
      id: true, status: true, attemptNumber: true, startedAt: true, submittedAt: true, score: true, maxScore: true, passed: true,
      assessment: { select: { title: true, passingPercent: true } },
      answers: { select: { questionId: true, answer: true, isCorrect: true, awardedPoints: true, question: { select: { prompt: true, options: true, points: true, explanation: true } } } },
    } }) : null;
    if (!attempt) return res.status(404).json({ error: { code: 'ATTEMPT_NOT_FOUND', message: 'Attempt not found.' } });
    if (attempt.status === 'IN_PROGRESS') return res.json({ data: { ...attempt, answers: [] } });
    return res.json({ data: attempt });
  } catch (error) { return next(error); }
});
