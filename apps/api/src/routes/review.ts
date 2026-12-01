import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, allowRoles } from '../middleware/auth';

export const reviewRouter = Router();
reviewRouter.use(authenticate, allowRoles('ASSESSOR', 'ADMIN'));

reviewRouter.get('/queue', async (_req, res, next) => {
  try {
    const submissions = await prisma.assignmentSubmission.findMany({
      where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'RETURNED'] } },
      orderBy: { submittedAt: 'asc' },
      select: {
        id: true,
        content: true,
        fileUrl: true,
        status: true,
        submittedAt: true,
        learner: { select: { id: true, fullName: true, email: true } },
        assignment: {
          select: {
            id: true,
            title: true,
            instructions: true,
            maxPoints: true,
            course: { select: { id: true, title: true } },
            rubric: {
              select: {
                id: true,
                title: true,
                criteria: {
                  orderBy: { position: 'asc' },
                  select: { id: true, title: true, description: true, maxPoints: true, position: true },
                },
              },
            },
          },
        },
      },
    });
    res.json({ data: submissions, pagination: { total: submissions.length } });
  } catch (error) {
    next(error);
  }
});

// Completed reviews are separate from the pending queue so assessors can verify past work.
reviewRouter.get('/history', async (req, res, next) => {
  try {
    const limitValue = Number(req.query.limit ?? 25);
    const limit = Number.isFinite(limitValue) ? Math.min(100, Math.max(1, Math.floor(limitValue))) : 25;
    const submissions = await prisma.assignmentSubmission.findMany({
      where: { status: 'GRADED' },
      orderBy: { gradedAt: 'desc' },
      take: limit,
      select: {
        id: true, status: true, submittedAt: true, gradedAt: true, totalPoints: true, feedback: true,
        learner: { select: { id: true, fullName: true, email: true } },
        assignment: { select: { id: true, title: true, maxPoints: true, course: { select: { id: true, title: true } } } },
      },
    });
    const gradedToday = await prisma.assignmentSubmission.count({
      where: { status: 'GRADED', gradedAt: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } },
    });
    res.json({ data: submissions, summary: { gradedToday }, pagination: { total: submissions.length, limit } });
  } catch (error) { next(error); }
});

const gradeSchema = z.object({
  feedback: z.string().trim().max(5000).optional().default(''),
  scores: z.array(z.object({
    criterionId: z.string().min(1),
    points: z.number().finite().min(0),
    feedback: z.string().trim().max(2000).optional().default(''),
  })).min(1).max(100),
});

reviewRouter.post('/submissions/:submissionId/grade', async (req, res, next) => {
  try {
    const submissionId = Array.isArray(req.params.submissionId)
      ? req.params.submissionId[0]
      : req.params.submissionId;
    if (!submissionId) {
      return res.status(400).json({ error: { code: 'INVALID_SUBMISSION_ID', message: 'A submission ID is required.' } });
    }

    const input = gradeSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const submission = await tx.assignmentSubmission.findUnique({
        where: { id: submissionId },
        select: {
          id: true,
          status: true,
          learner: { select: { id: true } },
          assignment: {
            select: {
              title: true,
              maxPoints: true,
              rubric: { select: { criteria: { select: { id: true, maxPoints: true } } } },
            },
          },
        },
      });

      if (!submission) return { kind: 'NOT_FOUND' as const };
      if (submission.status === 'GRADED') return { kind: 'ALREADY_GRADED' as const };
      const criteria = submission.assignment.rubric?.criteria ?? [];
      if (!criteria.length) return { kind: 'NO_RUBRIC' as const };
      if (input.scores.length !== criteria.length) return { kind: 'INCOMPLETE_RUBRIC' as const };

      const criterionMap = new Map(criteria.map((criterion) => [criterion.id, criterion]));
      const seen = new Set<string>();
      let totalPoints = 0;
      for (const score of input.scores) {
        const criterion = criterionMap.get(score.criterionId);
        if (!criterion || seen.has(score.criterionId) || score.points > criterion.maxPoints) {
          return { kind: 'INVALID_SCORE' as const };
        }
        seen.add(score.criterionId);
        totalPoints += score.points;
      }
      if (seen.size !== criteria.length) return { kind: 'INCOMPLETE_RUBRIC' as const };
      if (totalPoints > submission.assignment.maxPoints) return { kind: 'INVALID_SCORE' as const };

      // Conditional state transition is the grading lock. Only one assessor can claim
      // a pending/returned submission; the transaction rolls this change back on failure.
      const claim = await tx.assignmentSubmission.updateMany({
        where: { id: submissionId, status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'RETURNED'] } },
        data: { status: 'GRADED' },
      });
      if (claim.count !== 1) return { kind: 'ALREADY_GRADED' as const };

      for (const score of input.scores) {
        await tx.rubricScore.upsert({
          where: { submissionId_criterionId: { submissionId, criterionId: score.criterionId } },
          create: {
            submissionId,
            criterionId: score.criterionId,
            assessorId: req.auth!.userId,
            points: score.points,
            feedback: score.feedback || null,
          },
          update: { assessorId: req.auth!.userId, points: score.points, feedback: score.feedback || null },
        });
      }

      const updated = await tx.assignmentSubmission.update({
        where: { id: submissionId },
        data: {
          status: 'GRADED',
          totalPoints,
          feedback: input.feedback || null,
          gradedAt: new Date(),
        },
        select: { id: true, status: true, totalPoints: true, feedback: true, gradedAt: true },
      });
      await tx.notification.create({ data: { userId: submission.learner.id, type: 'GRADE', title: 'Assignment graded', message: `Your submission for ${submission.assignment.title} has been graded.` } });
      await tx.auditLog.create({
        data: {
          actorId: req.auth!.userId,
          action: 'ASSIGNMENT_SUBMISSION_GRADED',
          entityType: 'AssignmentSubmission',
          entityId: submissionId,
          requestId: req.requestId,
        },
      });
      return { kind: 'GRADED' as const, submission: updated };
    });

    if (result.kind === 'NOT_FOUND') return res.status(404).json({ error: { code: 'SUBMISSION_NOT_FOUND', message: 'Submission not found.' } });
    if (result.kind === 'ALREADY_GRADED') return res.status(409).json({ error: { code: 'ALREADY_GRADED', message: 'This submission has already been graded.' } });
    if (result.kind === 'NO_RUBRIC') return res.status(409).json({ error: { code: 'RUBRIC_REQUIRED', message: 'This assignment needs a rubric before it can be graded.' } });
    if (result.kind === 'INCOMPLETE_RUBRIC') return res.status(400).json({ error: { code: 'INCOMPLETE_RUBRIC', message: 'Provide a score for every rubric criterion.' } });
    if (result.kind === 'INVALID_SCORE') return res.status(400).json({ error: { code: 'INVALID_SCORE', message: 'Scores must be unique, valid rubric criteria and within each criterion maximum.' } });
    return res.json({ data: result.submission });
  } catch (error) {
    next(error);
  }
});
