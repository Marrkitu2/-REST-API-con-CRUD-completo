import { z } from '../../shared/zod.js';

export const IdParams = z.object({
  id: z.coerce.number().int().positive('El id debe ser un número positivo').openapi({ example: 1 }),
});
export type IdParamsInput = z.infer<typeof IdParams>;

export const CreateCategoryBody = z
  .object({
    name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(80).openapi({ example: 'Periféricos' }),
    description: z
      .string()
      .trim()
      .max(500)
      .nullish()
      .openapi({ example: 'Teclados, ratones y todo lo que se conecta al ordenador' }),
  })
  .openapi('CreateCategoryBody');

export const UpdateCategoryBody = CreateCategoryBody.partial()
  .refine((body) => Object.keys(body).length > 0, 'Envía al menos un campo para actualizar')
  .openapi('UpdateCategoryBody');

export const Category = z
  .object({
    id: z.number().int().openapi({ example: 1 }),
    name: z.string().openapi({ example: 'Periféricos' }),
    slug: z.string().openapi({ example: 'perifericos' }),
    description: z.string().nullable(),
    productCount: z.number().int().openapi({ description: 'Productos activos en la categoría', example: 12 }),
    createdAt: z.string().openapi({ format: 'date-time' }),
    updatedAt: z.string().openapi({ format: 'date-time' }),
  })
  .openapi('Category');

export const CategoryList = z.object({ data: z.array(Category) }).openapi('CategoryList');

export type CreateCategoryInput = z.infer<typeof CreateCategoryBody>;
export type UpdateCategoryInput = z.infer<typeof UpdateCategoryBody>;
export type CategoryDto = z.infer<typeof Category>;
