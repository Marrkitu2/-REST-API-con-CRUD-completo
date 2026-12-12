import type { Knex } from 'knex';
import type { Db } from '../../db/knex.js';
import { offsetOf, type Pagination } from '../../shared/pagination.js';

export interface ProductRow {
  id: number;
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  price_cents: number;
  stock: number;
  is_active: number | boolean;
  image_url: string | null;
  category_id: number | null;
  category_name: string | null;
  category_slug: string | null;
  created_at: unknown;
  updated_at: unknown;
  deleted_at: unknown;
}

export interface MovementRow {
  id: number;
  type: 'in' | 'out';
  quantity: number;
  stock_after: number;
  reason: string | null;
  user_id: number | null;
  user_name: string | null;
  created_at: unknown;
}

export interface ProductFilters {
  search?: string;
  categoryId?: number;
  categorySlug?: string;
  minPriceCents?: number;
  maxPriceCents?: number;
  inStock?: boolean;
  includeInactive: boolean;
}

export type ProductWrite = Partial<{
  name: string;
  slug: string;
  sku: string;
  description: string | null;
  price_cents: number;
  stock: number;
  category_id: number | null;
  is_active: boolean;
  image_url: string | null;
}>;

const SORT_COLUMNS = {
  name: 'products.name',
  price: 'products.price_cents',
  stock: 'products.stock',
  createdAt: 'products.created_at',
} as const;

/**
 * Escapa los comodines de LIKE para que "50%" se busque literalmente. Se usa
 * "!" como carácter de escape porque la barra invertida no se comporta igual
 * en MySQL y en SQLite.
 */
function likePattern(text: string): string {
  return `%${text.replace(/[!%_]/g, (c) => `!${c}`)}%`;
}

/** Acceso a datos de productos: consultas SQL con Knex, sin reglas de negocio. */
export function createProductsRepository(db: Db) {
  function selectWithCategory(query: Knex.QueryBuilder) {
    return query
      .select('products.*', 'categories.name as category_name', 'categories.slug as category_slug')
      .leftJoin('categories', 'categories.id', 'products.category_id');
  }

  function applyFilters(query: Knex.QueryBuilder, filters: ProductFilters) {
    query.whereNull('products.deleted_at');
    if (!filters.includeInactive) query.where('products.is_active', true);
    if (filters.search) {
      const pattern = likePattern(filters.search);
      query.where((q) =>
        q
          .whereRaw("products.name LIKE ? ESCAPE '!'", [pattern])
          .orWhereRaw("products.description LIKE ? ESCAPE '!'", [pattern])
          .orWhereRaw("products.sku LIKE ? ESCAPE '!'", [pattern]),
      );
    }
    if (filters.categoryId !== undefined) query.where('products.category_id', filters.categoryId);
    if (filters.categorySlug !== undefined) query.where('categories.slug', filters.categorySlug);
    if (filters.minPriceCents !== undefined) query.where('products.price_cents', '>=', filters.minPriceCents);
    if (filters.maxPriceCents !== undefined) query.where('products.price_cents', '<=', filters.maxPriceCents);
    if (filters.inStock === true) query.where('products.stock', '>', 0);
    if (filters.inStock === false) query.where('products.stock', 0);
    return query;
  }

  return {
    async findMany(filters: ProductFilters, pagination: Pagination, sort: string) {
      const descending = sort.startsWith('-');
      const column = SORT_COLUMNS[sort.replace(/^-/, '') as keyof typeof SORT_COLUMNS];

      const countQuery = applyFilters(
        db('products').leftJoin('categories', 'categories.id', 'products.category_id'),
        filters,
      ).count({ total: 'products.id' });

      const rowsQuery = applyFilters(selectWithCategory(db('products')), filters)
        .orderBy(column, descending ? 'desc' : 'asc')
        .orderBy('products.id', descending ? 'desc' : 'asc') // orden estable entre páginas
        .limit(pagination.limit)
        .offset(offsetOf(pagination));

      const [[{ total }], rows] = await Promise.all([countQuery, rowsQuery]);
      return { rows: rows as ProductRow[], total: Number(total) };
    },

    /** Devuelve el producto si no está borrado (activo o no). */
    findById(id: number, trx: Knex | Knex.Transaction = db): Promise<ProductRow | undefined> {
      return selectWithCategory(trx('products')).where('products.id', id).whereNull('products.deleted_at').first();
    },

    findBySku(sku: string, exceptId?: number) {
      const query = db('products').where({ sku });
      if (exceptId) query.whereNot('id', exceptId);
      return query.first();
    },

    async slugExists(slug: string, exceptId?: number): Promise<boolean> {
      const query = db('products').where({ slug });
      if (exceptId) query.whereNot('id', exceptId);
      return Boolean(await query.first());
    },

    async categoryExists(id: number): Promise<boolean> {
      return Boolean(await db('categories').where({ id }).first());
    },

    async findCategoryIdBySlug(slug: string): Promise<number | undefined> {
      const row = await db('categories').where({ slug }).first('id');
      return row?.id;
    },

    async insert(data: ProductWrite, initialStockMovement?: { userId: number }) {
      return db.transaction(async (trx) => {
        const [id] = await trx('products').insert(data);
        const productId = Number(id);
        // El stock inicial también queda registrado en el histórico.
        if (initialStockMovement && data.stock && data.stock > 0) {
          await trx('stock_movements').insert({
            product_id: productId,
            user_id: initialStockMovement.userId,
            type: 'in',
            quantity: data.stock,
            stock_after: data.stock,
            reason: 'Stock inicial',
          });
        }
        return productId;
      });
    },

    update(id: number, data: ProductWrite) {
      return db('products')
        .where({ id })
        .whereNull('deleted_at')
        .update({ ...data, updated_at: db.fn.now() });
    },

    softDelete(id: number) {
      return db('products')
        .where({ id })
        .whereNull('deleted_at')
        .update({ deleted_at: db.fn.now(), updated_at: db.fn.now() });
    },

    /**
     * Mueve stock de forma atómica dentro de una transacción. La condición
     * "stock >= cantidad" va en el propio UPDATE, así dos peticiones a la vez
     * nunca pueden dejar el stock en negativo.
     * Devuelve null si no había stock suficiente.
     */
    adjustStock(productId: number, type: 'in' | 'out', quantity: number, userId: number, reason: string | null) {
      return db.transaction(async (trx) => {
        const delta = type === 'in' ? quantity : -quantity;
        const query = trx('products').where({ id: productId }).whereNull('deleted_at');
        if (type === 'out') query.where('stock', '>=', quantity);
        const updated = await query.update({ stock: trx.raw('stock + ?', [delta]), updated_at: trx.fn.now() });
        if (updated === 0) return null;

        const product = await selectWithCategory(trx('products')).where('products.id', productId).first();
        const [movementId] = await trx('stock_movements').insert({
          product_id: productId,
          user_id: userId,
          type,
          quantity,
          stock_after: product.stock,
          reason,
        });
        const movement = await movementsQuery(trx).where('stock_movements.id', movementId).first();
        return { product: product as ProductRow, movement: movement as MovementRow };
      });
    },

    async findMovements(productId: number, pagination: Pagination) {
      const [[{ total }], rows] = await Promise.all([
        db('stock_movements').where({ product_id: productId }).count({ total: '*' }),
        movementsQuery(db)
          .where('stock_movements.product_id', productId)
          .orderBy('stock_movements.id', 'desc')
          .limit(pagination.limit)
          .offset(offsetOf(pagination)),
      ]);
      return { rows: rows as MovementRow[], total: Number(total) };
    },
  };
}

function movementsQuery(db: Knex | Knex.Transaction) {
  return db('stock_movements')
    .select('stock_movements.*', 'users.name as user_name')
    .leftJoin('users', 'users.id', 'stock_movements.user_id');
}

export type ProductsRepository = ReturnType<typeof createProductsRepository>;
