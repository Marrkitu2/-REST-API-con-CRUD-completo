import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createDb } from './db/knex.js';
import { seed } from './db/seeds/demo.js';
import { createLogger } from './logger.js';

const config = loadConfig();
const logger = createLogger(config);
const db = createDb(config);

// Espera a la base de datos: en Docker o en la nube puede tardar unos segundos
// más que la API en estar lista.
for (let attempt = 1; ; attempt++) {
  try {
    await db.raw('select 1');
    break;
  } catch (error) {
    if (attempt >= 15) throw error;
    logger.warn(`Base de datos no disponible (intento ${attempt}/15), reintentando en 2 s...`);
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

// Aplica las migraciones pendientes al arrancar: la base de datos siempre
// tiene la estructura que espera esta versión del código.
await db.migrate.latest();

if (config.SEED_DEMO_DATA && !(await db('users').first())) {
  await seed(db);
  logger.info('Base de datos vacía: cargados los datos de ejemplo (admin@example.com / Admin1234)');
}

const app = createApp({ db, config, logger });
const server = app.listen(config.PORT, () => {
  logger.info(`API escuchando en http://localhost:${config.PORT} · documentación en /docs`);
});

// Cierre ordenado: deja terminar las peticiones en curso y cierra la conexión a la base de datos.
async function shutdown(signal: string) {
  logger.info(`${signal} recibido, cerrando...`);
  server.close(async () => {
    await db.destroy();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
