/**
 * Errores de la aplicación. Los servicios lanzan estos errores y el
 * middleware de errores los convierte en respuestas JSON con el formato:
 *
 *   { "error": { "code": "NOT_FOUND", "message": "...", "details": [...] } }
 */
export class AppError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

export class ValidationError extends AppError {
  constructor(details: { path: string; message: string }[]) {
    super(400, 'VALIDATION_ERROR', 'Los datos enviados no son válidos', details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Necesitas iniciar sesión') {
    super(401, 'UNAUTHORIZED', message);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'No tienes permiso para realizar esta acción') {
    super(403, 'FORBIDDEN', message);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string) {
    super(404, 'NOT_FOUND', `${resource} no encontrado`);
  }
}

export class ConflictError extends AppError {
  constructor(message: string) {
    super(409, 'CONFLICT', message);
  }
}

/** Reconoce el error de "valor duplicado" tanto en MySQL como en SQLite. */
export function isUniqueViolation(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  return code === 'ER_DUP_ENTRY' || code === 'SQLITE_CONSTRAINT_UNIQUE';
}
