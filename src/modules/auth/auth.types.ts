export type Role = 'admin' | 'customer';

/** Lo que viaja dentro del token y queda en req.user. */
export interface AuthUser {
  id: number;
  role: Role;
}

export interface UserRow {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  created_at: unknown;
  updated_at: unknown;
}
