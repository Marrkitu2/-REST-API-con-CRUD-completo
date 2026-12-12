import type { AuthUser } from '../auth/auth.types.js';
import { AppError, ConflictError, NotFoundError, ValidationError, isUniqueViolation } from '../../shared/errors.js';
import { paginationMeta, type Pagination } from '../../shared/pagination.js';
import { slugify, toBool, toDate } from '../../shared/slug.js';
import type { MovementRow, ProductFilters, ProductRow, ProductsRepository, ProductWrite } from './products.repository.js';
import type {
  CreateProductInput,
  ProductDto,
  ProductQueryInput,
  StockMovementDto,
  StockMovementInput,
  UpdateProductInput,
} from './products.schemas.js';

const toCents = (euros: number) => Math.round(euros * 100);

export function toProductDto(row: ProductRow): ProductDto {
  const stock = Number(row.stock);
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    sku: row.sku,
    description: row.description ?? null,
    price: Number(row.price_cents) / 100,
    stock,
    inStock: stock > 0,
    isActive: toBool(row.is_active),
    imageUrl: row.image_url ?? null,
    category: row.category_id ? { id: row.category_id, name: row.category_name!, slug: row.category_slug! } : null,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

export function toMovementDto(row: MovementRow): StockMovementDto {
  return {
    id: row.id,
    type: row.type,
    quantity: Number(row.quantity),
    stockAfter: Number(row.stock_after),
    reason: row.reason ?? null,
    user: row.user_id ? { id: row.user_id, name: row.user_name ?? '' } : null,
    createdAt: toDate(row.created_at),
  };
}

/** Reglas de negocio de productos. */
export function createProductsService(repo: ProductsRepository) {
  const isAdmin = (user?: AuthUser) => user?.role === 'admin';

  async function getOrFail(id: number, user?: AuthUser): Promise<ProductRow> {
    const row = await repo.findById(id);
    // Un producto desactivado solo lo ve un administrador.
    if (!row || (!toBool(row.is_active) && !isAdmin(user))) throw new NotFoundError('Producto');
    return row;
  }

  /** Genera un slug libre: "teclado", "teclado-2", "teclado-3"... */
  async function uniqueSlug(name: string, exceptId?: number): Promise<string> {
    const base = slugify(name) || 'producto';
    let slug = base;
    for (let n = 2; await repo.slugExists(slug, exceptId); n++) slug = `${base}-${n}`;
    return slug;
  }

  async function assertSkuFree(sku: string, exceptId?: number) {
    if (await repo.findBySku(sku, exceptId)) throw new ConflictError(`Ya existe un producto con el SKU "${sku}"`);
  }

  async function assertCategory(categoryId: number | null | undefined) {
    if (categoryId && !(await repo.categoryExists(categoryId))) {
      throw new ValidationError([{ path: 'body.categoryId', message: `La categoría ${categoryId} no existe` }]);
    }
  }

  return {
    async list(query: ProductQueryInput, user?: AuthUser) {
      const filters: ProductFilters = {
        search: query.q || undefined,
        minPriceCents: query.minPrice !== undefined ? toCents(query.minPrice) : undefined,
        maxPriceCents: query.maxPrice !== undefined ? toCents(query.maxPrice) : undefined,
        inStock: query.inStock,
        includeInactive: Boolean(query.includeInactive) && isAdmin(user),
      };
      if (query.category !== undefined) {
        if (/^\d+$/.test(query.category)) filters.categoryId = Number(query.category);
        else filters.categorySlug = query.category;
      }

      const pagination: Pagination = { page: query.page, limit: query.limit };
      const { rows, total } = await repo.findMany(filters, pagination, query.sort);
      return { data: rows.map(toProductDto), meta: paginationMeta(pagination, total) };
    },

    async get(id: number, user?: AuthUser) {
      return toProductDto(await getOrFail(id, user));
    },

    async create(input: CreateProductInput, user: AuthUser) {
      await assertSkuFree(input.sku);
      await assertCategory(input.categoryId);
      try {
        const id = await repo.insert(
          {
            name: input.name,
            slug: await uniqueSlug(input.name),
            sku: input.sku,
            description: input.description ?? null,
            price_cents: toCents(input.price),
            stock: input.stock,
            category_id: input.categoryId ?? null,
            is_active: input.isActive,
            image_url: input.imageUrl ?? null,
          },
          { userId: user.id },
        );
        return toProductDto(await getOrFail(id, user));
      } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictError(`Ya existe un producto con el SKU "${input.sku}"`);
        throw error;
      }
    },

    async update(id: number, input: UpdateProductInput, user: AuthUser) {
      await getOrFail(id, user);
      const changes: ProductWrite = {};

      if (input.name !== undefined) {
        changes.name = input.name;
        changes.slug = await uniqueSlug(input.name, id);
      }
      if (input.sku !== undefined) {
        await assertSkuFree(input.sku, id);
        changes.sku = input.sku;
      }
      if (input.description !== undefined) changes.description = input.description ?? null;
      if (input.price !== undefined) changes.price_cents = toCents(input.price);
      if (input.categoryId !== undefined) {
        await assertCategory(input.categoryId);
        changes.category_id = input.categoryId ?? null;
      }
      if (input.isActive !== undefined) changes.is_active = input.isActive;
      if (input.imageUrl !== undefined) changes.image_url = input.imageUrl ?? null;

      try {
        await repo.update(id, changes);
      } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictError(`Ya existe un producto con el SKU "${input.sku}"`);
        throw error;
      }
      return toProductDto(await getOrFail(id, user));
    },

    async remove(id: number, user: AuthUser) {
      await getOrFail(id, user);
      await repo.softDelete(id);
    },

    async adjustStock(id: number, input: StockMovementInput, user: AuthUser) {
      const current = await getOrFail(id, user);
      const result = await repo.adjustStock(id, input.type, input.quantity, user.id, input.reason ?? null);
      if (!result) {
        throw new AppError(
          409,
          'INSUFFICIENT_STOCK',
          `Stock insuficiente: hay ${current.stock} unidades y se quieren retirar ${input.quantity}`,
        );
      }
      return { product: toProductDto(result.product), movement: toMovementDto(result.movement) };
    },

    async movements(id: number, pagination: Pagination, user: AuthUser) {
      await getOrFail(id, user);
      const { rows, total } = await repo.findMovements(id, pagination);
      return { data: rows.map(toMovementDto), meta: paginationMeta(pagination, total) };
    },
  };
}

export type ProductsService = ReturnType<typeof createProductsService>;
