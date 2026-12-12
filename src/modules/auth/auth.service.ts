import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { Config } from '../../config/env.js';
import type { Db } from '../../db/knex.js';
import { ConflictError, NotFoundError, UnauthorizedError, isUniqueViolation } from '../../shared/errors.js';
import { toDate } from '../../shared/slug.js';
import type { LoginInput, RegisterInput, UserDto } from './auth.schemas.js';
import type { AuthUser, Role, UserRow } from './auth.types.js';

export function toUserDto(row: UserRow): UserDto {
  return { id: row.id, name: row.name, email: row.email, role: row.role, createdAt: toDate(row.created_at) };
}

// Hash con el que comparar cuando el email no existe, para que la respuesta
// tarde lo mismo y no se pueda averiguar qué emails están registrados.
const DUMMY_HASH = bcrypt.hashSync('dummy-password-for-timing', 10);

export function createAuthService(db: Db, config: Config) {
  function signToken(user: AuthUser): string {
    return jwt.sign({ role: user.role }, config.JWT_SECRET, {
      subject: String(user.id),
      expiresIn: config.JWT_EXPIRES_IN as SignOptions['expiresIn'],
    });
  }

  function authResponse(row: UserRow) {
    return { user: toUserDto(row), token: signToken(row), expiresIn: config.JWT_EXPIRES_IN };
  }

  return {
    async register(input: RegisterInput, role: Role = 'customer') {
      const existing = await db<UserRow>('users').where({ email: input.email }).first();
      if (existing) throw new ConflictError('Ya existe una cuenta con ese email');

      const passwordHash = await bcrypt.hash(input.password, config.BCRYPT_ROUNDS);
      try {
        const [id] = await db('users').insert({
          name: input.name,
          email: input.email,
          password_hash: passwordHash,
          role,
        });
        const row = await db<UserRow>('users').where({ id }).first();
        return authResponse(row!);
      } catch (error) {
        // Dos registros simultáneos con el mismo email: lo resuelve el índice único.
        if (isUniqueViolation(error)) throw new ConflictError('Ya existe una cuenta con ese email');
        throw error;
      }
    },

    async login(input: LoginInput) {
      const row = await db<UserRow>('users').where({ email: input.email }).first();
      const valid = await bcrypt.compare(input.password, row?.password_hash ?? DUMMY_HASH);
      if (!row || !valid) throw new UnauthorizedError('Email o contraseña incorrectos');
      return authResponse(row);
    },

    async me(userId: number): Promise<UserDto> {
      const row = await db<UserRow>('users').where({ id: userId }).first();
      if (!row) throw new NotFoundError('Usuario');
      return toUserDto(row);
    },

    /** Comprueba un token y devuelve el usuario que contiene. */
    verifyToken(token: string): AuthUser {
      try {
        const payload = jwt.verify(token, config.JWT_SECRET) as jwt.JwtPayload & { role?: Role };
        const id = Number(payload.sub);
        if (!Number.isInteger(id) || (payload.role !== 'admin' && payload.role !== 'customer')) {
          throw new Error('payload');
        }
        return { id, role: payload.role };
      } catch (error) {
        if (error instanceof jwt.TokenExpiredError) throw new UnauthorizedError('La sesión ha caducado');
        throw new UnauthorizedError('Token no válido');
      }
    },
  };
}

export type AuthService = ReturnType<typeof createAuthService>;
