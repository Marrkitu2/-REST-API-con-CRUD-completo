import { ConflictError, NotFoundError, isUniqueViolation } from '../../shared/errors.js';
import { slugify, toDate } from '../../shared/slug.js';
import type { CategoriesRepository, CategoryRow } from './categories.repository.js';
import type { CategoryDto, CreateCategoryInput, UpdateCategoryInput } from './categories.schemas.js';

export function toCategoryDto(row: CategoryRow): CategoryDto {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    description: row.description ?? null,
    productCount: Number(row.product_count ?? 0),
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

/** Reglas de negocio de categorías. */
export function createCategoriesService(repo: CategoriesRepository) {
  async function getOrFail(id: number): Promise<CategoryRow> {
    const row = await repo.findById(id);
    if (!row) throw new NotFoundError('Categoría');
    return row;
  }

  async function assertUnique(name: string, slug: string, exceptId?: number) {
    if (await repo.findConflicting(name, slug, exceptId)) {
      throw new ConflictError(`Ya existe una categoría llamada "${name}"`);
    }
  }

  return {
    async list() {
      return { data: (await repo.findAll()).map(toCategoryDto) };
    },

    async get(id: number) {
      return toCategoryDto(await getOrFail(id));
    },

    async create(input: CreateCategoryInput) {
      const slug = slugify(input.name);
      await assertUnique(input.name, slug);
      try {
        const id = await repo.insert({ name: input.name, slug, description: input.description ?? null });
        return toCategoryDto(await getOrFail(id));
      } catch (error) {
        if (isUniqueViolation(error)) throw new ConflictError(`Ya existe una categoría llamada "${input.name}"`);
        throw error;
      }
    },

    async update(id: number, input: UpdateCategoryInput) {
      await getOrFail(id);
      const changes: Parameters<CategoriesRepository['update']>[1] = {};
      if (input.name !== undefined) {
        changes.name = input.name;
        changes.slug = slugify(input.name);
        await assertUnique(changes.name, changes.slug, id);
      }
      if (input.description !== undefined) changes.description = input.description ?? null;
      await repo.update(id, changes);
      return toCategoryDto(await getOrFail(id));
    },

    async remove(id: number) {
      await getOrFail(id);
      const products = await repo.countLiveProducts(id);
      if (products > 0) {
        throw new ConflictError(
          `La categoría tiene ${products} producto(s). Muévelos a otra categoría o elimínalos antes de borrarla`,
        );
      }
      await repo.delete(id);
    },
  };
}

export type CategoriesService = ReturnType<typeof createCategoriesService>;
