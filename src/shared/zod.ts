import { extendZodWithOpenApi } from '@asteasolutions/zod-to-openapi';
import { z } from 'zod';

/*
 * Zod con el método .openapi() activado. Todos los esquemas del proyecto
 * importan "z" desde aquí: así un mismo esquema sirve para validar las
 * peticiones y para generar la documentación Swagger, sin duplicar nada.
 */
extendZodWithOpenApi(z);

export { z };
