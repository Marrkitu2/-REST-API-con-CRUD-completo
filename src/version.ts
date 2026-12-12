import { readFileSync } from 'node:fs';

/** Versión de package.json, para la documentación y la ruta raíz. */
export const VERSION: string = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
).version;
