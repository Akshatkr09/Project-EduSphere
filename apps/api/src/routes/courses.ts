import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate, allowRoles, optionalAuthenticate } from '../middleware/auth';

export const coursesRouter = Router();
const listSchema = z.object({ q: z.string().trim().max(100).optional(), category: z.string().trim().max(60).optional(), level: z.string().trim().max(30).optional(), page: z.coerce.number().int().min(1).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(12) });
const createSchema = z.object({ title: z.string().trim().min(4).max(120), shortDescription: z.string().trim().min(10).max(240), description: z.string().trim().min(30).max(12000), category: z.string().trim().min(2).max(60), level: z.enum(['BEGINNER', 'INTERMEDIATE', 'ADVANCED']).default('BEGINNER'), language: z.string().trim().min(2).max(40).default('English'), estimatedMinutes: z.number().int().min(0).max(100000).default(0) });
const toSlug = (value: string) => value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80);

coursesRouter.get('/', async (req, res, next) => {
  try {
    const query = listSchema.parse(req.query);
    const where = { status: 'PUBLISHED' as const, ...(query.category ? { category: { equals: query.category, mode: 'insensitive' as const } } : {}), ...(query.level ? { level: query.level } : {}), ...(query.q ? { OR: [{ title: { contains: query.q, mode: 'insensitive' as const } }, { shortDescription: { contains: query.q, mode: 'insensitive' as const } }, { category: { contains: query.q, mode: 'insensitive' as const } }] } : {}) };
    const [items, total] = await prisma.$transaction([
      prisma.course.findMany({ where, orderBy: [{ publishedAt: 'desc' }, { title: 'asc' }], skip: (query.page - 1) * query.pageSize, take: query.pageSize, select: { id: true, slug: true, title: true, shortDescription: true, category: true, level: true, language: true, thumbnailUrl: true, estimatedMinutes: true, priceInMinor: true, currency: true, instructor: { select: { fullName: true } }, _count: { select: { enrollments: true, topics: true } } } }),
      prisma.course.count({ where }),
    ]);
    res.json({ data: items, pagination: { page: query.page, pageSize: query.pageSize, total, totalPages: Math.ceil(total / query.pageSize) } });
  } catch (error) { next(error); }
});

coursesRouter.get('/:slug', async (req, res, next) => {
  try {
    const course = await prisma.course.findFirst({ where: { slug: req.params.slug, status: 'PUBLISHED' }, select: { id: true, slug: true, title: true, shortDescription: true, description: true, category: true, level: true, language: true, thumbnailUrl: true, estimatedMinutes: true, instructor: { select: { id: true, fullName: true } }, topics: { orderBy: { position: 'asc' }, select: { id: true, title: true, description: true, position: true, lessons: { where: { isPublished: true }, orderBy: { position: 'asc' }, select: { id: true, title: true, summary: true, type: true, durationMinutes: true, position: true, isPreview: true } } } } } });
    if (!course) return res.status(404).json({ error: { code: 'COURSE_NOT_FOUND', message: 'This course is not available.' } });
    res.json({ data: course });
  } catch (error) { next(error); }
});

coursesRouter.get('/:slug/lessons/:lessonId', optionalAuthenticate, async (req, res, next) => {
  try {
    const slug = Array.isArray(req.params.slug)
      ? req.params.slug[0]
      : req.params.slug;

    const lessonId = Array.isArray(req.params.lessonId)
      ? req.params.lessonId[0]
      : req.params.lessonId;

    if (!slug || !lessonId) {
      return res.status(400).json({
        error: { code: 'INVALID_ROUTE_PARAMS', message: 'Course slug and lesson ID are required.' },
      });
    }

    const lesson = await prisma.lesson.findFirst({
      where: {
        id: lessonId,
        isPublished: true,
        topic: {
          course: {
            slug,
            status: 'PUBLISHED',
          },
        },
      },
      select: {
        id: true,
        topicId: true,
        title: true,
        content: true,
        type: true,
        mediaUrl: true,
        durationMinutes: true,
        isPreview: true,
      },
    });

    if (!lesson) {
      return res.status(404).json({
        error: { code: 'LESSON_NOT_FOUND', message: 'This lesson is not available.' },
      });
    }

    if (!lesson.isPreview) {
      if (!req.auth || req.auth.role !== 'LEARNER') {
        return res.status(403).json({
          error: { code: 'ENROLLMENT_REQUIRED', message: 'Enroll in this course to access the lesson.' },
        });
      }

      const topic = await prisma.topic.findUnique({
        where: { id: lesson.topicId },
        select: {
          courseId: true,
        },
      });

      if (!topic) {
        return res.status(404).json({
          error: { code: 'TOPIC_NOT_FOUND', message: 'This lesson topic is unavailable.' },
        });
      }

      const enrollment = await prisma.enrollment.findUnique({
        where: {
          learnerId_courseId: {
            learnerId: req.auth.userId,
            courseId: topic.courseId,
          },
        },
      });

      if (!enrollment || !['ACTIVE', 'COMPLETED'].includes(enrollment.status)) {
        return res.status(403).json({
          error: { code: 'ENROLLMENT_REQUIRED', message: 'Enroll in this course to access the lesson.' },
        });
      }

      const orderedLessons = await prisma.lesson.findMany({
        where: {
          topic: { courseId: topic.courseId },
          isPublished: true,
        },
        orderBy: [
          { topic: { position: 'asc' } },
          { position: 'asc' },
        ],
        select: { id: true },
      });

      const currentIndex = orderedLessons.findIndex((item) => item.id === lesson.id);

      if (currentIndex > 0) {
        const previousIds = orderedLessons
          .slice(0, currentIndex)
          .map((item) => item.id);

        const completed = await prisma.lessonProgress.count({
          where: {
            enrollmentId: enrollment.id,
            lessonId: { in: previousIds },
            completedAt: { not: null },
          },
        });

        if (completed !== previousIds.length) {
          return res.status(409).json({
            error: {
              code: 'PREREQUISITE_INCOMPLETE',
              message: 'Complete earlier lessons before opening this lesson.',
            },
          });
        }
      }
    }

    return res.json({
      data: {
        id: lesson.id,
        title: lesson.title,
        content: lesson.content,
        type: lesson.type,
        mediaUrl: lesson.mediaUrl,
        durationMinutes: lesson.durationMinutes,
        isPreview: lesson.isPreview,
      },
    });
  } catch (error) {
    next(error);
  }
});
coursesRouter.post('/', authenticate, allowRoles('INSTRUCTOR', 'COURSE_AUTHOR', 'ADMIN'), async (req, res, next) => {
  try {
    const input = createSchema.parse(req.body);
    const baseSlug = toSlug(input.title) || 'course';
    const slug = `${baseSlug}-${Math.random().toString(36).slice(2, 7)}`;
    const course = await prisma.$transaction(async (tx) => {
      const created = await tx.course.create({ data: { ...input, slug, instructorId: req.auth!.userId, authorId: req.auth!.role === 'COURSE_AUTHOR' ? req.auth!.userId : undefined }, select: { id: true, slug: true, title: true, status: true, createdAt: true } });
      await tx.auditLog.create({ data: { actorId: req.auth!.userId, action: 'COURSE_CREATED', entityType: 'Course', entityId: created.id, requestId: req.requestId } });
      return created;
    });
    res.status(201).json({ data: course });
  } catch (error) { next(error); }
});
