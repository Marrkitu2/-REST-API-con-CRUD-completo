import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTestContext } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestContext>>;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(() => ctx?.close());

describe('aplicación', () => {
  it('GET /health comprueba la base de datos', async () => {
    const res = await request(ctx.app).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', database: 'up' });
  });

  it('responde 404 en JSON para rutas que no existen', async () => {
    const res = await request(ctx.app).get('/api/v1/no-existe').expect(404);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('responde 400 si el JSON está mal formado', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email": ')
      .expect(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  it('incluye cabeceras de seguridad y no revela la tecnología', async () => {
    const res = await request(ctx.app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('publica la documentación OpenAPI con todas las rutas', async () => {
    const res = await request(ctx.app).get('/docs/openapi.json').expect(200);
    expect(res.body.openapi).toBe('3.1.0');
    expect(Object.keys(res.body.paths)).toEqual(
      expect.arrayContaining([
        '/api/v1/auth/login',
        '/api/v1/products',
        '/api/v1/products/{id}',
        '/api/v1/products/{id}/stock',
        '/api/v1/categories/{id}',
      ]),
    );
    expect(res.body.components.securitySchemes.bearerAuth.scheme).toBe('bearer');
    await request(ctx.app).get('/docs/').expect(200);
  });
});
