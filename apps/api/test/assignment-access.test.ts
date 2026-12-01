import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { signAccessToken } from '../src/lib/tokens';

describe('assignment workflow access control', () => {
  it('requires authentication to view learner assignments', async () => {
    const response = await request(app).get('/api/v1/assignments/courses/course_1/mine');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('prevents learners from creating assignments', async () => {
    const token = signAccessToken({ sub: 'learner_1', email: 'learner@example.test', role: 'LEARNER' });
    const response = await request(app)
      .post('/api/v1/assignments/courses/course_1')
      .set('Authorization', `Bearer ${token}`)
      .send({});
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('prevents instructors from submitting learner work', async () => {
    const token = signAccessToken({ sub: 'instructor_1', email: 'instructor@example.test', role: 'INSTRUCTOR' });
    const response = await request(app)
      .post('/api/v1/assignments/assignment_1/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'My assignment answer', idempotencyKey: 'test-key-12345678' });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});
