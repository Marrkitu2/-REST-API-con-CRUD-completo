import bcrypt from 'bcryptjs';
import type { Knex } from 'knex';
import { slugify } from '../../shared/slug.js';

/*
 * Datos de ejemplo para probar la API nada más arrancarla.
 * ¡Solo para desarrollo! Las contraseñas de estos usuarios son públicas.
 */
export const DEMO_USERS = [
  { name: 'Admin Demo', email: 'admin@example.com', password: 'Admin1234', role: 'admin' },
  { name: 'Cliente Demo', email: 'cliente@example.com', password: 'Cliente1234', role: 'customer' },
] as const;

const CATEGORIES = [
  { name: 'Periféricos', description: 'Teclados, ratones y accesorios para el escritorio' },
  { name: 'Monitores', description: 'Pantallas para trabajar y jugar' },
  { name: 'Almacenamiento', description: 'Discos SSD, memorias USB y tarjetas' },
  { name: 'Audio', description: 'Auriculares, altavoces y micrófonos' },
];

const PRODUCTS: [category: string, name: string, sku: string, price: number, stock: number, description: string][] = [
  ['Periféricos', 'Teclado mecánico K8', 'KB-K8-ES', 69.9, 25, 'Teclado mecánico inalámbrico con distribución española y switches marrones.'],
  ['Periféricos', 'Ratón ergonómico MX', 'MS-MX-ERG', 49.99, 40, 'Ratón vertical ergonómico con 6 botones programables.'],
  ['Periféricos', 'Alfombrilla XL', 'MP-XL-01', 14.5, 120, 'Alfombrilla de escritorio 90x40 cm con base antideslizante.'],
  ['Periféricos', 'Webcam Full HD', 'WC-1080', 39.0, 0, 'Webcam 1080p con micrófono estéreo y tapa de privacidad.'],
  ['Periféricos', 'Hub USB-C 7 en 1', 'HUB-C7', 32.99, 18, 'HDMI 4K, 3 USB-A, lector SD y carga de 100 W.'],
  ['Monitores', 'Monitor 27" QHD', 'MON-27-QHD', 249.0, 8, 'Panel IPS 2560x1440 a 144 Hz.'],
  ['Monitores', 'Monitor 24" Full HD', 'MON-24-FHD', 129.99, 15, 'Panel IPS 1920x1080 con altura regulable.'],
  ['Monitores', 'Brazo para monitor doble', 'ARM-DUAL', 59.9, 6, 'Soporte de escritorio para dos pantallas de hasta 32".'],
  ['Almacenamiento', 'SSD NVMe 1 TB', 'SSD-NV-1TB', 74.99, 30, 'Lectura de hasta 3.500 MB/s.'],
  ['Almacenamiento', 'SSD externo 500 GB', 'SSD-EXT-500', 64.0, 12, 'USB-C 3.2, resistente a golpes.'],
  ['Almacenamiento', 'Memoria USB 128 GB', 'USB-128', 15.99, 75, 'USB 3.1 con carcasa metálica.'],
  ['Almacenamiento', 'Tarjeta microSD 256 GB', 'SD-256', 27.5, 0, 'Clase A2, ideal para cámaras y móviles.'],
  ['Audio', 'Auriculares inalámbricos NC', 'HP-NC-01', 119.0, 9, 'Cancelación activa de ruido y 30 horas de batería.'],
  ['Audio', 'Micrófono USB de condensador', 'MIC-USB-01', 59.99, 14, 'Patrón cardioide, ideal para streaming y videollamadas.'],
  ['Audio', 'Altavoces 2.0 de escritorio', 'SPK-20', 45.0, 22, 'Bluetooth y entrada auxiliar, 20 W.'],
];

export async function seed(knex: Knex): Promise<void> {
  await knex('stock_movements').delete();
  await knex('products').delete();
  await knex('categories').delete();
  await knex('users').delete();

  for (const user of DEMO_USERS) {
    await knex('users').insert({
      name: user.name,
      email: user.email,
      password_hash: await bcrypt.hash(user.password, 10),
      role: user.role,
    });
  }
  const admin = await knex('users').where({ email: 'admin@example.com' }).first('id');

  const categoryIds: Record<string, number> = {};
  for (const category of CATEGORIES) {
    const [id] = await knex('categories').insert({ ...category, slug: slugify(category.name) });
    categoryIds[category.name] = Number(id);
  }

  for (const [category, name, sku, price, stock, description] of PRODUCTS) {
    const [id] = await knex('products').insert({
      name,
      slug: slugify(name),
      sku,
      description,
      price_cents: Math.round(price * 100),
      stock,
      category_id: categoryIds[category],
    });
    if (stock > 0) {
      await knex('stock_movements').insert({
        product_id: Number(id),
        user_id: admin.id,
        type: 'in',
        quantity: stock,
        stock_after: stock,
        reason: 'Stock inicial',
      });
    }
  }
}
