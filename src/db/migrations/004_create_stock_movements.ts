import type { Knex } from 'knex';

/** Histórico de entradas y salidas de stock: quién, cuánto y por qué. */
export async function up(knex: Knex): Promise<void> {
  await knex.schema.createTable('stock_movements', (table) => {
    table.increments('id').primary();
    table.integer('product_id').unsigned().notNullable().references('id').inTable('products').onDelete('CASCADE');
    table.integer('user_id').unsigned().nullable().references('id').inTable('users').onDelete('SET NULL');
    table.enu('type', ['in', 'out']).notNullable();
    table.integer('quantity').unsigned().notNullable();
    table.integer('stock_after').unsigned().notNullable();
    table.string('reason', 255).nullable();
    table.timestamp('created_at').notNullable().defaultTo(knex.fn.now());

    table.index(['product_id', 'created_at']);
  });
}

export async function down(knex: Knex): Promise<void> {
  await knex.schema.dropTable('stock_movements');
}
