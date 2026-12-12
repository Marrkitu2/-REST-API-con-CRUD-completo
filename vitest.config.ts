import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    // Los ficheros comparten base de datos cuando se prueba contra MySQL (CI):
    // se ejecutan uno detrás de otro para que no se pisen.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
