import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' } });
}

export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction) {
  if (error instanceof SyntaxError && 'status' in error && (error as SyntaxError & { status?: number }).status === 400) {
    return res.status(400).json({ error: { code: 'INVALID_JSON', message: 'Request body must contain valid JSON.' }, requestId: req.requestId });
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') return res.status(409).json({ error: { code: 'CONFLICT', message: 'A record with the same unique value already exists.' }, requestId: req.requestId });
    if (error.code === 'P2003') return res.status(409).json({ error: { code: 'RELATION_CONFLICT', message: 'The requested change conflicts with related records.' }, requestId: req.requestId });
    if (error.code === 'P2025') return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested record was not found.' }, requestId: req.requestId });
    if (error.code === 'P2034') return res.status(409).json({ error: { code: 'CONCURRENT_UPDATE', message: 'The record changed at the same time. Please retry.' }, requestId: req.requestId });
  }
  if (error instanceof ZodError) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Please check the supplied information.', details: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })) }, requestId: req.requestId });
  }
  console.error(JSON.stringify({ level: 'error', requestId: req.requestId, message: error instanceof Error ? error.message : 'Unknown error' }));
  return res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' }, requestId: req.requestId });
}
