import knex, { type Knex } from 'knex';
import type { Config } from '../config/env.js';
import { migrationSource } from './migration-source.js';

/**
 * Crea la conexión. En producción y desarrollo se usa MySQL (mysql2);
 * los tests pueden usar SQLite en memoria para ir más rápido. Gracias a Knex,
 * el mismo código y las mismas migraciones funcionan con los dos.
 */
export function createDb(config: Config): Knex {
  if (config.DB_CLIENT === 'better-sqlite3') {
    return knex({
      client: 'better-sqlite3',
      connection: { filename: config.DB_FILENAME },
      useNullAsDefault: true,
      pool: {
        // Una sola conexión: SQLite escribe de una en una y, en memoria, cada
        // conexión nueva sería una base de datos distinta.
        min: 1,
        max: 1,
        // SQLite no aplica claves foráneas salvo que se active en cada conexión.
        afterCreate: (conn: { pragma: (sql: string) => void }, done: (err: Error | null) => void) => {
          conn.pragma('foreign_keys = ON');
          done(null);
        },
      },
      migrations: { migrationSource },
    });
  }

  // allowPublicKeyRetrieval es una opción de mysql2 que los tipos de Knex aún no incluyen.
  const connection = {
    host: config.DB_HOST,
    port: config.DB_PORT,
    user: config.DB_USER,
    password: config.DB_PASSWORD,
    database: config.DB_NAME,
    charset: 'utf8mb4',
    timezone: 'Z',
    ...(config.DB_SSL ? { ssl: { rejectUnauthorized: true } } : {}),
    allowPublicKeyRetrieval: config.DB_ALLOW_PUBLIC_KEY_RETRIEVAL,
  } as Knex.MySql2ConnectionConfig;

  return knex({
    client: 'mysql2',
    connection,
    pool: { min: 0, max: 10 },
    migrations: { migrationSource },
  });
}

export type Db = Knex;
