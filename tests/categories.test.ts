import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bearer, createTestContext, loginAs } from './helpers.js';

let ctx: Awaited<ReturnType<typeof createTestContext>>;
let admin: string;
let customer: string;

beforeAll(async () => {
  ctx = await createTestContext();
  admin = await loginAs(ctx.app, 'admin');
  customer = await loginAs(ctx.app, 'customer');
});
afterAll(() => ctx?.close());

describe('lectura pública', () => {
  it('lista las categorías ordenadas con su número de productos', async () => {
    const res = await request(ctx.app).get('/api/v1/categories').expect(200);
    expect(res.body.data.map((c: { name: string }) => c.name)).toEqual([
      'Almacenamiento',
      'Audio',
      'Monitores',
      'Periféricos',
    ]);
    expect(res.body.data.find((c: { slug: string }) => c.slug === 'perifericos').productCount).toBe(5);
  });

  it('devuelve una categoría o 404', async () => {
    await request(ctx.app).get('/api/v1/categories/1').expect(200);
    await request(ctx.app).get('/api/v1/categories/9999').expect(404);
    await request(ctx.app).get('/api/v1/categories/abc').expect(400);
  });
});

describe('gestión (solo administradores)', () => {
  it('exige iniciar sesión y rol de administrador', async () => {
    await request(ctx.app).post('/api/v1/categories').send({ name: 'Cables' }).expect(401);
    await request(ctx.app).post('/api/v1/categories').set(bearer(customer)).send({ name: 'Cables' }).expect(403);
  });

  it('crea, modifica y elimina una categoría', async () => {
    const created = await request(ctx.app)
      .post('/api/v1/categories')
      .set(bearer(admin))
      .send({ name: 'Cables y Adaptadores', description: 'HDMI, USB-C...' })
      .expect(201);
    expect(created.body).toMatchObject({ slug: 'cables-y-adaptadores', productCount: 0 });
    expect(created.headers.location).toBe(`/api/v1/categories/${created.body.id}`);

    const updated = await request(ctx.app)
      .patch(`/api/v1/categories/${created.body.id}`)
      .set(bearer(admin))
      .send({ name: 'Cables' })
      .expect(200);
    expect(updated.body).toMatchObject({ name: 'Cables', slug: 'cables', description: 'HDMI, USB-C...' });

    await request(ctx.app).delete(`/api/v1/categories/${created.body.id}`).set(bearer(admin)).expect(204);
    await request(ctx.app).get(`/api/v1/categories/${created.body.id}`).expect(404);
  });

  it('no permite nombres duplicados', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/categories')
      .set(bearer(admin))
      .send({ name: 'Audio' })
      .expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('no borra una categoría que todavía tiene productos', async () => {
    const res = await request(ctx.app).delete('/api/v1/categories/1').set(bearer(admin)).expect(409);
    expect(res.body.error.message).toMatch(/5 producto/);
  });

  it('permite borrar una categoría cuyos productos ya se eliminaron', async () => {
    const category = await request(ctx.app).post('/api/v1/categories').set(bearer(admin)).send({ name: 'Temporal' });
    const product = await request(ctx.app)
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({ name: 'Producto temporal', sku: 'TMP-001', price: 1, categoryId: category.body.id })
      .expect(201);
    await request(ctx.app).delete(`/api/v1/products/${product.body.id}`).set(bearer(admin)).expect(204);
    await request(ctx.app).delete(`/api/v1/categories/${category.body.id}`).set(bearer(admin)).expect(204);
  });

  it('rechaza una actualización vacía', async () => {
    await request(ctx.app).patch('/api/v1/categories/1').set(bearer(admin)).send({}).expect(400);
  });
});
