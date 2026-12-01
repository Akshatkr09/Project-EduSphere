import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { signAccessToken } from '../src/lib/tokens';
import { isSameSubmissionReplay } from '../src/routes/assignments';

describe('workflow hardening rules', () => {
  it('accepts an idempotency replay only for the same learner and assignment', () => {
    const original = { learnerId: 'learner_1', assignmentId: 'assignment_1' };
    expect(isSameSubmissionReplay(original, 'learner_1', 'assignment_1')).toBe(true);
    expect(isSameSubmissionReplay(original, 'learner_2', 'assignment_1')).toBe(false);
    expect(isSameSubmissionReplay(original, 'learner_1', 'assignment_2')).toBe(false);
  });
});

describe('workflow role boundaries', () => {
  it('does not expose assignment review queue to learners', async () => {
    const token = signAccessToken({ sub: 'learner_1', email: 'learner@example.test', role: 'LEARNER' });
    const response = await request(app).get('/api/v1/review/queue').set('Authorization', `Bearer ${token}`);
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('does not allow assessors to submit learner assignments', async () => {
    const token = signAccessToken({ sub: 'assessor_1', email: 'assessor@example.test', role: 'ASSESSOR' });
    const response = await request(app)
      .post('/api/v1/assignments/assignment_1/submissions')
      .set('Authorization', `Bearer ${token}`)
      .send({ content: 'Test submission', idempotencyKey: 'assessor-key-123456' });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('does not allow instructors to grade learner submissions', async () => {
    const token = signAccessToken({ sub: 'instructor_1', email: 'instructor@example.test', role: 'INSTRUCTOR' });
    const response = await request(app)
      .post('/api/v1/review/submissions/submission_1/grade')
      .set('Authorization', `Bearer ${token}`)
      .send({ feedback: 'Good work', scores: [{ criterionId: 'criterion_1', points: 10 }] });
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('FORBIDDEN');
  });

  it('requires a signed-in learner before checking assignment submission eligibility', async () => {
    const response = await request(app)
      .post('/api/v1/assignments/assignment_1/submissions')
      .send({ content: 'Test submission', idempotencyKey: 'anonymous-key-12345' });
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
