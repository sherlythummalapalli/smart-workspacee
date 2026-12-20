import type { NextFunction, Request, Response } from 'express';
import { verifySessionToken } from './crypto.ts';
import { AppError, ForbiddenError, UnauthorizedError } from './errors.ts';
import { loadDatabaseSync, toPublicUser } from '../store/database.ts';
import type { PublicUser, UserRole } from '../types.ts';

declare global {
  namespace Express {
    interface Request {
      user?: PublicUser;
    }
  }
}

export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
}

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const started = Date.now();
  res.on('finish', () => {
    if (req.path.startsWith('/api/')) {
      const duration = Date.now() - started;
      const actor = req.user ? `${req.user.username}(${req.user.role})` : 'anonymous';
      console.log(`[API] ${req.method} ${req.path} ${res.statusCode} ${duration}ms actor=${actor}`);
    }
  });
  next();
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next(new UnauthorizedError('Please sign in to access this resource.'));
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    next(new UnauthorizedError('Your session has expired or is invalid. Please sign in again.'));
    return;
  }
  const db = loadDatabaseSync();
  const user = db.users.find((u) => u.userId === payload.sub);
  if (!user) {
    next(new UnauthorizedError('Account not found. Please sign in again.'));
    return;
  }
  req.user = toPublicUser(user);
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required.'));
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError(`Access restricted. Required role: ${allowedRoles.join(' or ')}.`));
      return;
    }
    next();
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
    return;
  }

  console.error('[API ERROR]', err);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected server error occurred. Please try again.',
    },
  });
}
