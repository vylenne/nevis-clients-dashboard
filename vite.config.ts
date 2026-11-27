import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

const API_DEV_ORIGIN = 'http://localhost:3000';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': API_DEV_ORIGIN,
    },
  },
  build: {
    outDir: 'dist/client',
    emptyOutDir: true,
  },
  test: {
    restoreMocks: true,
    unstubGlobals: true,
    projects: [
      {
        // Server, API contract and pure domain/data-layer tests run in plain Node.
        extends: true,
        test: {
          name: 'node',
          include: ['src/**/*.test.ts', 'server/**/*.test.ts', 'tests/api/**/*.test.ts'],
          environment: 'node',
        },
      },
      {
        // Only React component and hook tests (*.test.tsx) use jsdom.
        extends: true,
        test: {
          name: 'dom',
          include: ['src/**/*.test.tsx'],
          environment: 'jsdom',
          setupFiles: ['tests/setup/dom.ts'],
        },
      },
    ],
  },
});
