import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const API_DEV_ORIGIN = 'http://localhost:3000';

/**
 * The self-hosted Inter font is licensed under the SIL OFL 1.1, which asks redistributed copies
 * to carry the licence. The font file only embeds the copyright and a licence URL, so the build
 * ships the package's own licence text next to the assets.
 */
function interLicense(): Plugin {
  return {
    name: 'inter-license',
    apply: 'build',
    generateBundle() {
      const licensePath = createRequire(import.meta.url).resolve('@fontsource-variable/inter/LICENSE');
      this.emitFile({ type: 'asset', fileName: 'assets/Inter-OFL-LICENSE.txt', source: readFileSync(licensePath) });
    },
  };
}

export default defineConfig({
  plugins: [react(), interLicense()],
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
