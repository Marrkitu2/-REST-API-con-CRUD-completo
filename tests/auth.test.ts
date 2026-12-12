import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestContext, loginAs } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestContext>>;

beforeAll(async () => {
  ctx = await createTestContext();
});
afterAll(() => ctx?.close());

describe('POST /api/v1/auth/register', () => {
  it('crea una cuenta de cliente y devuelve un token', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/auth/register')
      .send({ name: 'Ana García', email: 'Ana@Example.com', password: 'Secreta123' })
      .expect(201);

    expect(res.body.user).toMatchObject({ name: 'Ana García', email: 'ana@example.com', role: 'customer' });
    expect(res.body.user).not.toHaveProperty('password_hash');
    expect(res.body.token).toEqual(expect.any(String));
  });

  it('no permite registrar dos veces el mismo email', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/auth/register')
      .send({ name: 'Otra Ana', email: 'ana@example.com', password: 'Secreta123' })
      .expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('valida nombre, email y fortaleza de la contraseña', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/auth/register')
      .send({ name: 'A', email: 'no-es-un-email', password: 'corta' })
      .expect(400);

    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(paths).toEqual(expect.arrayContaining(['body.name', 'body.email', 'body.password']));
  });

  it('nadie puede registrarse como administrador', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/auth/register')
      .send({ name: 'Listillo', email: 'listillo@example.com', password: 'Secreta123', role: 'admin' })
      .expect(201);
    expect(res.body.user.role).toBe('customer');
  });
});

describe('POST /api/v1/auth/login', () => {
  it('inicia sesión sin distinguir mayúsculas en el email', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'ADMIN@example.com', password: 'Admin1234' })
      .expect(200);
    expect(res.body.user.role).toBe('admin');
  });

  it('da el mismo error si falla el email o la contraseña', async () => {
    const wrongPassword = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'admin@example.com', password: 'mala1234' })
      .expect(401);
    const unknownEmail = await request(ctx.app)
      .post('/api/v1/auth/login')
      .send({ email: 'nadie@example.com', password: 'mala1234' })
      .expect(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
  });
});

describe('GET /api/v1/auth/me', () => {
  it('devuelve el usuario del token', async () => {
    const token = await loginAs(ctx.app, 'customer');
    const res = await request(ctx.app).get('/api/v1/auth/me').set(bearer(token)).expect(200);
    expect(res.body).toMatchObject({ email: 'cliente@example.com', role: 'customer' });
  });

  it('rechaza peticiones sin token, con formato incorrecto o con token falso', async () => {
    await request(ctx.app).get('/api/v1/auth/me').expect(401);
    await request(ctx.app).get('/api/v1/auth/me').set('Authorization', 'Token abc').expect(401);
    const forged = jwt.sign({ role: 'admin' }, 'otro-secreto-cualquiera-de-32-caracteres', { subject: '1' });
    await request(ctx.app).get('/api/v1/auth/me').set(bearer(forged)).expect(401);
  });

  it('avisa cuando el token ha caducado', async () => {
    const expired = jwt.sign({ role: 'admin' }, 'test-secret-que-tiene-mas-de-32-caracteres', {
      subject: '1',
      expiresIn: -10,
    });
    const res = await request(ctx.app).get('/api/v1/auth/me').set(bearer(expired)).expect(401);
    expect(res.body.error.message).toMatch(/caducado/);
  });
});
