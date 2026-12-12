# Products API

[![CI](https://github.com/Marrkitu2/-REST-API-con-CRUD-completo/actions/workflows/ci.yml/badge.svg)](https://github.com/Marrkitu2/-REST-API-con-CRUD-completo/actions/workflows/ci.yml)
![Node.js 22+](https://img.shields.io/badge/Node.js-22%2B-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)
![MySQL 8](https://img.shields.io/badge/MySQL-8.4-4479A1?logo=mysql&logoColor=white)
![Licencia MIT](https://img.shields.io/badge/licencia-MIT-green)

API REST para gestionar un catálogo de productos. Tiene **autenticación JWT con roles**, **CRUD completo** de productos y categorías, **paginación, filtros, búsqueda y ordenación**, **control de inventario** con un histórico de movimientos, y documentación interactiva con **Swagger**. Está hecha con Node.js, TypeScript, Express y MySQL, y se arranca entera con un solo comando de Docker.

![Documentación Swagger de la API](docs/swagger.png)

## Índice

1. [Funcionalidades](#funcionalidades)
2. [Probarla en 2 minutos](#probarla-en-2-minutos)
3. [Cómo se usa](#1-cómo-se-usa)
4. [Cómo funciona por dentro](#2-cómo-funciona-por-dentro)
5. [Estructura del proyecto](#estructura-del-proyecto)
6. [Configuración](#configuración)
7. [Tests y CI](#tests-y-ci)
8. [Despliegue](#despliegue)
9. [Tecnologías](#tecnologías)

## Funcionalidades

| | |
|---|---|
| **Autenticación** | Registro e inicio de sesión con JWT y contraseñas cifradas con bcrypt. La ruta `/auth/me` devuelve el usuario de la sesión. |
| **Roles** | `customer` puede consultar el catálogo. `admin` también puede crear, modificar y eliminar productos y categorías, y mover stock. |
| **CRUD completo** | Productos y categorías con validación de todos los campos, slugs automáticos y respuestas `201`, `204`, `404` y `409` según corresponda. |
| **Listados potentes** | Paginación, búsqueda de texto, filtros por categoría, rango de precio y disponibilidad, y ordenación por nombre, precio, stock o fecha. |
| **Inventario** | Entradas y salidas de stock en una **transacción atómica**: el stock nunca queda en negativo, ni siquiera con peticiones simultáneas. Cada movimiento se guarda en un histórico con usuario y motivo. |
| **Borrado lógico** | Un producto eliminado desaparece de la API, pero se conserva en la base de datos junto con su histórico. |
| **Documentación viva** | Swagger UI en `/docs`, generado a partir de los mismos esquemas que validan las peticiones. Siempre coincide con el código. |
| **Calidad** | TypeScript en modo estricto, 40 tests de integración, ESLint, y CI en GitHub Actions que prueba con SQLite, con **MySQL real** y con Docker. |
| **Listo para producción** | Docker multi-stage sin usuario root, healthcheck, logs estructurados, cabeceras de seguridad, límite de intentos de login y cierre ordenado. |

## Probarla en 2 minutos

### Opción A: con Docker (recomendada)

Solo necesitas [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
git clone https://github.com/Marrkitu2/-REST-API-con-CRUD-completo.git products-api
cd products-api
docker compose up --build
```

Este comando levanta MySQL 8.4 y la API, aplica las migraciones y carga datos de ejemplo. Cuando veas `API escuchando en http://localhost:3000`, abre **<http://localhost:3000/docs>**.

### Opción B: con Node.js y sin instalar MySQL

Necesitas Node.js 22 o superior. La API puede funcionar sobre **SQLite**, sin instalar ninguna base de datos:

```bash
git clone https://github.com/Marrkitu2/-REST-API-con-CRUD-completo.git products-api
cd products-api
npm install
cp .env.example .env
```

Edita `.env` y cambia estas líneas:

```ini
DB_CLIENT=better-sqlite3
DB_FILENAME=./dev.db
SEED_DEMO_DATA=true
```

Después ejecuta `npm run dev` y abre <http://localhost:3000/docs>.

### Opción C: con Node.js y tu propio MySQL

Crea una base de datos vacía (`CREATE DATABASE products_api;`) y pon sus datos de conexión en `.env`. Luego:

```bash
npm run db:seed   # crea las tablas y carga los datos de ejemplo
npm run dev
```

### Usuarios de ejemplo

| Rol | Email | Contraseña |
|---|---|---|
| Administrador | `admin@example.com` | `Admin1234` |
| Cliente | `cliente@example.com` | `Cliente1234` |

> Son datos de demostración. No actives `SEED_DEMO_DATA` en un servidor público.

---

## 1. Cómo se usa

### Desde Swagger (sin escribir código)

1. Abre `/docs` y despliega **POST /api/v1/auth/login**.
2. Pulsa **Try it out**, deja el ejemplo del administrador y pulsa **Execute**.
3. Copia el `token` de la respuesta, pulsa **Authorize** arriba a la derecha, pégalo y acepta.
4. Ya puedes probar cualquier ruta, también las de administrador.

![Probar una ruta desde Swagger](docs/swagger-try-it-out.png)

### Desde la terminal

```bash
# 1. Iniciar sesión
curl -X POST http://localhost:3000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@example.com","password":"Admin1234"}'
# → { "user": {...}, "token": "eyJhbGciOi...", "expiresIn": "1h" }

TOKEN="pega-aquí-el-token"

# 2. Buscar productos: "ssd", entre 20 y 100 €, con stock, del más caro al más barato
curl "http://localhost:3000/api/v1/products?q=ssd&minPrice=20&maxPrice=100&inStock=true&sort=-price"

# 3. Crear un producto (solo administradores)
curl -X POST http://localhost:3000/api/v1/products \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"name":"Lámpara LED","sku":"LED-01","price":19.99,"stock":10,"categoryId":1}'

# 4. Registrar una venta de 3 unidades
curl -X POST http://localhost:3000/api/v1/products/1/stock \
  -H "Authorization: Bearer $TOKEN" -H "Content-Type: application/json" \
  -d '{"type":"out","quantity":3,"reason":"Pedido #1042"}'
```

### Rutas

Todas cuelgan de `/api/v1`. 🔒 = requiere token de administrador.

| Método | Ruta | Descripción |
|---|---|---|
| `POST` | `/auth/register` | Crear una cuenta (siempre con rol `customer`) |
| `POST` | `/auth/login` | Iniciar sesión y obtener un token |
| `GET` | `/auth/me` | Usuario de la sesión (requiere token) |
| `GET` | `/categories` | Listar categorías con su número de productos |
| `GET` | `/categories/:id` | Ver una categoría |
| `POST` | `/categories` 🔒 | Crear una categoría |
| `PATCH` | `/categories/:id` 🔒 | Modificar una categoría |
| `DELETE` | `/categories/:id` 🔒 | Eliminar una categoría (solo si no tiene productos) |
| `GET` | `/products` | Listar productos (paginación, filtros y orden) |
| `GET` | `/products/:id` | Ver un producto |
| `POST` | `/products` 🔒 | Crear un producto |
| `PATCH` | `/products/:id` 🔒 | Modificar un producto (solo los campos enviados) |
| `DELETE` | `/products/:id` 🔒 | Eliminar un producto (borrado lógico) |
| `POST` | `/products/:id/stock` 🔒 | Registrar una entrada (`in`) o salida (`out`) de stock |
| `GET` | `/products/:id/stock-movements` 🔒 | Histórico de movimientos de stock |

Fuera de `/api/v1` están `GET /health` (estado de la API y de la base de datos), `GET /docs` (Swagger) y `GET /docs/openapi.json` (la especificación OpenAPI 3.1).

### Parámetros de `GET /products`

| Parámetro | Ejemplo | Descripción |
|---|---|---|
| `page`, `limit` | `page=2&limit=10` | Paginación (por defecto 1 y 20, máximo 100) |
| `q` | `q=teclado` | Busca en nombre, descripción y SKU |
| `category` | `category=audio` o `category=4` | Categoría, por slug o por id |
| `minPrice`, `maxPrice` | `minPrice=20&maxPrice=80` | Rango de precio en euros |
| `inStock` | `inStock=true` | Solo con stock (`true`) o solo agotados (`false`) |
| `sort` | `sort=-price` | `name`, `price`, `stock` o `createdAt`. Con `-` delante, descendente. Por defecto, `-createdAt` |
| `includeInactive` | `includeInactive=true` | Solo administradores: incluye también los productos desactivados |

La respuesta siempre tiene la misma forma:

```json
{
  "data": [ { "id": 1, "name": "Teclado mecánico K8", "price": 69.9, "stock": 25, "inStock": true, "category": { "id": 1, "name": "Periféricos", "slug": "perifericos" }, "...": "..." } ],
  "meta": { "page": 1, "limit": 20, "total": 15, "totalPages": 1 }
}
```

### Errores

Todos los errores tienen el mismo formato, para que el cliente pueda tratarlos de una sola manera:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Los datos enviados no son válidos",
    "details": [
      { "path": "body.price", "message": "El precio debe ser mayor que 0" },
      { "path": "body.sku", "message": "El SKU solo admite letras, números y guiones (3-40 caracteres)" }
    ]
  }
}
```

| HTTP | `code` | Cuándo |
|---|---|---|
| 400 | `VALIDATION_ERROR`, `INVALID_JSON` | Datos que no cumplen las reglas, o un JSON mal formado |
| 401 | `UNAUTHORIZED` | Falta el token, no es válido o ha caducado |
| 403 | `FORBIDDEN` | La ruta es solo para administradores |
| 404 | `NOT_FOUND`, `ROUTE_NOT_FOUND` | El recurso o la ruta no existen |
| 409 | `CONFLICT`, `INSUFFICIENT_STOCK` | SKU, email o categoría duplicados, categoría con productos, o stock insuficiente |
| 429 | `TOO_MANY_REQUESTS` | Demasiados intentos de login o registro (20 cada 15 minutos) |
| 500 | `INTERNAL_ERROR` | Error inesperado. El detalle va al log, nunca al cliente |

---

## 2. Cómo funciona por dentro

### Arquitectura por capas

Cada módulo (`auth`, `categories`, `products`) está dividido en capas, y cada capa tiene una sola responsabilidad:

```mermaid
flowchart LR
    C[Cliente] -->|HTTP| R["Rutas<br/><small>URL + middlewares</small>"]
    R --> MW["Middlewares<br/><small>auth · roles · validación Zod</small>"]
    MW --> CT["Controlador<br/><small>HTTP ⇄ servicio</small>"]
    CT --> S["Servicio<br/><small>reglas de negocio</small>"]
    S --> RP["Repositorio<br/><small>consultas SQL con Knex</small>"]
    RP --> DB[(MySQL)]
    S -. lanza AppError .-> EH["Manejador de errores<br/><small>JSON uniforme</small>"]
```

| Capa | Archivo | Qué hace | Qué **no** hace |
|---|---|---|---|
| Rutas | `*.routes.ts` | Asocia cada URL con sus middlewares y su controlador | Lógica |
| Validación | `middlewares/validate.ts` + `*.schemas.ts` | Comprueba y convierte body, query y params con Zod | Acceder a la base de datos |
| Controlador | `*.controller.ts` | Lee la petición, llama al servicio y elige el código HTTP | Reglas de negocio |
| Servicio | `*.service.ts` | Reglas de negocio: permisos, duplicados, stock suficiente, slugs | SQL o detalles de HTTP |
| Repositorio | `*.repository.ts` | Consultas a la base de datos | Decidir nada |

`createApp({ db, config, logger })` recibe sus dependencias desde fuera (**inyección de dependencias**). Por eso los tests crean la misma app con una base de datos en memoria y el servidor real la crea con MySQL, sin cambiar el resto del código.

### Modelo de datos

```mermaid
erDiagram
    users ||--o{ stock_movements : "registra"
    categories ||--o{ products : "agrupa"
    products ||--o{ stock_movements : "tiene"

    users {
        int id PK
        string name
        string email UK
        string password_hash
        enum role "admin | customer"
    }
    categories {
        int id PK
        string name UK
        string slug UK
        string description
    }
    products {
        int id PK
        string name
        string slug UK
        string sku UK
        int price_cents
        int stock
        bool is_active
        int category_id FK
        timestamp deleted_at "borrado lógico"
    }
    stock_movements {
        int id PK
        int product_id FK
        int user_id FK
        enum type "in | out"
        int quantity
        int stock_after
        string reason
    }
```

La estructura se crea con **migraciones** versionadas (`src/db/migrations`) que se aplican solas al arrancar la API. Así, la base de datos siempre coincide con la versión del código.

### Qué ocurre al registrar una venta

```mermaid
sequenceDiagram
    participant A as Admin
    participant API as API (Express)
    participant S as ProductsService
    participant DB as MySQL

    A->>API: POST /products/5/stock { type: "out", quantity: 3 }
    API->>API: authenticate → requireRole('admin') → validate(Zod)
    API->>S: adjustStock(5, {...}, usuario)
    S->>DB: BEGIN
    S->>DB: UPDATE products SET stock = stock - 3<br/>WHERE id = 5 AND stock >= 3
    alt 1 fila actualizada
        S->>DB: INSERT INTO stock_movements (...)
        S->>DB: COMMIT
        API-->>A: 201 { product, movement }
    else 0 filas (no hay stock)
        S->>DB: ROLLBACK
        API-->>A: 409 INSUFFICIENT_STOCK
    end
```

La condición `stock >= 3` va **dentro del propio `UPDATE`**. La base de datos bloquea la fila mientras la actualiza, así que dos ventas simultáneas nunca pueden vender la misma unidad. Hay un test que lanza 8 salidas a la vez contra 20 unidades y comprueba que solo 4 se aceptan. En CI se ejecuta contra MySQL real.

### Decisiones de diseño

- **Los precios se guardan en céntimos (`price_cents`, entero).** Con decimales en coma flotante, `0.1 + 0.2` no da `0.3`. La API recibe y devuelve euros (`19.99`) y convierte en el servicio.
- **El stock no se edita con `PATCH`.** Solo cambia con movimientos de entrada o salida, de modo que cada cambio queda registrado con quién lo hizo y por qué.
- **Borrado lógico (`deleted_at`).** El producto deja de verse, pero se conservan su histórico de stock y la integridad de los datos. Su SKU sigue reservado.
- **Una única fuente de verdad para las validaciones.** Los esquemas Zod validan las peticiones, generan los tipos de TypeScript y generan la documentación OpenAPI. Si cambia una regla, cambian las tres cosas a la vez.
- **Knex como query builder.** Las consultas siguen siendo SQL legible, pero el mismo código funciona con MySQL en producción y con SQLite en los tests. Así no hace falta un servidor para desarrollar.
- **Slugs automáticos y únicos.** Para «Café & Té» genera `cafe-te`; si ya existe, `cafe-te-2`.
- **Paginación estable.** Ordena siempre también por `id`, para que un producto no aparezca repetido en dos páginas cuando hay empates.

### Seguridad

- Contraseñas con **bcrypt**. El login tarda lo mismo exista o no el email, para que no se pueda averiguar qué cuentas existen.
- **JWT** firmado con un secreto de al menos 32 caracteres (lo comprueba la validación de la configuración). El registro siempre crea clientes: no se puede «colar» `role: "admin"`.
- **Límite de intentos** en login y registro: 20 cada 15 minutos por IP.
- **Todo se valida con Zod** antes de llegar al servicio. Los campos desconocidos en `PATCH /products` se rechazan.
- Consultas **parametrizadas** con Knex, sin concatenar SQL. Los comodines `%` y `_` de las búsquedas se escapan.
- **Helmet** (cabeceras de seguridad), CORS configurable, límite de 100 KB por petición y sin cabecera `X-Powered-By`.
- Los errores internos nunca llegan al cliente. Los logs ocultan las cabeceras `Authorization` y las contraseñas.
- La imagen de Docker se ejecuta **sin root** y solo contiene las dependencias de producción.

## Estructura del proyecto

```
src/
├── app.ts                   construye la app de Express (inyección de dependencias)
├── server.ts                arranque: migraciones, servidor y cierre ordenado
├── config/env.ts            variables de entorno validadas con Zod
├── db/
│   ├── knex.ts              conexión (MySQL o SQLite)
│   ├── migrations/          estructura de la base de datos, versionada
│   ├── seeds/demo.ts        datos de ejemplo
│   └── cli.ts               npm run db:migrate | db:rollback | db:seed | db:reset
├── modules/
│   ├── auth/                schemas · service · controller · routes
│   ├── categories/          schemas · repository · service · controller · routes
│   └── products/            schemas · repository · service · controller · routes
├── middlewares/             auth y roles, validación, errores
├── docs/openapi.ts          especificación OpenAPI generada desde los esquemas
└── shared/                  errores, paginación, slugs
tests/                       tests de integración (Vitest + Supertest)
Dockerfile · docker-compose.yml · .github/workflows/ci.yml
```

### Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Arranca en modo desarrollo y se reinicia al guardar |
| `npm run build` / `npm start` | Compila a `dist/` y arranca la versión compilada |
| `npm test` | Ejecuta los tests |
| `npm run lint` / `npm run typecheck` | ESLint y comprobación de tipos |
| `npm run db:migrate` / `db:rollback` | Aplica o deshace migraciones |
| `npm run db:seed` / `db:reset` | Carga los datos de ejemplo o recrea la base de datos desde cero |

## Configuración

Se configura con variables de entorno (ver [`.env.example`](.env.example)). Al arrancar se validan todas: si falta algo o un valor no es válido, la API no arranca y dice exactamente qué falla.

| Variable | Por defecto | Descripción |
|---|---|---|
| `PORT` | `3000` | Puerto HTTP |
| `DB_CLIENT` | `mysql2` | `mysql2` (MySQL/MariaDB) o `better-sqlite3` (SQLite) |
| `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | `localhost`, `3306`, `root`, vacío, `products_api` | Conexión a MySQL |
| `DB_SSL` | `false` | Conexión cifrada con MySQL (recomendado en producción) |
| `DB_ALLOW_PUBLIC_KEY_RETRIEVAL` | `false` | Necesario con MySQL 8 sin TLS. Actívalo solo en redes privadas (ya viene activado en Docker Compose) |
| `DB_FILENAME` | `:memory:` | Fichero de SQLite |
| `JWT_SECRET` | **obligatorio** | Secreto para firmar los tokens (32 caracteres como mínimo) |
| `JWT_EXPIRES_IN` | `1h` | Duración de la sesión |
| `BCRYPT_ROUNDS` | `10` | Coste del cifrado de contraseñas |
| `CORS_ORIGIN` | `*` | Orígenes permitidos, separados por comas |
| `LOG_LEVEL` | `info` | `fatal` · `error` · `warn` · `info` · `debug` · `trace` · `silent` |
| `SEED_DEMO_DATA` | `false` | Carga los datos de ejemplo al arrancar si la base de datos está vacía |

## Tests y CI

```bash
npm test
```

Hay **40 tests de integración** que hacen peticiones HTTP reales a la app (con Supertest) y comprueban las respuestas y la base de datos. Entre otras cosas, cubren:

- el registro, el login, los tokens falsificados y caducados, y que nadie pueda registrarse como administrador;
- los permisos de cada ruta (anónimo, cliente y administrador);
- la paginación, la búsqueda, todos los filtros y la ordenación;
- los duplicados, las validaciones y los productos desactivados y borrados;
- el inventario: el stock insuficiente, el histórico y las **salidas simultáneas**.

Cada `push` ejecuta en **GitHub Actions**:

1. Lint, comprobación de tipos, compilación y tests con SQLite, en Node 22 y 24.
2. Los mismos tests contra un **MySQL 8.4 real**.
3. `docker compose up` con la API y MySQL, y pruebas de la API ya desplegada (`/health`, listado y login).

## Despliegue

La imagen de Docker funciona en cualquier servicio que ejecute contenedores (Railway, Render, Fly.io, un VPS…). Solo necesita una base de datos MySQL y estas variables:

```ini
DB_CLIENT=mysql2
DB_HOST=...  DB_USER=...  DB_PASSWORD=...  DB_NAME=...
DB_SSL=true
JWT_SECRET=un-secreto-largo-y-aleatorio
CORS_ORIGIN=https://tu-frontend.com
```

Las migraciones se aplican solas al arrancar. La imagen incluye un `HEALTHCHECK` contra `/health` y cierra la conexión a la base de datos de forma ordenada al recibir `SIGTERM`.

## Tecnologías

- **[Node.js 22](https://nodejs.org/) + [TypeScript](https://www.typescriptlang.org/)** en modo estricto
- **[Express 5](https://expressjs.com/)**: servidor HTTP (con soporte nativo de `async`)
- **[MySQL 8](https://www.mysql.com/) + [Knex](https://knexjs.org/)**: base de datos, migraciones y consultas
- **[Zod](https://zod.dev/) + [zod-to-openapi](https://github.com/asteasolutions/zod-to-openapi) + [Swagger UI](https://swagger.io/tools/swagger-ui/)**: validación y documentación
- **[jsonwebtoken](https://github.com/auth0/node-jsonwebtoken) + [bcryptjs](https://github.com/dcodeIO/bcrypt.js)**: autenticación
- **[Helmet](https://helmetjs.github.io/), [express-rate-limit](https://express-rate-limit.mintlify.app/), [CORS](https://github.com/expressjs/cors)**: seguridad
- **[Pino](https://getpino.io/)**: logs estructurados
- **[Vitest](https://vitest.dev/) + [Supertest](https://github.com/ladjs/supertest)**: tests
- **[Docker](https://www.docker.com/) + [GitHub Actions](https://github.com/features/actions)**: contenedores e integración continua

## Licencia

MIT © Marcos López Medina
