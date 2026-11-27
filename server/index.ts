import { existsSync } from 'node:fs';
import path from 'node:path';
import { createApp } from './app.js';
import { findProjectRoot, loadClientsJson } from './data.js';

const DEFAULT_PORT = 3000;

function readPort(raw: string | undefined): number {
  if (raw === undefined || raw === '') {
    return DEFAULT_PORT;
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65_535) {
    throw new Error(`PORT must be an integer between 1 and 65535, got "${raw}"`);
  }
  return port;
}

// `--api-only` is used by `npm run dev`, where Vite serves the client and proxies /api here.
const apiOnly = process.argv.includes('--api-only');
const root = findProjectRoot();
const clientsJson = loadClientsJson(path.join(root, 'data', 'clients.json'));
const staticDir = path.join(root, 'dist', 'client');

if (!apiOnly && !existsSync(path.join(staticDir, 'index.html'))) {
  throw new Error(`Built client not found in ${staticDir}. Run "npm run build" before "npm start".`);
}

// PORT is meant for production (`npm start`). In development, leave it unset: the Vite proxy expects port 3000.
const port = readPort(process.env['PORT']);
const app = createApp(apiOnly ? { clientsJson } : { clientsJson, staticDir });

const server = app.listen(port, () => {
  console.log(`Clients dashboard ${apiOnly ? 'API' : 'server'} listening on http://localhost:${String(port)}`);
});

server.on('error', (error) => {
  console.error('Server failed to start:', error);
  process.exitCode = 1;
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => {
      process.exit(0);
    });
  });
}
