import { Router } from 'express';
import { authenticate, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import type { AuthService } from '../auth/auth.service.js';
import { createCategoriesController } from './categories.controller.js';
import { CreateCategoryBody, IdParams, UpdateCategoryBody } from './categories.schemas.js';
import type { CategoriesService } from './categories.service.js';

export function createCategoriesRouter(service: CategoriesService, auth: AuthService) {
  const router = Router();
  const controller = createCategoriesController(service);
  const adminOnly = [authenticate(auth), requireRole('admin')];

  // Lectura pública
  router.get('/', controller.list);
  router.get('/:id', validate({ params: IdParams }), controller.get);

  // Escritura solo para administradores
  router.post('/', ...adminOnly, validate({ body: CreateCategoryBody }), controller.create);
  router.patch('/:id', ...adminOnly, validate({ params: IdParams, body: UpdateCategoryBody }), controller.update);
  router.delete('/:id', ...adminOnly, validate({ params: IdParams }), controller.remove);

  return router;
}
