import type { Request, Response } from 'express';
import { validated } from '../../middlewares/validate.js';
import type { Pagination } from '../../shared/pagination.js';
import type { IdParamsInput } from '../categories/categories.schemas.js';
import type {
  CreateProductInput,
  ProductQueryInput,
  StockMovementInput,
  UpdateProductInput,
} from './products.schemas.js';
import type { ProductsService } from './products.service.js';

export function createProductsController(service: ProductsService) {
  const idOf = (req: Request) => validated<IdParamsInput>(req, 'params').id;

  return {
    async list(req: Request, res: Response) {
      res.json(await service.list(validated<ProductQueryInput>(req, 'query'), req.user));
    },

    async get(req: Request, res: Response) {
      res.json(await service.get(idOf(req), req.user));
    },

    async create(req: Request, res: Response) {
      const product = await service.create(validated<CreateProductInput>(req, 'body'), req.user!);
      res.status(201).location(`${req.baseUrl}/${product.id}`).json(product);
    },

    async update(req: Request, res: Response) {
      res.json(await service.update(idOf(req), validated<UpdateProductInput>(req, 'body'), req.user!));
    },

    async remove(req: Request, res: Response) {
      await service.remove(idOf(req), req.user!);
      res.status(204).end();
    },

    async adjustStock(req: Request, res: Response) {
      res.status(201).json(await service.adjustStock(idOf(req), validated<StockMovementInput>(req, 'body'), req.user!));
    },

    async movements(req: Request, res: Response) {
      res.json(await service.movements(idOf(req), validated<Pagination>(req, 'query'), req.user!));
    },
  };
}
