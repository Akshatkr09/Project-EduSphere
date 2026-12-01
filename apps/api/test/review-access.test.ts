import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';

describe('assessor review access', () => {
  it('requires authentication before exposing the review queue', async () => {
    const response = await request(app).get('/api/v1/review/queue');
    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
