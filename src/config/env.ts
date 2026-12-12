import 'dotenv/config';
import { z } from 'zod';

/**
 * Configuración leída de variables de entorno y validada al arrancar.
 * Si falta algo obligatorio, la API no llega a arrancar y dice qué falta.
 */
const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DB_CLIENT: z.enum(['mysql2', 'better-sqlite3']).default('mysql2'),
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().default('products_api'),
  /** Conexión cifrada (TLS) con MySQL, recomendado en producción. */
  DB_SSL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /**
   * MySQL 8 autentica con caching_sha2_password: sin TLS, el cliente necesita
   * pedir la clave pública del servidor. Actívalo solo en redes privadas
   * (Docker Compose, CI). En producción usa DB_SSL=true.
   */
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  /** Solo para SQLite: ruta del fichero o ":memory:". */
  DB_FILENAME: z.string().default(':memory:'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET debe tener al menos 32 caracteres'),
  JWT_EXPIRES_IN: z.string().default('1h'),
  BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(10),

  CORS_ORIGIN: z.string().default('*'),
  /** Carga los datos de ejemplo al arrancar si la base de datos está vacía (útil con Docker). */
  SEED_DEMO_DATA: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type Config = z.infer<typeof EnvSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Configuración no válida:\n${problems.join('\n')}`);
  }
  return result.data;
}
