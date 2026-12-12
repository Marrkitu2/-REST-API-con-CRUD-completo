import type { Request, Response } from 'express';
import { validated } from '../../middlewares/validate.js';
import type { CreateCategoryInput, IdParamsInput, UpdateCategoryInput } from './categories.schemas.js';
import type { CategoriesService } from './categories.service.js';

export function createCategoriesController(service: CategoriesService) {
  return {
    async list(_req: Request, res: Response) {
      res.json(await service.list());
    },

    async get(req: Request, res: Response) {
      res.json(await service.get(validated<IdParamsInput>(req, 'params').id));
    },

    async create(req: Request, res: Response) {
      const category = await service.create(validated<CreateCategoryInput>(req, 'body'));
      res.status(201).location(`${req.baseUrl}/${category.id}`).json(category);
    },

    async update(req: Request, res: Response) {
      const { id } = validated<IdParamsInput>(req, 'params');
      res.json(await service.update(id, validated<UpdateCategoryInput>(req, 'body')));
    },

    async remove(req: Request, res: Response) {
      await service.remove(validated<IdParamsInput>(req, 'params').id);
      res.status(204).end();
    },
  };
}
