import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, allowRoles } from '../middleware/auth';

export const authoringRouter = Router();
const authorRoles = ['INSTRUCTOR', 'COURSE_AUTHOR', 'ADMIN'] as const;
const topicSchema = z.object({ title: z.string().trim().min(2).max(120), description: z.string().trim().max(2000).optional().default('') });
const lessonSchema = z.object({ title: z.string().trim().min(2).max(160), summary: z.string().trim().max(500).optional().default(''), content: z.string().trim().min(10).max(30000), type: z.enum(['ARTICLE','VIDEO','FILE']).default('ARTICLE'), mediaUrl: z.string().url().optional().or(z.literal('')), durationMinutes: z.number().int().min(1).max(1440).default(5), isPreview: z.boolean().default(false) }).superRefine((value, context) => { if (value.type !== 'ARTICLE' && !value.mediaUrl) context.addIssue({ code: 'custom', path: ['mediaUrl'], message: 'A valid media URL is required for video and file lessons.' }); });

async function canManage(courseId: string, userId: string, role: string) {
  const course = await prisma.course.findUnique({ where: { id: courseId }, select: { id: true, instructorId: true, authorId: true, status: true } });
  return course && (role === 'ADMIN' || course.instructorId === userId || course.authorId === userId) ? course : null;
}

authoringRouter.use(authenticate, allowRoles(...authorRoles));
authoringRouter.get('/courses/mine', async (req, res, next) => {
  try {
    const where = req.auth!.role === 'ADMIN' ? {} : { OR: [{ instructorId: req.auth!.userId }, { authorId: req.auth!.userId }] };
    const courses = await prisma.course.findMany({ where, orderBy: { updatedAt: 'desc' }, select: { id: true, slug: true, title: true, shortDescription: true, status: true, updatedAt: true, _count: { select: { topics: true, enrollments: true, assessments: true, assignments: true } } } });
    res.json({ data: courses });
  } catch (error) { next(error); }
});

authoringRouter.get('/courses/:courseId/manage', async (req, res, next) => {
  try {
    const course = await canManage(req.params.courseId, req.auth!.userId, req.auth!.role);
    if (!course) return res.status(404).json({ error: { code: 'COURSE_NOT_FOUND', message: 'Course not found or you do not have access.' } });
    const data = await prisma.course.findUnique({ where: { id: course.id }, select: { id: true, slug: true, title: true, shortDescription: true, description: true, category: true, level: true, estimatedMinutes: true, status: true, topics: { orderBy: { position: 'asc' }, select: { id: true, title: true, description: true, position: true, lessons: { orderBy: { position: 'asc' }, select: { id: true, title: true, summary: true, content: true, type: true, mediaUrl: true, durationMinutes: true, position: true, isPreview: true, isPublished: true } } } }, assessments: { orderBy: { createdAt: 'desc' }, select: { id: true, title: true, type: true, version: true, isPublished: true, passingPercent: true, maxAttempts: true, _count: { select: { questions: true } } } }, assignments: { orderBy: { createdAt: 'desc' }, select: { id: true, title: true, isPublished: true, maxPoints: true, dueAt: true } } } });
    res.json({ data });
  } catch (error) { next(error); }
});

authoringRouter.post('/courses/:courseId/topics', async (req, res, next) => {
  try {
    const course = await canManage(req.params.courseId, req.auth!.userId, req.auth!.role);
    if (!course) return res.status(404).json({ error: { code: 'COURSE_NOT_FOUND', message: 'Course not found or you do not have access.' } });
    const input = topicSchema.parse(req.body);
    const position = await prisma.topic.count({ where: { courseId: course.id } });
    const topic = await prisma.topic.create({ data: { ...input, courseId: course.id, position }, select: { id: true, title: true, description: true, position: true } });
    res.status(201).json({ data: topic });
  } catch (error) { next(error); }
});

authoringRouter.post('/topics/:topicId/lessons', async (req, res, next) => {
  try {
    const topic = await prisma.topic.findUnique({ where: { id: req.params.topicId }, select: { id: true, courseId: true } });
    if (!topic || !(await canManage(topic.courseId, req.auth!.userId, req.auth!.role))) return res.status(404).json({ error: { code: 'TOPIC_NOT_FOUND', message: 'Topic not found or you do not have access.' } });
    const input = lessonSchema.parse(req.body);
    const position = await prisma.lesson.count({ where: { topicId: topic.id } });
    const lesson = await prisma.lesson.create({ data: { ...input, topicId: topic.id, position, mediaUrl: input.mediaUrl || null }, select: { id: true, title: true, summary: true, type: true, durationMinutes: true, position: true, isPreview: true, isPublished: true } });
    res.status(201).json({ data: lesson });
  } catch (error) { next(error); }
});

authoringRouter.patch('/lessons/:lessonId', async (req, res, next) => {
  try {
    const lesson = await prisma.lesson.findUnique({ where: { id: req.params.lessonId }, include: { topic: { select: { courseId: true } } } });
    if (!lesson || !(await canManage(lesson.topic.courseId, req.auth!.userId, req.auth!.role))) return res.status(404).json({ error: { code: 'LESSON_NOT_FOUND', message: 'Lesson not found or you do not have access.' } });
    const input = z.object({ title: z.string().trim().min(2).max(160).optional(), summary: z.string().trim().max(500).nullable().optional(), content: z.string().trim().min(10).max(30000).optional(), type: z.enum(['ARTICLE','VIDEO','FILE']).optional(), mediaUrl: z.string().url().nullable().optional(), durationMinutes: z.number().int().min(1).max(1440).optional(), isPreview: z.boolean().optional(), isPublished: z.boolean().optional() }).superRefine((value, context) => { const nextType = value.type ?? lesson.type; const nextMediaUrl = value.mediaUrl === undefined ? lesson.mediaUrl : value.mediaUrl; if (nextType !== 'ARTICLE' && !nextMediaUrl) context.addIssue({ code: 'custom', path: ['mediaUrl'], message: 'A valid media URL is required for video and file lessons.' }); }).parse(req.body);
    const updated = await prisma.lesson.update({ where: { id: lesson.id }, data: input, select: { id: true, title: true, isPublished: true, isPreview: true } });
    res.json({ data: updated });
  } catch (error) { next(error); }
});

authoringRouter.post('/courses/:courseId/submit-review', async (req, res, next) => {
  try {
    const course = await canManage(req.params.courseId, req.auth!.userId, req.auth!.role);
    if (!course) return res.status(404).json({ error: { code: 'COURSE_NOT_FOUND', message: 'Course not found or you do not have access.' } });
    const counts = await prisma.topic.findMany({ where: { courseId: course.id }, select: { lessons: { where: { title: { not: '' }, content: { not: '' } }, select: { id: true } } } });
    if (!counts.length || counts.some((topic) => !topic.lessons.length)) return res.status(409).json({ error: { code: 'COURSE_INCOMPLETE', message: 'Add at least one topic and one complete lesson to every topic before submitting for review.' } });
    const updated = await prisma.course.update({ where: { id: course.id }, data: { status: 'IN_REVIEW' }, select: { id: true, status: true } });
    await prisma.auditLog.create({ data: { actorId: req.auth!.userId, action: 'COURSE_SUBMITTED_FOR_REVIEW', entityType: 'Course', entityId: course.id, requestId: req.requestId } });
    res.json({ data: updated });
  } catch (error) { next(error); }
});

authoringRouter.post('/courses/:courseId/publish', async (req, res, next) => {
  try {
    if (req.auth!.role !== 'ADMIN') return res.status(403).json({ error: { code: 'ADMIN_REVIEW_REQUIRED', message: 'Only an administrator can publish a course after review.' } });
    const course = await prisma.course.findUnique({ where: { id: req.params.courseId }, select: { id: true, status: true } });
    if (!course || course.status !== 'IN_REVIEW') return res.status(409).json({ error: { code: 'REVIEW_REQUIRED', message: 'Only courses submitted for review can be published.' } });
    const updated = await prisma.course.update({ where: { id: course.id }, data: { status: 'PUBLISHED', publishedAt: new Date() }, select: { id: true, status: true, publishedAt: true } });
    await prisma.auditLog.create({ data: { actorId: req.auth!.userId, action: 'COURSE_PUBLISHED', entityType: 'Course', entityId: course.id, requestId: req.requestId } });
    res.json({ data: updated });
  } catch (error) { next(error); }
});
