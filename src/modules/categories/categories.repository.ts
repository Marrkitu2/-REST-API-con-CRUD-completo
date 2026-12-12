import type { Db } from '../../db/knex.js';

export interface CategoryRow {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  created_at: unknown;
  updated_at: unknown;
  product_count: number | string;
}

/** Acceso a datos de categorías: solo consultas SQL, sin reglas de negocio. */
export function createCategoriesRepository(db: Db) {
  // Número de productos visibles (activos y no borrados) de cada categoría.
  const productCount = db('products')
    .count('*')
    .whereRaw('products.category_id = categories.id')
    .whereNull('products.deleted_at')
    .where('products.is_active', true)
    .as('product_count');

  const baseQuery = () => db('categories').select('categories.*', productCount);

  return {
    findAll(): Promise<CategoryRow[]> {
      return baseQuery().orderBy('categories.name', 'asc');
    },

    findById(id: number): Promise<CategoryRow | undefined> {
      return baseQuery().where('categories.id', id).first();
    },

    async findConflicting(name: string, slug: string, exceptId?: number) {
      const query = db('categories').where((q) => q.where('name', name).orWhere('slug', slug));
      if (exceptId) query.whereNot('id', exceptId);
      return query.first();
    },

    async insert(data: { name: string; slug: string; description: string | null }): Promise<number> {
      const [id] = await db('categories').insert(data);
      return Number(id);
    },

    update(id: number, data: Partial<{ name: string; slug: string; description: string | null }>) {
      return db('categories')
        .where({ id })
        .update({ ...data, updated_at: db.fn.now() });
    },

    async countLiveProducts(id: number): Promise<number> {
      const row = await db('products').where({ category_id: id }).whereNull('deleted_at').count({ total: '*' }).first();
      return Number(row?.total ?? 0);
    },

    /**
     * Borra la categoría. Los productos ya eliminados (borrado lógico) que
     * aún apuntan a ella se desvinculan en la misma transacción.
     */
    delete(id: number) {
      return db.transaction(async (trx) => {
        await trx('products').where({ category_id: id }).whereNotNull('deleted_at').update({ category_id: null });
        await trx('categories').where({ id }).delete();
      });
    },
  };
}

export type CategoriesRepository = ReturnType<typeof createCategoriesRepository>;
