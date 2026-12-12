import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import type { Logger } from 'pino';
import swaggerUi from 'swagger-ui-express';
import type { Config } from './config/env.js';
import type { Db } from './db/knex.js';
import { buildOpenApiDocument } from './docs/openapi.js';
import { errorHandler, notFound } from './middlewares/error-handler.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createAuthService } from './modules/auth/auth.service.js';
import { createCategoriesRepository } from './modules/categories/categories.repository.js';
import { createCategoriesRouter } from './modules/categories/categories.routes.js';
import { createCategoriesService } from './modules/categories/categories.service.js';
import { createProductsRepository } from './modules/products/products.repository.js';
import { createProductsRouter } from './modules/products/products.routes.js';
import { createProductsService } from './modules/products/products.service.js';
import { VERSION } from './version.js';

interface AppDeps {
  db: Db;
  config: Config;
  logger: Logger;
}

/**
 * Construye la aplicación Express con sus dependencias (inyección de
 * dependencias): los tests crean la app con una base de datos en memoria
 * y el servidor real con MySQL, sin cambiar una línea del resto del código.
 */
export function createApp({ db, config, logger }: AppDeps) {
  const app = express();

  // ---------- Servicios ----------
  const authService = createAuthService(db, config);
  const categoriesService = createCategoriesService(createCategoriesRepository(db));
  const productsService = createProductsService(createProductsRepository(db));

  // ---------- Middlewares globales ----------
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(pinoHttp({ logger, autoLogging: config.NODE_ENV !== 'test' }));
  app.use(helmet({ contentSecurityPolicy: false })); // Swagger UI necesita estilos y scripts en línea
  app.use(cors({ origin: config.CORS_ORIGIN === '*' ? '*' : config.CORS_ORIGIN.split(',') }));
  app.use(express.json({ limit: '100kb' }));

  // ---------- Rutas ----------
  app.get('/', (_req, res) => {
    res.json({ name: 'Products API', version: VERSION, docs: '/docs', health: '/health' });
  });

  app.get('/health', async (_req, res) => {
    try {
      await db.raw('select 1');
      res.json({ status: 'ok', database: 'up', uptime: Math.round(process.uptime()) });
    } catch {
      res.status(503).json({ status: 'error', database: 'down' });
    }
  });

  const openApiDocument = buildOpenApiDocument(VERSION);
  app.get('/docs/openapi.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use(
    '/docs',
    swaggerUi.serve,
    swaggerUi.setup(openApiDocument, {
      customSiteTitle: 'Products API · Documentación',
      swaggerOptions: { persistAuthorization: true, displayRequestDuration: true },
    }),
  );

  const api = express.Router();
  api.use('/auth', createAuthRouter(authService, { rateLimitEnabled: config.NODE_ENV !== 'test' }));
  api.use('/categories', createCategoriesRouter(categoriesService, authService));
  api.use('/products', createProductsRouter(productsService, authService));
  app.use('/api/v1', api);

  // ---------- Errores ----------
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
