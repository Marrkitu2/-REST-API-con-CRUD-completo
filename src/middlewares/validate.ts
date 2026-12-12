import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { ValidationError } from '../shared/errors.js';

interface Schemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Valida body, query y params con Zod antes de llegar al controlador.
 * Los datos ya convertidos (números, booleanos, valores por defecto) quedan
 * en req.validated. En Express 5 req.query es de solo lectura, por eso no
 * se sobrescribe.
 */
export function validate(schemas: Schemas) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const details: { path: string; message: string }[] = [];
    req.validated = {};

    for (const part of ['params', 'query', 'body'] as const) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (result.success) {
        req.validated[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          details.push({ path: [part, ...issue.path].join('.'), message: issue.message });
        }
      }
    }

    if (details.length > 0) return next(new ValidationError(details));
    next();
  };
}

/** Lee los datos validados con su tipo. */
export function validated<T>(req: Request, part: 'body' | 'query' | 'params'): T {
  return req.validated[part] as T;
}
