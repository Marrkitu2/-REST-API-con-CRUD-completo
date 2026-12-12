/** "Café & Té Ecológico" -> "cafe-te-ecologico" */
export function slugify(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

/** Convierte los valores que devuelve la base de datos a tipos de JavaScript. */
export function toDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  // SQLite guarda "2026-12-12 10:00:00" (UTC) sin zona horaria.
  const text = String(value);
  return new Date(text.includes('T') ? text : `${text.replace(' ', 'T')}Z`).toISOString();
}

export function toBool(value: unknown): boolean {
  return value === true || value === 1 || value === '1';
}
