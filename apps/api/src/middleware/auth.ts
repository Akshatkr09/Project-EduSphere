import type { Request, Response, NextFunction } from 'express';
import type { UserRole } from '@prisma/client';
import { verifyAccessToken } from '../lib/tokens';

export function authenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.header('authorization');
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' }, requestId: req.requestId });
  try {
    const claims = verifyAccessToken(header.slice(7));
    req.auth = { userId: claims.sub, role: claims.role, email: claims.email };
    return next();
  } catch {
    return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Your session is invalid or has expired.' }, requestId: req.requestId });
  }
}

export function allowRoles(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.auth) return res.status(401).json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in to continue.' }, requestId: req.requestId });
    if (!roles.includes(req.auth.role)) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'You do not have permission to perform this action.' }, requestId: req.requestId });
    return next();
  };
}


export function optionalAuthenticate(req: Request, res: Response, next: NextFunction) {
  const header = req.header('authorization');
  if (!header) return next();
  if (!header.startsWith('Bearer ')) return res.status(401).json({ error: { code: 'INVALID_AUTH_HEADER', message: 'Authorization header must use Bearer token format.' }, requestId: req.requestId });
  try {
    const claims = verifyAccessToken(header.slice(7));
    req.auth = { userId: claims.sub, role: claims.role, email: claims.email };
    return next();
  } catch {
    return res.status(401).json({ error: { code: 'INVALID_TOKEN', message: 'Your session is invalid or has expired.' }, requestId: req.requestId });
  }
}
