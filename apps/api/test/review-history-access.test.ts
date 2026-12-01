import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { signAccessToken } from '../src/lib/tokens';

describe('assessor grading history access', () => {
  it('requires authentication to view completed grading history', async () => {
    const response = await request(app).get('/api/v1/review/history');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('does not expose assessor history to learners', async () => {
    const token = signAccessToken({ sub: 'learner_1', email: 'learner@example.test', role: 'LEARNER' });
    const response = await request(app).get('/api/v1/review/history').set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});
