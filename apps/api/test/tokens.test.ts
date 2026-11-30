import { describe, expect, it } from 'vitest';
import { signAccessToken, verifyAccessToken } from '../src/lib/tokens';

describe('access token helpers', () => {
  it('signs and verifies role-bearing access claims', () => {
    const token = signAccessToken({ sub: 'user_123', email: 'learner@example.test', role: 'LEARNER' });
    expect(verifyAccessToken(token)).toMatchObject({ sub: 'user_123', email: 'learner@example.test', role: 'LEARNER', typ: 'access' });
  });

  it('rejects malformed tokens', () => {
    expect(() => verifyAccessToken('not-a-jwt')).toThrow();
  });
});
