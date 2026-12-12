import type { Knex } from 'knex';

export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('products', (table) => {
    table.increments('id').primary();
    table.string('name', 150).notNullable();
    table.string('slug', 180).notNullable().unique();
    table.string('sku', 40).notNullable().unique();
    table.text('description').nullable();
    // El precio se guarda en céntimos (entero) para evitar errores de redondeo con decimales.
    table.integer('price_cents').unsigned().notNullable();
    table.integer('stock').unsigned().notNullable().defaultTo(0);
    table.boolean('is_active').notNullable().defaultTo(true);
    table.string('image_url', 500).nullable();
    table
      .integer('category_id')
      .unsigned()
      .nullable()
      .references('id')
      .inTable('categories')
      .onDelete('RESTRICT');
    table.timestamps(true, true);
    // Borrado lógico: el producto deja de verse pero se conserva el histórico.
    table.timestamp('deleted_at').nullable();

    table.index(['category_id']);
    table.index(['deleted_at', 'is_active']);
    table.index(['price_cents']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('products');
}
