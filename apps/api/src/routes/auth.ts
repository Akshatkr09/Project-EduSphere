import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { authenticate } from '../middleware/auth';
import { signAccessToken } from '../lib/tokens';

export const authRouter = Router();
const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) });

authRouter.post('/login', async (req, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!user || !user.isActive || !(await bcrypt.compare(input.password, user.passwordHash))) {
      return res.status(401).json({ error: { code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect.' }, requestId: req.requestId });
    }
    const accessToken = signAccessToken({ sub: user.id, role: user.role, email: user.email });
    return res.json({ data: { accessToken, tokenType: 'Bearer', expiresIn: process.env.JWT_ACCESS_TTL || '15m', user: { id: user.id, email: user.email, fullName: user.fullName, role: user.role } } });
  } catch (error) { return next(error); }
});

authRouter.get('/me', authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.auth!.userId }, select: { id: true, email: true, fullName: true, role: true, avatarUrl: true, isActive: true } });
    if (!user || !user.isActive) return res.status(401).json({ error: { code: 'SESSION_REVOKED', message: 'This account is unavailable.' } });
    return res.json({ data: user });
  } catch (error) { return next(error); }
});
