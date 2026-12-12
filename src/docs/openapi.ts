import { OpenAPIRegistry, OpenApiGeneratorV31, type RouteConfig } from '@asteasolutions/zod-to-openapi';
import { AuthResponse, LoginBody, RegisterBody, User } from '../modules/auth/auth.schemas.js';
import {
  Category,
  CategoryList,
  CreateCategoryBody,
  IdParams,
  UpdateCategoryBody,
} from '../modules/categories/categories.schemas.js';
import {
  CreateProductBody,
  Product,
  ProductList,
  ProductQuery,
  StockMovementBody,
  StockMovementList,
  StockMovementResult,
  UpdateProductBody,
} from '../modules/products/products.schemas.js';
import { PaginationQuery } from '../shared/pagination.js';
import { z } from '../shared/zod.js';

/*
 * Documentación OpenAPI generada a partir de los mismos esquemas Zod que
 * validan las peticiones: si cambia una validación, cambia la documentación.
 * Se sirve en /docs (Swagger UI) y en /docs/openapi.json.
 */

const registry = new OpenAPIRegistry();

const bearerAuth = registry.registerComponent('securitySchemes', 'bearerAuth', {
  type: 'http',
  scheme: 'bearer',
  bearerFormat: 'JWT',
  description: 'Token obtenido en /auth/login o /auth/register',
});

const ErrorResponse = registry.register(
  'Error',
  z.object({
    error: z.object({
      code: z.string().openapi({ example: 'VALIDATION_ERROR' }),
      message: z.string().openapi({ example: 'Los datos enviados no son válidos' }),
      details: z
        .array(z.object({ path: z.string(), message: z.string() }))
        .optional()
        .openapi({ example: [{ path: 'body.price', message: 'El precio debe ser mayor que 0' }] }),
    }),
  }),
);

const json = (schema: z.ZodType, description: string) => ({
  description,
  content: { 'application/json': { schema } },
});
const error = (description: string) => json(ErrorResponse, description);

const E = {
  400: error('Datos no válidos'),
  401: error('Falta el token o no es válido'),
  403: error('Requiere rol de administrador'),
  404: error('No encontrado'),
  409: error('Conflicto con el estado actual (duplicado, stock insuficiente...)'),
};

const admin = { security: [{ [bearerAuth.name]: [] }] };

function route(config: RouteConfig) {
  registry.registerPath(config);
}

// ---------- Sistema ----------

route({
  method: 'get',
  path: '/health',
  tags: ['Sistema'],
  summary: 'Estado de la API y de la base de datos',
  responses: {
    200: json(z.object({ status: z.literal('ok'), database: z.literal('up'), uptime: z.number() }), 'Todo funciona'),
    503: json(z.object({ status: z.literal('error'), database: z.literal('down') }), 'La base de datos no responde'),
  },
});

// ---------- Autenticación ----------

route({
  method: 'post',
  path: '/api/v1/auth/register',
  tags: ['Autenticación'],
  summary: 'Crear una cuenta (rol customer)',
  request: { body: { content: { 'application/json': { schema: RegisterBody } } } },
  responses: { 201: json(AuthResponse, 'Cuenta creada'), 400: E[400], 409: error('El email ya está registrado') },
});

route({
  method: 'post',
  path: '/api/v1/auth/login',
  tags: ['Autenticación'],
  summary: 'Iniciar sesión y obtener un token',
  request: { body: { content: { 'application/json': { schema: LoginBody } } } },
  responses: { 200: json(AuthResponse, 'Sesión iniciada'), 400: E[400], 401: error('Email o contraseña incorrectos') },
});

route({
  method: 'get',
  path: '/api/v1/auth/me',
  tags: ['Autenticación'],
  summary: 'Datos del usuario autenticado',
  ...admin,
  responses: { 200: json(User, 'Usuario actual'), 401: E[401] },
});

// ---------- Categorías ----------

route({
  method: 'get',
  path: '/api/v1/categories',
  tags: ['Categorías'],
  summary: 'Listar categorías con su número de productos',
  responses: { 200: json(CategoryList, 'Categorías ordenadas por nombre') },
});

route({
  method: 'get',
  path: '/api/v1/categories/{id}',
  tags: ['Categorías'],
  summary: 'Ver una categoría',
  request: { params: IdParams },
  responses: { 200: json(Category, 'Categoría'), 404: E[404] },
});

route({
  method: 'post',
  path: '/api/v1/categories',
  tags: ['Categorías'],
  summary: 'Crear una categoría',
  ...admin,
  request: { body: { content: { 'application/json': { schema: CreateCategoryBody } } } },
  responses: { 201: json(Category, 'Categoría creada'), 400: E[400], 401: E[401], 403: E[403], 409: E[409] },
});

route({
  method: 'patch',
  path: '/api/v1/categories/{id}',
  tags: ['Categorías'],
  summary: 'Modificar una categoría',
  ...admin,
  request: { params: IdParams, body: { content: { 'application/json': { schema: UpdateCategoryBody } } } },
  responses: { 200: json(Category, 'Categoría actualizada'), 400: E[400], 401: E[401], 403: E[403], 404: E[404], 409: E[409] },
});

route({
  method: 'delete',
  path: '/api/v1/categories/{id}',
  tags: ['Categorías'],
  summary: 'Eliminar una categoría vacía',
  ...admin,
  request: { params: IdParams },
  responses: {
    204: { description: 'Eliminada' },
    401: E[401],
    403: E[403],
    404: E[404],
    409: error('La categoría todavía tiene productos'),
  },
});

// ---------- Productos ----------

route({
  method: 'get',
  path: '/api/v1/products',
  tags: ['Productos'],
  summary: 'Listar productos con paginación, filtros, búsqueda y orden',
  description:
    'Ejemplo: `/api/v1/products?q=teclado&category=perifericos&minPrice=20&maxPrice=80&inStock=true&sort=-price&page=1&limit=10`',
  request: { query: ProductQuery },
  responses: { 200: json(ProductList, 'Página de productos'), 400: E[400] },
});

route({
  method: 'get',
  path: '/api/v1/products/{id}',
  tags: ['Productos'],
  summary: 'Ver un producto',
  request: { params: IdParams },
  responses: { 200: json(Product, 'Producto'), 404: E[404] },
});

route({
  method: 'post',
  path: '/api/v1/products',
  tags: ['Productos'],
  summary: 'Crear un producto',
  description: 'El slug se genera a partir del nombre. Si se indica stock inicial, queda registrado en el histórico.',
  ...admin,
  request: { body: { content: { 'application/json': { schema: CreateProductBody } } } },
  responses: { 201: json(Product, 'Producto creado'), 400: E[400], 401: E[401], 403: E[403], 409: error('SKU duplicado') },
});

route({
  method: 'patch',
  path: '/api/v1/products/{id}',
  tags: ['Productos'],
  summary: 'Modificar un producto',
  description: 'Solo se cambian los campos enviados. El stock se modifica con POST /products/{id}/stock.',
  ...admin,
  request: { params: IdParams, body: { content: { 'application/json': { schema: UpdateProductBody } } } },
  responses: { 200: json(Product, 'Producto actualizado'), 400: E[400], 401: E[401], 403: E[403], 404: E[404], 409: E[409] },
});

route({
  method: 'delete',
  path: '/api/v1/products/{id}',
  tags: ['Productos'],
  summary: 'Eliminar un producto (borrado lógico)',
  ...admin,
  request: { params: IdParams },
  responses: { 204: { description: 'Eliminado' }, 401: E[401], 403: E[403], 404: E[404] },
});

// ---------- Inventario ----------

route({
  method: 'post',
  path: '/api/v1/products/{id}/stock',
  tags: ['Inventario'],
  summary: 'Registrar una entrada o salida de stock',
  description: 'Operación atómica en una transacción: nunca deja el stock en negativo, aunque lleguen varias peticiones a la vez.',
  ...admin,
  request: { params: IdParams, body: { content: { 'application/json': { schema: StockMovementBody } } } },
  responses: {
    201: json(StockMovementResult, 'Movimiento registrado'),
    400: E[400],
    401: E[401],
    403: E[403],
    404: E[404],
    409: error('Stock insuficiente'),
  },
});

route({
  method: 'get',
  path: '/api/v1/products/{id}/stock-movements',
  tags: ['Inventario'],
  summary: 'Histórico de movimientos de stock',
  ...admin,
  request: { params: IdParams, query: PaginationQuery },
  responses: { 200: json(StockMovementList, 'Movimientos, del más reciente al más antiguo'), 401: E[401], 403: E[403], 404: E[404] },
});

export function buildOpenApiDocument(version: string) {
  return new OpenApiGeneratorV31(registry.definitions).generateDocument({
    openapi: '3.1.0',
    info: {
      title: 'Products API',
      version,
      description:
        'API REST de gestión de productos con autenticación JWT, roles, CRUD completo, paginación, filtros e inventario.\n\n' +
        '**Cómo probarla:** inicia sesión en `POST /api/v1/auth/login` con el administrador de ejemplo ' +
        '(`admin@example.com` / `Admin1234`), copia el `token` y pulsa **Authorize**.',
      license: { name: 'MIT' },
    },
    tags: [
      { name: 'Autenticación' },
      { name: 'Categorías' },
      { name: 'Productos' },
      { name: 'Inventario' },
      { name: 'Sistema' },
    ],
  });
}
