import type { AuthUser } from '../modules/auth/auth.types.js';

declare global {
  namespace Express {
    interface Request {
      /** Usuario autenticado (lo rellena el middleware authenticate). */
      user?: AuthUser;
      /** Datos ya validados y convertidos por el middleware validate. */
      validated: {
        body?: unknown;
        query?: unknown;
        params?: unknown;
      };
    }
  }
}

export {};
