import { pino } from 'pino';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config/env.js';
import { createDb, type Db } from '../src/db/knex.js';
import { seed } from '../src/db/seeds/demo.js';

/**
 * Crea una app de prueba con la base de datos recién migrada y los datos de
 * ejemplo. Por defecto usa SQLite en memoria (rápido, sin instalar nada).
 * En GitHub Actions se ejecuta además con DB_CLIENT=mysql2 contra un MySQL real.
 */
export async function createTestContext(): Promise<{ app: Express; db: Db; close: () => Promise<void> }> {
  const config = loadConfig({
    ...process.env,
    NODE_ENV: 'test',
    DB_CLIENT: process.env.DB_CLIENT ?? 'better-sqlite3',
    DB_FILENAME: ':memory:',
    JWT_SECRET: 'test-secret-que-tiene-mas-de-32-caracteres',
    BCRYPT_ROUNDS: '4',
  });
  const db = createDb(config);
  await db.migrate.rollback(undefined, true);
  await db.migrate.latest();
  await seed(db);

  const app = createApp({ db, config, logger: pino({ level: 'silent' }) });
  return { app, db, close: () => db.destroy() };
}

export async function loginAs(app: Express, who: 'admin' | 'customer'): Promise<string> {
  const credentials =
    who === 'admin'
      ? { email: 'admin@example.com', password: 'Admin1234' }
      : { email: 'cliente@example.com', password: 'Cliente1234' };
  const res = await request(app).post('/api/v1/auth/login').send(credentials).expect(200);
  return res.body.token;
}

export const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
