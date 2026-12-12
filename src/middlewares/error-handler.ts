import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../shared/errors.js';

/** 404 para cualquier ruta que no exista. */
export function notFound(req: Request, res: Response) {
  res.status(404).json({
    error: { code: 'ROUTE_NOT_FOUND', message: `No existe la ruta ${req.method} ${req.originalUrl}` },
  });
}

/**
 * Convierte cualquier error en una respuesta JSON coherente. Los errores
 * inesperados se registran en el log y al cliente solo le llega un mensaje
 * genérico, para no filtrar detalles internos.
 */
// Express identifica los manejadores de errores por tener 4 parámetros.
export function errorHandler(error: unknown, req: Request, res: Response, _next: NextFunction) {
  if (error instanceof AppError) {
    res.status(error.status).json({
      error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) },
    });
    return;
  }

  // JSON mal formado en el body.
  if ((error as { type?: string }).type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'INVALID_JSON', message: 'El cuerpo de la petición no es un JSON válido' } });
    return;
  }

  req.log?.error({ err: error }, 'Error no controlado');
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Error interno del servidor' } });
}
