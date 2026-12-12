import { PaginationMeta, PaginationQuery } from '../../shared/pagination.js';
import { z } from '../../shared/zod.js';

/** "true"/"false" en la query string -> booleano (z.coerce.boolean convertiría "false" en true). */
const queryBoolean = z
  .enum(['true', 'false', '1', '0'])
  .transform((value) => value === 'true' || value === '1');

const price = z
  .number({ error: 'El precio debe ser un número' })
  .positive('El precio debe ser mayor que 0')
  .max(1_000_000, 'El precio máximo es 1.000.000')
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, 'El precio admite como máximo 2 decimales')
  .openapi({ example: 49.99, description: 'Precio en euros' });

export const SORT_FIELDS = ['name', '-name', 'price', '-price', 'stock', '-stock', 'createdAt', '-createdAt'] as const;

export const ProductQuery = PaginationQuery.extend({
  q: z.string().trim().max(100).optional().openapi({ description: 'Busca en nombre, descripción y SKU', example: 'teclado' }),
  category: z
    .string()
    .trim()
    .min(1)
    .optional()
    .openapi({ description: 'Id o slug de la categoría', example: 'perifericos' }),
  minPrice: z.coerce.number().min(0).optional().openapi({ description: 'Precio mínimo en euros', example: 10 }),
  maxPrice: z.coerce.number().min(0).optional().openapi({ description: 'Precio máximo en euros', example: 100 }),
  inStock: queryBoolean.optional().openapi({ description: 'Solo productos con stock (true) o agotados (false)' }),
  sort: z.enum(SORT_FIELDS).default('-createdAt').openapi({
    description: 'Campo de orden. Con "-" delante, descendente',
    example: 'price',
  }),
  includeInactive: queryBoolean
    .optional()
    .openapi({ description: 'Solo administradores: incluye productos desactivados' }),
}).refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
  message: 'minPrice no puede ser mayor que maxPrice',
  path: ['minPrice'],
});

export const CreateProductBody = z
  .object({
    name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(150).openapi({ example: 'Teclado mecánico K8' }),
    sku: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z0-9][A-Z0-9-]{2,39}$/, 'El SKU solo admite letras, números y guiones (3-40 caracteres)')
      .openapi({ example: 'KB-K8-ES' }),
    description: z.string().trim().max(5000).nullish().openapi({ example: 'Teclado mecánico inalámbrico con switches marrones.' }),
    price,
    stock: z.number().int('El stock debe ser un número entero').min(0).max(1_000_000).default(0).openapi({ example: 25 }),
    categoryId: z.number().int().positive().nullish().openapi({ example: 1 }),
    isActive: z.boolean().default(true),
    imageUrl: z.url('Debe ser una URL válida').max(500).nullish().openapi({ example: 'https://example.com/k8.jpg' }),
  })
  .openapi('CreateProductBody');

export const UpdateProductBody = z
  .strictObject(
    {
      name: CreateProductBody.shape.name.optional(),
      sku: CreateProductBody.shape.sku.optional(),
      description: CreateProductBody.shape.description,
      price: price.optional(),
      categoryId: CreateProductBody.shape.categoryId,
      isActive: z.boolean().optional(),
      imageUrl: CreateProductBody.shape.imageUrl,
    },
    {
      // Campos que no se pueden modificar aquí (por ejemplo "stock").
      error: (issue) =>
        issue.code === 'unrecognized_keys'
          ? `Campo no permitido: ${issue.keys.join(', ')}. El stock se modifica con POST /products/{id}/stock`
          : undefined,
    },
  )
  .refine((body) => Object.keys(body).length > 0, 'Envía al menos un campo para actualizar')
  .openapi('UpdateProductBody');

export const StockMovementBody = z
  .object({
    type: z.enum(['in', 'out']).openapi({ description: '"in" entrada de mercancía, "out" salida o venta', example: 'out' }),
    quantity: z.number().int('La cantidad debe ser un número entero').min(1).max(1_000_000).openapi({ example: 3 }),
    reason: z.string().trim().max(255).nullish().openapi({ example: 'Pedido #1042' }),
  })
  .openapi('StockMovementBody');

export const Product = z
  .object({
    id: z.number().int().openapi({ example: 12 }),
    name: z.string().openapi({ example: 'Teclado mecánico K8' }),
    slug: z.string().openapi({ example: 'teclado-mecanico-k8' }),
    sku: z.string().openapi({ example: 'KB-K8-ES' }),
    description: z.string().nullable(),
    price: z.number().openapi({ example: 49.99 }),
    stock: z.number().int().openapi({ example: 25 }),
    inStock: z.boolean().openapi({ example: true }),
    isActive: z.boolean().openapi({ example: true }),
    imageUrl: z.string().nullable(),
    category: z
      .object({ id: z.number().int(), name: z.string(), slug: z.string() })
      .nullable()
      .openapi({ example: { id: 1, name: 'Periféricos', slug: 'perifericos' } }),
    createdAt: z.string().openapi({ format: 'date-time' }),
    updatedAt: z.string().openapi({ format: 'date-time' }),
  })
  .openapi('Product');

export const ProductList = z.object({ data: z.array(Product), meta: PaginationMeta }).openapi('ProductList');

export const StockMovement = z
  .object({
    id: z.number().int(),
    type: z.enum(['in', 'out']),
    quantity: z.number().int().openapi({ example: 3 }),
    stockAfter: z.number().int().openapi({ example: 22 }),
    reason: z.string().nullable().openapi({ example: 'Pedido #1042' }),
    user: z.object({ id: z.number().int(), name: z.string() }).nullable(),
    createdAt: z.string().openapi({ format: 'date-time' }),
  })
  .openapi('StockMovement');

export const StockMovementResult = z
  .object({ product: Product, movement: StockMovement })
  .openapi('StockMovementResult');

export const StockMovementList = z
  .object({ data: z.array(StockMovement), meta: PaginationMeta })
  .openapi('StockMovementList');

export type ProductQueryInput = z.infer<typeof ProductQuery>;
export type CreateProductInput = z.infer<typeof CreateProductBody>;
export type UpdateProductInput = z.infer<typeof UpdateProductBody>;
export type StockMovementInput = z.infer<typeof StockMovementBody>;
export type ProductDto = z.infer<typeof Product>;
export type StockMovementDto = z.infer<typeof StockMovement>;
