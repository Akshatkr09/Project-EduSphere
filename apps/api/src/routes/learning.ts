import { Router } from 'express';
import { z } from 'zod';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma';
import { authenticate, allowRoles } from '../middleware/auth';

export const learningRouter = Router();
const enrollmentSchema = z.object({ courseId: z.string().min(1).max(40) });
const progressSchema = z.object({ lessonId: z.string().min(1).max(40), lastPositionSeconds: z.number().int().min(0).max(86400).default(0), completed: z.boolean().default(false) });

learningRouter.post('/enrollments', authenticate, allowRoles('LEARNER'), async (req, res, next) => {
  try {
    const { courseId } = enrollmentSchema.parse(req.body);
    const course = await prisma.course.findFirst({ where: { id: courseId, status: 'PUBLISHED' }, select: { id: true } });
    if (!course) return res.status(404).json({ error: { code: 'COURSE_NOT_FOUND', message: 'This course is not available for enrollment.' } });
    const uniqueKey = { learnerId_courseId: { learnerId: req.auth!.userId, courseId } };
    const existing = await prisma.enrollment.findUnique({ where: uniqueKey, select: { id: true } });
    const enrollment = await prisma.enrollment.upsert({
      where: uniqueKey,
      update: {},
      create: { learnerId: req.auth!.userId, courseId },
    });
    res.status(existing ? 200 : 201).json({ data: enrollment, alreadyEnrolled: Boolean(existing) });
  } catch (error) { next(error); }
});

learningRouter.get('/enrollments/me', authenticate, allowRoles('LEARNER'), async (req, res, next) => {
  try {
    const enrollments = await prisma.enrollment.findMany({ where: { learnerId: req.auth!.userId }, orderBy: { enrolledAt: 'desc' }, include: { course: { select: { id: true, slug: true, title: true, shortDescription: true, thumbnailUrl: true, estimatedMinutes: true, instructor: { select: { fullName: true } }, topics: { select: { lessons: { where: { isPublished: true }, select: { id: true } } } } } }, progress: { where: { completedAt: { not: null } }, select: { lessonId: true } } } });
    const data = enrollments.map((item) => {
      const totalLessons = item.course.topics.reduce((sum, topic) => sum + topic.lessons.length, 0);
      const completedLessons = item.progress.length;
      return { id: item.id, status: item.status, enrolledAt: item.enrolledAt, course: item.course, totalLessons, completedLessons, progressPercent: totalLessons ? Math.round(completedLessons / totalLessons * 100) : 0 };
    });
    res.json({ data });
  } catch (error) { next(error); }
});

learningRouter.post('/progress', authenticate, allowRoles('LEARNER'), async (req, res, next) => {
  try {
    const input = progressSchema.parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const lesson = await tx.lesson.findFirst({ where: { id: input.lessonId, isPublished: true }, include: { topic: { include: { course: { select: { id: true } } } } } });
      if (!lesson) throw Object.assign(new Error('Lesson not found.'), { statusCode: 404, code: 'LESSON_NOT_FOUND' });
      const enrollment = await tx.enrollment.findUnique({ where: { learnerId_courseId: { learnerId: req.auth!.userId, courseId: lesson.topic.course.id } } });
      if (!enrollment || enrollment.status !== 'ACTIVE') throw Object.assign(new Error('Enroll in this course before recording progress.'), { statusCode: 403, code: 'ENROLLMENT_REQUIRED' });
      const lessons = await tx.lesson.findMany({ where: { topic: { courseId: lesson.topic.course.id }, isPublished: true }, orderBy: [{ topic: { position: 'asc' } }, { position: 'asc' }], select: { id: true } });
      const currentIndex = lessons.findIndex((item) => item.id === lesson.id);
      if (currentIndex > 0) {
        const previousIds = lessons.slice(0, currentIndex).map((item) => item.id);
        const completed = await tx.lessonProgress.count({ where: { enrollmentId: enrollment.id, lessonId: { in: previousIds }, completedAt: { not: null } } });
        if (completed !== previousIds.length) throw Object.assign(new Error('Complete earlier lessons before progressing.'), { statusCode: 409, code: 'PREREQUISITE_INCOMPLETE' });
      }
      const progress = await tx.lessonProgress.upsert({ where: { enrollmentId_lessonId: { enrollmentId: enrollment.id, lessonId: lesson.id } }, create: { enrollmentId: enrollment.id, lessonId: lesson.id, lastPositionSeconds: input.lastPositionSeconds, completedAt: input.completed ? new Date() : null }, update: { lastPositionSeconds: input.lastPositionSeconds, ...(input.completed ? { completedAt: new Date() } : {}) } });
      await tx.enrollment.update({ where: { id: enrollment.id }, data: { lastAccessedAt: new Date() } });
      const completedCount = await tx.lessonProgress.count({ where: { enrollmentId: enrollment.id, completedAt: { not: null } } });
      if (lessons.length > 0 && completedCount === lessons.length) await tx.enrollment.update({ where: { id: enrollment.id }, data: { status: 'COMPLETED', completedAt: new Date() } });
      return { progress, completedCount, totalLessons: lessons.length };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    res.json({ data: result });
  } catch (error) {
    const candidate = error as Error & { statusCode?: number; code?: string };
    if (candidate.statusCode) return res.status(candidate.statusCode).json({ error: { code: candidate.code, message: candidate.message }, requestId: req.requestId });
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') return res.status(409).json({ error: { code: 'CONCURRENT_UPDATE', message: 'Progress changed at the same time. Please retry the action.' }, requestId: req.requestId });
    next(error);
  }
});
