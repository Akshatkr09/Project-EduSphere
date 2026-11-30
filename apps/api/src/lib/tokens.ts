import jwt from 'jsonwebtoken';
import type { UserRole } from '@prisma/client';

const accessSecret = process.env.JWT_ACCESS_SECRET;
if (!accessSecret || accessSecret.length < 32) {
  if (process.env.NODE_ENV === 'production') throw new Error('JWT_ACCESS_SECRET must contain at least 32 characters.');
}
const secret = accessSecret && accessSecret.length >= 32 ? accessSecret : 'development-only-secret-change-this-32-chars-min';

export type AccessClaims = { sub: string; role: UserRole; email: string; typ: 'access' };
export function signAccessToken(claims: Omit<AccessClaims, 'typ'>): string {
  return jwt.sign({ ...claims, typ: 'access' }, secret, { expiresIn: (process.env.JWT_ACCESS_TTL || '15m') as jwt.SignOptions['expiresIn'] });
}
export function verifyAccessToken(token: string): AccessClaims {
  const payload = jwt.verify(token, secret) as AccessClaims;
  if (payload.typ !== 'access' || !payload.sub || !payload.role || !payload.email) throw new Error('Invalid access token.');
  return payload;
}
