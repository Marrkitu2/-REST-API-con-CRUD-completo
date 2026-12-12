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

const list = (query = '', token?: string) => {
  const req = request(ctx.app).get(`/api/v1/products${query}`);
  return token ? req.set(bearer(token)) : req;
};
const names = (body: { data: { name: string }[] }) => body.data.map((p) => p.name);

describe('GET /api/v1/products', () => {
  it('pagina los resultados', async () => {
    const res = await list('?limit=4&page=2').expect(200);
    expect(res.body.data).toHaveLength(4);
    expect(res.body.meta).toEqual({ page: 2, limit: 4, total: 15, totalPages: 4 });
  });

  it('busca en nombre, descripción y SKU sin distinguir mayúsculas', async () => {
    expect(names((await list('?q=ssd')).body)).toHaveLength(2);
    expect(names((await list('?q=MS-MX')).body)).toEqual(['Ratón ergonómico MX']);
    expect(names((await list('?q=streaming')).body)).toEqual(['Micrófono USB de condensador']);
  });

  it('trata los comodines de SQL como texto normal', async () => {
    expect((await list('?q=%25').expect(200)).body.data).toHaveLength(0); // "%"
  });

  it('filtra por categoría (id o slug), precio y stock', async () => {
    const bySlug = await list('?category=audio');
    const byId = await list(`?category=${bySlug.body.data[0].category.id}`);
    expect(bySlug.body.meta.total).toBe(3);
    expect(names(byId.body)).toEqual(names(bySlug.body));

    const range = await list('?minPrice=50&maxPrice=100&sort=price');
    expect(range.body.data.every((p: { price: number }) => p.price >= 50 && p.price <= 100)).toBe(true);

    expect(names((await list('?inStock=false')).body).sort()).toEqual(['Tarjeta microSD 256 GB', 'Webcam Full HD']);
    expect((await list('?inStock=true')).body.meta.total).toBe(13);
  });

  it('ordena por precio ascendente y descendente', async () => {
    const asc = (await list('?sort=price&limit=100')).body.data.map((p: { price: number }) => p.price);
    const desc = (await list('?sort=-price&limit=100')).body.data.map((p: { price: number }) => p.price);
    expect(asc).toEqual([...asc].sort((a, b) => a - b));
    expect(desc).toEqual([...asc].reverse());
    expect(desc[0]).toBe(249);
  });

  it('valida los parámetros de la consulta', async () => {
    const res = await list('?limit=500&sort=precio&minPrice=-1').expect(400);
    const paths = res.body.error.details.map((d: { path: string }) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['query.limit', 'query.sort', 'query.minPrice']));
    await list('?minPrice=100&maxPrice=10').expect(400);
  });
});

describe('productos desactivados y borrados', () => {
  it('un producto desactivado solo lo ve un administrador', async () => {
    await request(ctx.app).patch('/api/v1/products/2').set(bearer(admin)).send({ isActive: false }).expect(200);

    await request(ctx.app).get('/api/v1/products/2').expect(404);
    await request(ctx.app).get('/api/v1/products/2').set(bearer(customer)).expect(404);
    await request(ctx.app).get('/api/v1/products/2').set(bearer(admin)).expect(200);

    expect((await list()).body.meta.total).toBe(14);
    expect((await list('?includeInactive=true', customer)).body.meta.total).toBe(14); // un cliente no puede
    expect((await list('?includeInactive=true', admin)).body.meta.total).toBe(15);

    await request(ctx.app).patch('/api/v1/products/2').set(bearer(admin)).send({ isActive: true }).expect(200);
  });
});

describe('CRUD de productos', () => {
  it('solo un administrador puede crear productos', async () => {
    const body = { name: 'Lámpara LED', sku: 'LED-01', price: 19.99 };
    await request(ctx.app).post('/api/v1/products').send(body).expect(401);
    await request(ctx.app).post('/api/v1/products').set(bearer(customer)).send(body).expect(403);
  });

  it('crea un producto, genera el slug y registra el stock inicial', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({ name: 'Lámpara de escritorio LED', sku: 'led-lamp-01', price: 19.99, stock: 10, categoryId: 1 })
      .expect(201);

    expect(res.body).toMatchObject({
      slug: 'lampara-de-escritorio-led',
      sku: 'LED-LAMP-01', // se normaliza a mayúsculas
      price: 19.99,
      stock: 10,
      inStock: true,
      category: { slug: 'perifericos' },
    });

    const movements = await request(ctx.app)
      .get(`/api/v1/products/${res.body.id}/stock-movements`)
      .set(bearer(admin))
      .expect(200);
    expect(movements.body.data).toEqual([
      expect.objectContaining({ type: 'in', quantity: 10, stockAfter: 10, reason: 'Stock inicial' }),
    ]);
  });

  it('no repite slugs aunque se repita el nombre', async () => {
    const res = await request(ctx.app)
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({ name: 'Lámpara de escritorio LED', sku: 'LED-LAMP-02', price: 21 })
      .expect(201);
    expect(res.body.slug).toBe('lampara-de-escritorio-led-2');
  });

  it('rechaza SKU duplicados, categorías inexistentes y precios con más de 2 decimales', async () => {
    await request(ctx.app)
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({ name: 'Duplicado', sku: 'KB-K8-ES', price: 10 })
      .expect(409);

    const res = await request(ctx.app)
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({ name: 'Sin categoría', sku: 'NOCAT-1', price: 10.999, categoryId: 999 })
      .expect(400);
    expect(res.body.error.details[0].path).toBe('body.price');

    await request(ctx.app)
      .post('/api/v1/products')
      .set(bearer(admin))
      .send({ name: 'Sin categoría', sku: 'NOCAT-1', price: 10, categoryId: 999 })
      .expect(400);
  });

  it('actualiza solo los campos enviados y no deja tocar el stock directamente', async () => {
    const res = await request(ctx.app)
      .patch('/api/v1/products/1')
      .set(bearer(admin))
      .send({ price: 59.9, categoryId: null })
      .expect(200);
    expect(res.body).toMatchObject({ name: 'Teclado mecánico K8', price: 59.9, category: null });

    const rejected = await request(ctx.app).patch('/api/v1/products/1').set(bearer(admin)).send({ stock: 1 }).expect(400);
    expect(rejected.body.error.details[0].message).toMatch(/stock/);
  });

  it('el borrado es lógico: desaparece de la API pero el SKU sigue reservado', async () => {
    await request(ctx.app).delete('/api/v1/products/3').set(bearer(admin)).expect(204);
    await request(ctx.app).get('/api/v1/products/3').set(bearer(admin)).expect(404);
    await request(ctx.app).delete('/api/v1/products/3').set(bearer(admin)).expect(404);
    expect(names((await list('?q=alfombrilla')).body)).toEqual([]);

    const row = await ctx.db('products').where({ id: 3 }).first();
    expect(row.deleted_at).not.toBeNull();
  });
});

describe('inventario', () => {
  const move = (id: number, body: object, token = admin) =>
    request(ctx.app).post(`/api/v1/products/${id}/stock`).set(bearer(token)).send(body);

  it('registra entradas y salidas con su motivo y usuario', async () => {
    const out = await move(5, { type: 'out', quantity: 3, reason: 'Pedido #1042' }).expect(201);
    expect(out.body.product.stock).toBe(15);
    expect(out.body.movement).toMatchObject({
      type: 'out',
      quantity: 3,
      stockAfter: 15,
      reason: 'Pedido #1042',
      user: { name: 'Admin Demo' },
    });

    const entry = await move(5, { type: 'in', quantity: 5 }).expect(201);
    expect(entry.body.product.stock).toBe(20);
  });

  it('nunca deja el stock en negativo', async () => {
    const res = await move(5, { type: 'out', quantity: 21 }).expect(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await request(ctx.app).get('/api/v1/products/5')).body.stock).toBe(20);
  });

  it('aguanta salidas simultáneas sin vender más de lo que hay', async () => {
    // 20 unidades y 8 peticiones a la vez de 5 unidades: solo 4 pueden salir bien.
    const results = await Promise.all(Array.from({ length: 8 }, () => move(5, { type: 'out', quantity: 5 })));
    const statuses = results.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(4);
    expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    expect((await request(ctx.app).get('/api/v1/products/5')).body).toMatchObject({ stock: 0, inStock: false });
  });

  it('el histórico está paginado y es solo para administradores', async () => {
    await request(ctx.app).get('/api/v1/products/5/stock-movements').set(bearer(customer)).expect(403);
    const res = await request(ctx.app)
      .get('/api/v1/products/5/stock-movements?limit=2')
      .set(bearer(admin))
      .expect(200);
    expect(res.body.meta.total).toBe(7); // inicial + 2 + 4 salidas simultáneas
    expect(res.body.data).toHaveLength(2);
    expect(res.body.data[0].stockAfter).toBe(0); // el más reciente primero
  });

  it('valida el tipo y la cantidad', async () => {
    await move(5, { type: 'robo', quantity: 0 }).expect(400);
    await move(9999, { type: 'in', quantity: 1 }).expect(404);
  });
});
