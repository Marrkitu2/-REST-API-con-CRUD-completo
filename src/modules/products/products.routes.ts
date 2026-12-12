import { Router } from 'express';
import { authenticate, optionalAuth, requireRole } from '../../middlewares/auth.js';
import { validate } from '../../middlewares/validate.js';
import { PaginationQuery } from '../../shared/pagination.js';
import type { AuthService } from '../auth/auth.service.js';
import { IdParams } from '../categories/categories.schemas.js';
import { createProductsController } from './products.controller.js';
import { CreateProductBody, ProductQuery, StockMovementBody, UpdateProductBody } from './products.schemas.js';
import type { ProductsService } from './products.service.js';

export function createProductsRouter(service: ProductsService, auth: AuthService) {
  const router = Router();
  const controller = createProductsController(service);
  const adminOnly = [authenticate(auth), requireRole('admin')];

  // Lectura pública. Si quien pregunta es administrador, puede ver también los desactivados.
  router.get('/', optionalAuth(auth), validate({ query: ProductQuery }), controller.list);
  router.get('/:id', optionalAuth(auth), validate({ params: IdParams }), controller.get);

  // Gestión del catálogo: solo administradores
  router.post('/', ...adminOnly, validate({ body: CreateProductBody }), controller.create);
  router.patch('/:id', ...adminOnly, validate({ params: IdParams, body: UpdateProductBody }), controller.update);
  router.delete('/:id', ...adminOnly, validate({ params: IdParams }), controller.remove);

  // Inventario
  router.post('/:id/stock', ...adminOnly, validate({ params: IdParams, body: StockMovementBody }), controller.adjustStock);
  router.get(
    '/:id/stock-movements',
    ...adminOnly,
    validate({ params: IdParams, query: PaginationQuery }),
    controller.movements,
  );

  return router;
}
