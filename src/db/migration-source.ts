import type { Knex } from 'knex';
import * as createUsers from './migrations/001_create_users.js';
import * as createCategories from './migrations/002_create_categories.js';
import * as createProducts from './migrations/003_create_products.js';
import * as createStockMovements from './migrations/004_create_stock_movements.js';

/**
 * Las migraciones se importan explícitamente en lugar de leerse de una carpeta:
 * así funcionan igual con tsx (desarrollo), con el build compilado y en los tests.
 * Para añadir una, crea el fichero y añádelo al final de esta lista.
 */
const migrations: Record<string, Knex.Migration> = {
  '001_create_users': createUsers,
  '002_create_categories': createCategories,
  '003_create_products': createProducts,
  '004_create_stock_movements': createStockMovements,
};

export const migrationSource: Knex.MigrationSource<string> = {
  getMigrations: async () => Object.keys(migrations),
  getMigrationName: (name) => name,
  getMigration: async (name) => {
    const migration = migrations[name];
    if (!migration) throw new Error(`Migración desconocida: ${name}`);
    return migration;
  },
};
