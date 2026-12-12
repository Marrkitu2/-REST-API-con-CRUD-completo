import type { Request, Response } from 'express';
import { validated } from '../../middlewares/validate.js';
import type { LoginInput, RegisterInput } from './auth.schemas.js';
import type { AuthService } from './auth.service.js';

/** Controladores: traducen HTTP <-> servicio. Sin lógica de negocio. */
export function createAuthController(auth: AuthService) {
  return {
    async register(req: Request, res: Response) {
      res.status(201).json(await auth.register(validated<RegisterInput>(req, 'body')));
    },

    async login(req: Request, res: Response) {
      res.json(await auth.login(validated<LoginInput>(req, 'body')));
    },

    async me(req: Request, res: Response) {
      res.json(await auth.me(req.user!.id));
    },
  };
}
