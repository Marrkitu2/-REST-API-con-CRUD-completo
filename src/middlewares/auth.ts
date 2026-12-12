import type { NextFunction, Request, Response } from 'express';
import type { AuthService } from '../modules/auth/auth.service.js';
import type { Role } from '../modules/auth/auth.types.js';
import { ForbiddenError, UnauthorizedError } from '../shared/errors.js';

function bearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    throw new UnauthorizedError('La cabecera Authorization debe tener el formato "Bearer <token>"');
  }
  return token;
}

/** Exige un token válido. */
export function authenticate(auth: AuthService) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = bearerToken(req);
    if (!token) throw new UnauthorizedError();
    req.user = auth.verifyToken(token);
    next();
  };
}

/** Si hay token lo valida, pero también deja pasar a usuarios anónimos. */
export function optionalAuth(auth: AuthService) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const token = bearerToken(req);
    if (token) req.user = auth.verifyToken(token);
    next();
  };
}

/** Exige uno de los roles indicados. Debe ir después de authenticate. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) throw new UnauthorizedError();
    if (!roles.includes(req.user.role)) throw new ForbiddenError();
    next();
  };
}
