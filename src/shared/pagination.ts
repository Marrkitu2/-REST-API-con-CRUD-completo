import { z } from './zod.js';

export const PaginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1).openapi({ description: 'Página (empieza en 1)', example: 1 }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .default(20)
    .openapi({ description: 'Elementos por página (máximo 100)', example: 20 }),
});

export type Pagination = z.infer<typeof PaginationQuery>;

export const PaginationMeta = z
  .object({
    page: z.number().int().openapi({ example: 1 }),
    limit: z.number().int().openapi({ example: 20 }),
    total: z.number().int().openapi({ example: 57 }),
    totalPages: z.number().int().openapi({ example: 3 }),
  })
  .openapi('PaginationMeta');

export interface Paginated<T> {
  data: T[];
  meta: z.infer<typeof PaginationMeta>;
}

export function paginationMeta({ page, limit }: Pagination, total: number) {
  return { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export function offsetOf({ page, limit }: Pagination): number {
  return (page - 1) * limit;
}
