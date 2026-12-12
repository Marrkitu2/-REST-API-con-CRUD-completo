import { loadConfig } from '../config/env.js';
import { createDb } from './knex.js';
import { seed } from './seeds/demo.js';

/*
 * Comandos de base de datos:
 *   npm run db:migrate    aplica las migraciones pendientes
 *   npm run db:rollback   deshace el último lote de migraciones
 *   npm run db:seed       carga los datos de ejemplo (borra los existentes)
 *   npm run db:reset      rollback total + migrate + seed
 */
const command = process.argv[2];
const db = createDb(loadConfig());

try {
  switch (command) {
    case 'migrate': {
      const [batch, done] = await db.migrate.latest();
      console.log(done.length ? `Lote ${batch}: ${done.join(', ')}` : 'La base de datos ya está al día');
      break;
    }
    case 'rollback': {
      const [batch, undone] = await db.migrate.rollback();
      console.log(undone.length ? `Deshecho el lote ${batch}: ${undone.join(', ')}` : 'No hay nada que deshacer');
      break;
    }
    case 'seed':
      await db.migrate.latest();
      await seed(db);
      console.log('Datos de ejemplo cargados. Admin: admin@example.com / Admin1234');
      break;
    case 'reset':
      await db.migrate.rollback(undefined, true);
      await db.migrate.latest();
      await seed(db);
      console.log('Base de datos recreada con datos de ejemplo');
      break;
    default:
      console.error('Uso: tsx src/db/cli.ts <migrate|rollback|seed|reset>');
      process.exitCode = 1;
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  await db.destroy();
}
