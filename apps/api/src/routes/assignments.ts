import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, allowRoles } from '../middleware/auth';

export const assignmentsRouter = Router();

const createSchema = z.object({
  title: z.string().trim().min(3).max(160),
  instructions: z.string().trim().min(10).max(12000),
  maxPoints: z.number().int().min(1).max(10000).default(100),
  dueAt: z.string().datetime().nullable().optional(),
  allowLate: z.boolean().default(false),
  rubric: z.object({
    title: z.string().trim().min(2).max(120).default('Assessment rubric'),
    criteria: z.array(z.object({
      title: z.string().trim().min(2).max(120),
      description: z.string().trim().max(1000).optional().default(''),
      maxPoints: z.number().int().min(1).max(10000),
    })).min(1).max(20),
  }),
});

const submissionSchema = z.object({
  content: z.string().trim().max(30000).optional().default(''),
  fileUrl: z.string().url().optional().or(z.literal('')).default(''),
  idempotencyKey: z.string().trim().min(8).max(120),
}).refine((value) => value.content.length > 0 || value.fileUrl.length > 0, {
  message: 'Add written work or a valid file URL.',
});

function routeId(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function isSameSubmissionReplay(
  existing: { learnerId: string; assignmentId: string },
  learnerId: string,
  assignmentId: string,
) {
  return existing.learnerId === learnerId && existing.assignmentId === assignmentId;
}

async function canManageCourse(courseId: string, userId: string, role: string) {
  return prisma.course.findFirst({
    where: { id: courseId, ...(role === 'ADMIN' ? {} : { OR: [{ instructorId: userId }, { authorId: userId }] }) },
    select: { id: true },
  });
}

// In a serializable transaction, concurrent "check then insert" submissions cannot both commit.
// PostgreSQL may abort one transaction with P2034; retry the whole operation a small bounded number of times.
async function withSerializableRetry<T>(work: () => Promise<T>, attempts = 3): Promise<T> {
  for (let attempt = 1; ; attempt += 1) {
    try { return await work(); }
    catch (error) {
      const retryable = error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034';
      if (!retryable || attempt >= attempts) throw error;
    }
  }
}

assignmentsRouter.post('/courses/:courseId', authenticate, allowRoles('INSTRUCTOR', 'COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const courseId = routeId(req.params.courseId);
    if (!courseId) return res.status(400).json({ error: { code: 'COURSE_ID_REQUIRED', message: 'A course ID is required.' } });
    if (!(await canManageCourse(courseId, req.auth!.userId, req.auth!.role))) {
      return res.status(404).json({ error: { code: 'COURSE_NOT_FOUND', message: 'Course not found or you do not have access.' } });
    }
    const input = createSchema.parse(req.body);
    const rubricTotal = input.rubric.criteria.reduce((sum, item) => sum + item.maxPoints, 0);
    if (rubricTotal !== input.maxPoints) {
      return res.status(400).json({ error: { code: 'RUBRIC_TOTAL_MISMATCH', message: 'Rubric criterion points must add up to the assignment maximum.' } });
    }
    const assignment = await prisma.$transaction(async (tx) => {
      const created = await tx.assignment.create({
        data: {
          courseId, title: input.title, instructions: input.instructions, maxPoints: input.maxPoints,
          dueAt: input.dueAt ? new Date(input.dueAt) : null, allowLate: input.allowLate,
          rubric: { create: { title: input.rubric.title, criteria: { create: input.rubric.criteria.map((criterion, position) => ({ ...criterion, position, description: criterion.description || null })) } } },
        },
        include: { rubric: { include: { criteria: { orderBy: { position: 'asc' } } } } },
      });
      await tx.auditLog.create({ data: { actorId: req.auth!.userId, action: 'ASSIGNMENT_CREATED', entityType: 'Assignment', entityId: created.id, requestId: req.requestId } });
      return created;
    });
    res.status(201).json({ data: assignment });
  } catch (error) { next(error); }
});

assignmentsRouter.patch('/:assignmentId/publish', authenticate, allowRoles('INSTRUCTOR', 'COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const assignmentId = routeId(req.params.assignmentId);
    if (!assignmentId) return res.status(400).json({ error: { code: 'ASSIGNMENT_ID_REQUIRED', message: 'An assignment ID is required.' } });
    const assignment = await prisma.assignment.findUnique({ where: { id: assignmentId }, select: { id: true, courseId: true, isPublished: true, rubric: { select: { criteria: { select: { id: true } } } } } });
    if (!assignment || !(await canManageCourse(assignment.courseId, req.auth!.userId, req.auth!.role))) return res.status(404).json({ error: { code: 'ASSIGNMENT_NOT_FOUND', message: 'Assignment not found or you do not have access.' } });
    if (!assignment.rubric?.criteria.length) return res.status(409).json({ error: { code: 'RUBRIC_REQUIRED', message: 'Add at least one rubric criterion before publishing.' } });
    if (assignment.isPublished) return res.json({ data: { id: assignment.id, isPublished: true }, replayed: true });
    const updated = await prisma.assignment.update({ where: { id: assignmentId }, data: { isPublished: true }, select: { id: true, isPublished: true } });
    await prisma.auditLog.create({ data: { actorId: req.auth!.userId, action: 'ASSIGNMENT_PUBLISHED', entityType: 'Assignment', entityId: assignmentId, requestId: req.requestId } });
    res.json({ data: updated });
  } catch (error) { next(error); }
});

assignmentsRouter.get('/courses/:courseId/mine', authenticate, allowRoles('LEARNER'), async (req, res, next) => {
  try {
    const courseId = routeId(req.params.courseId);
    if (!courseId) return res.status(400).json({ error: { code: 'COURSE_ID_REQUIRED', message: 'A course ID is required.' } });
    const enrollment = await prisma.enrollment.findUnique({ where: { learnerId_courseId: { learnerId: req.auth!.userId, courseId } }, select: { id: true, status: true } });
    if (!enrollment || enrollment.status === 'CANCELLED') return res.status(403).json({ error: { code: 'ENROLLMENT_REQUIRED', message: 'Enroll in this course to access its assignments.' } });
    const assignments = await prisma.assignment.findMany({
      where: { courseId, isPublished: true }, orderBy: [{ dueAt: 'asc' }, { createdAt: 'asc' }],
      select: {
        id: true, title: true, instructions: true, maxPoints: true, dueAt: true, allowLate: true,
        rubric: { select: { title: true, criteria: { orderBy: { position: 'asc' }, select: { id: true, title: true, description: true, maxPoints: true, position: true } } } },
        submissions: { where: { learnerId: req.auth!.userId }, orderBy: { submittedAt: 'desc' }, take: 1,
          select: { id: true, status: true, submittedAt: true, totalPoints: true, feedback: true, gradedAt: true,
            scores: { select: { points: true, feedback: true, criterion: { select: { id: true, title: true, maxPoints: true } } } } } },
      },
    });
    res.json({ data: assignments.map((item) => ({ ...item, latestSubmission: item.submissions[0] ?? null, submissions: undefined })) });
  } catch (error) { next(error); }
});

assignmentsRouter.post('/:assignmentId/submissions', authenticate, allowRoles('LEARNER'), async (req, res, next) => {
  try {
    const assignmentId = routeId(req.params.assignmentId);
    if (!assignmentId) return res.status(400).json({ error: { code: 'ASSIGNMENT_ID_REQUIRED', message: 'An assignment ID is required.' } });
    const input = submissionSchema.parse(req.body);
    const learnerId = req.auth!.userId;

    const result = await withSerializableRetry(() => prisma.$transaction(async (tx) => {
      // Idempotency keys are globally unique. A replay is valid only for the same learner AND assignment.
      const existingKey = await tx.assignmentSubmission.findUnique({ where: { idempotencyKey: input.idempotencyKey }, select: { id: true, learnerId: true, assignmentId: true, status: true, submittedAt: true } });
      if (existingKey) {
        if (!isSameSubmissionReplay(existingKey, learnerId, assignmentId)) return { kind: 'KEY_CONFLICT' as const };
        return { kind: 'REPLAY' as const, submission: existingKey };
      }

      const assignment = await tx.assignment.findFirst({ where: { id: assignmentId, isPublished: true }, select: { id: true, courseId: true, dueAt: true, allowLate: true } });
      if (!assignment) return { kind: 'ASSIGNMENT_NOT_FOUND' as const };
      const enrollment = await tx.enrollment.findUnique({ where: { learnerId_courseId: { learnerId, courseId: assignment.courseId } }, select: { id: true, status: true } });
      if (!enrollment || enrollment.status === 'CANCELLED') return { kind: 'ENROLLMENT_REQUIRED' as const };
      if (assignment.dueAt && assignment.dueAt < new Date() && !assignment.allowLate) return { kind: 'DEADLINE_PASSED' as const };

      const prior = await tx.assignmentSubmission.findFirst({ where: { assignmentId, learnerId }, select: { id: true } });
      if (prior) return { kind: 'ALREADY_SUBMITTED' as const };

      const submission = await tx.assignmentSubmission.create({
        data: { assignmentId, enrollmentId: enrollment.id, learnerId, content: input.content || null, fileUrl: input.fileUrl || null, idempotencyKey: input.idempotencyKey },
        select: { id: true, status: true, submittedAt: true },
      });
      await tx.auditLog.create({ data: { actorId: learnerId, action: 'ASSIGNMENT_SUBMITTED', entityType: 'AssignmentSubmission', entityId: submission.id, requestId: req.requestId } });
      return { kind: 'CREATED' as const, submission };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }));

    if (result.kind === 'KEY_CONFLICT') return res.status(409).json({ error: { code: 'IDEMPOTENCY_KEY_CONFLICT', message: 'This submission key has already been used for another learner or assignment.' } });
    if (result.kind === 'ASSIGNMENT_NOT_FOUND') return res.status(404).json({ error: { code: 'ASSIGNMENT_NOT_FOUND', message: 'Assignment not found or not published.' } });
    if (result.kind === 'ENROLLMENT_REQUIRED') return res.status(403).json({ error: { code: 'ENROLLMENT_REQUIRED', message: 'An active course enrollment is required.' } });
    if (result.kind === 'DEADLINE_PASSED') return res.status(409).json({ error: { code: 'DEADLINE_PASSED', message: 'Late submissions are not accepted for this assignment.' } });
    if (result.kind === 'ALREADY_SUBMITTED') return res.status(409).json({ error: { code: 'ALREADY_SUBMITTED', message: 'A submission already exists for this assignment.' } });
    return res.status(result.kind === 'REPLAY' ? 200 : 201).json({ data: result.submission, ...(result.kind === 'REPLAY' ? { replayed: true } : {}) });
  } catch (error) {
    // A unique-key race can occur even with serializable isolation. Resolve it as a safe replay/conflict.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      try {
        const rawKey = (req.body as { idempotencyKey?: unknown } | undefined)?.idempotencyKey;
        if (typeof rawKey === 'string' && rawKey.length >= 8 && rawKey.length <= 120) {
          const existing = await prisma.assignmentSubmission.findUnique({ where: { idempotencyKey: rawKey }, select: { id: true, learnerId: true, assignmentId: true, status: true, submittedAt: true } });
          if (existing && isSameSubmissionReplay(existing, req.auth!.userId, routeId(req.params.assignmentId) || '')) return res.status(200).json({ data: existing, replayed: true });
          if (existing) return res.status(409).json({ error: { code: 'IDEMPOTENCY_KEY_CONFLICT', message: 'This submission key has already been used.' } });
        }
      } catch { /* preserve the original Prisma error for the common handler */ }
    }
    next(error);
  }
});

assignmentsRouter.get('/submissions/mine', authenticate, allowRoles('LEARNER'), async (req, res, next) => {
  try {
    const data = await prisma.assignmentSubmission.findMany({ where: { learnerId: req.auth!.userId }, orderBy: { submittedAt: 'desc' }, select: { id: true, status: true, submittedAt: true, gradedAt: true, totalPoints: true, feedback: true, assignment: { select: { id: true, title: true, maxPoints: true, course: { select: { title: true } } } }, scores: { select: { points: true, feedback: true, criterion: { select: { title: true, maxPoints: true } } } } } });
    res.json({ data });
  } catch (error) { next(error); }
});
