import { z } from '../../shared/zod.js';

const email = z
  .email('Email no válido')
  .max(255)
  .transform((value) => value.trim().toLowerCase())
  .openapi({ example: 'ana@example.com' });

export const RegisterBody = z
  .object({
    name: z.string().trim().min(2, 'Mínimo 2 caracteres').max(100).openapi({ example: 'Ana García' }),
    email,
    password: z
      .string()
      .min(8, 'Mínimo 8 caracteres')
      .max(72, 'Máximo 72 caracteres') // límite de bcrypt
      .regex(/[A-Za-z]/, 'Debe contener al menos una letra')
      .regex(/\d/, 'Debe contener al menos un número')
      .openapi({ example: 'Secreta123' }),
  })
  .openapi('RegisterBody');

export const LoginBody = z
  .object({
    email,
    password: z.string().min(1, 'La contraseña es obligatoria').openapi({ example: 'Secreta123' }),
  })
  .openapi('LoginBody');

export const User = z
  .object({
    id: z.number().int().openapi({ example: 7 }),
    name: z.string().openapi({ example: 'Ana García' }),
    email: z.string().openapi({ example: 'ana@example.com' }),
    role: z.enum(['admin', 'customer']).openapi({ example: 'customer' }),
    createdAt: z.string().openapi({ format: 'date-time' }),
  })
  .openapi('User');

export const AuthResponse = z
  .object({
    user: User,
    token: z.string().openapi({ description: 'JWT. Envíalo en la cabecera Authorization: Bearer <token>' }),
    expiresIn: z.string().openapi({ example: '1h' }),
  })
  .openapi('AuthResponse');

export type RegisterInput = z.infer<typeof RegisterBody>;
export type LoginInput = z.infer<typeof LoginBody>;
export type UserDto = z.infer<typeof User>;
