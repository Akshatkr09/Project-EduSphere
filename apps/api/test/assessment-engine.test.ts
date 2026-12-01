import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';
import { signAccessToken } from '../src/lib/tokens';
import { calculateAssessmentScore, isAnswerCorrect, isSameAssessmentAttemptReplay, normalizeAnswer } from '../src/routes/assessments';

 describe('assessment grading rules', () => {
  it('accepts an idempotency replay only for the same learner and assessment', () => {
    const original = { learnerId: 'learner_1', assessmentId: 'assessment_1' };
    expect(isSameAssessmentAttemptReplay(original, 'assessment_1', 'learner_1')).toBe(true);
    expect(isSameAssessmentAttemptReplay(original, 'assessment_2', 'learner_1')).toBe(false);
    expect(isSameAssessmentAttemptReplay(original, 'assessment_1', 'learner_2')).toBe(false);
  });

  it('normalizes single and multi-select answers without depending on option order', () => {
    expect(normalizeAnswer([' B ', 'A'])).toEqual(['A', 'B']);
    expect(isAnswerCorrect(['B', 'A'], ['A', 'B'])).toBe(true);
    expect(isAnswerCorrect(['A'], ['A', 'B'])).toBe(false);
    expect(isAnswerCorrect('A', ['A'])).toBe(true);
  });

  it('awards points only for an exact answer set and calculates the score deterministically', () => {
    const result = calculateAssessmentScore([
      { answer: 'A', correctAnswer: 'A', points: 2 },
      { answer: ['B', 'C'], correctAnswer: ['C', 'B'], points: 3 },
      { answer: 'A', correctAnswer: 'B', points: 5 },
    ]);
    expect(result).toEqual({ score: 5, maxScore: 10, percent: 50 });
  });

  it('does not award points for empty or malformed answers', () => {
    expect(isAnswerCorrect('', 'A')).toBe(false);
    expect(isAnswerCorrect(['A', 'A'], ['A'])).toBe(false);
  });
});

describe('assessment API role boundaries', () => {
  it('requires authentication to start an assessment attempt', async () => {
    const response = await request(app).post('/api/v1/assessments/assessment_1/attempts').send({ idempotencyKey: 'attempt-key-123' });
    expect(response.status).toBe(401);
  });

  it('does not allow learners to create assessments', async () => {
    const token = signAccessToken({ sub: 'learner_1', email: 'learner@example.test', role: 'LEARNER' });
    const response = await request(app).post('/api/v1/assessments/courses/course_1').set('Authorization', `Bearer ${token}`).send({ title: 'Quiz one' });
    expect(response.status).toBe(403);
  });

  it('does not allow assessors to start learner attempts', async () => {
    const token = signAccessToken({ sub: 'assessor_1', email: 'assessor@example.test', role: 'ASSESSOR' });
    const response = await request(app).post('/api/v1/assessments/assessment_1/attempts').set('Authorization', `Bearer ${token}`).send({ idempotencyKey: 'attempt-key-123' });
    expect(response.status).toBe(403);
  });

  it('does not allow an instructor to submit a learner attempt', async () => {
    const token = signAccessToken({ sub: 'instructor_1', email: 'instructor@example.test', role: 'INSTRUCTOR' });
    const response = await request(app).post('/api/v1/assessments/attempts/attempt_1/submit').set('Authorization', `Bearer ${token}`).send({ answers: [] });
    expect(response.status).toBe(403);
  });
});
