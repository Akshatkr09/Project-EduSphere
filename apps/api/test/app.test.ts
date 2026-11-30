import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { signAccessToken } from '../src/lib/tokens';

describe('EduSphere API foundation', () => {
  it('returns liveness without requiring a database connection', async () => {
    const response = await request(app).get('/api/v1/health/live');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', service: 'edusphere-api' });
    expect(response.headers['x-request-id']).toBeTruthy();
  });

  it('rejects protected requests without a bearer token', async () => {
    const response = await request(app).get('/api/v1/auth/me');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('blocks learners from instructor-only course authoring', async () => {
    const token = signAccessToken({ sub: 'learner_1', email: 'learner@example.test', role: 'LEARNER' });
    const response = await request(app).post('/api/v1/courses').set('Authorization', `Bearer ${token}`).send({});
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('returns a consistent not-found response', async () => {
    const response = await request(app).get('/missing-route');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });
});
