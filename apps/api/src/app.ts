import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { requestContext } from './middleware/request-context';
import { errorHandler, notFound } from './middleware/errors';
import { healthRouter } from './routes/health';
import { authRouter } from './routes/auth';
import { coursesRouter } from './routes/courses';
import { learningRouter } from './routes/learning';
import { authoringRouter } from './routes/authoring';
import { reviewRouter } from './routes/review';
import { assignmentsRouter } from './routes/assignments';
import { assessmentsRouter } from './routes/assessments';

export const app = express();
app.disable('x-powered-by');
app.use(helmet());
app.use(cors({ origin: (process.env.WEB_ORIGIN || 'http://localhost:3000').split(',').map((value) => value.trim()), credentials: false }));
app.use(express.json({ limit: '1mb' }));
app.use(requestContext);
app.get('/', (_req, res) => res.json({ name: 'EduSphere API', version: '1.0.0', docs: '/api/v1/health/live' }));
app.use('/api/v1/health', healthRouter);
// Only credential submission consumes the login budget. Session checks and logout-safe navigation do not.
// Local role testing: no login lockout in development. Keep a production IP limit.
const loginRateLimiter: express.RequestHandler = process.env.NODE_ENV === 'production'
  ? rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, handler: (_req, res) => res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Too many sign-in attempts. Please try again later.' } }) })
  : (_req, _res, next) => next();
app.use('/api/v1/auth/login', loginRateLimiter);
app.use('/api/v1/auth', authRouter);
app.use('/api/v1/courses', coursesRouter);
app.use('/api/v1/learning', learningRouter);
app.use('/api/v1/authoring', authoringRouter);
app.use('/api/v1/review', reviewRouter);
app.use('/api/v1/assignments', assignmentsRouter);
app.use('/api/v1/assessments', assessmentsRouter);
app.use(notFound);
app.use(errorHandler);
