import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { authenticate } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { createAuthController } from './auth.controller.js';
import { LoginBody, RegisterBody } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(auth: AuthService, { rateLimitEnabled = true } = {}) {
  const router = Router();
  const controller = createAuthController(auth);

  // Frena ataques de fuerza bruta: 20 intentos cada 15 minutos por IP.
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skip: () => !rateLimitEnabled,
    message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Demasiados intentos, prueba de nuevo más tarde' } },
  });

  router.post('/register', limiter, validate({ body: RegisterBody }), controller.register);
  router.post('/login', limiter, validate({ body: LoginBody }), controller.login);
  router.get('/me', authenticate(auth), controller.me);

  return router;
}
