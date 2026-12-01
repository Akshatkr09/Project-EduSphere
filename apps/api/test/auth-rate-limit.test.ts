import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app';

describe('authentication rate-limit boundaries', () => {
  it('does not count session checks as login attempts', async () => {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const response = await request(app).get('/api/v1/auth/me');
      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    }
  });
});
