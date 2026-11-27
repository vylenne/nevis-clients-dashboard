import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Locates the repository root by walking up from this module to the nearest package.json.
 * Works both from `server/` (tsx in development) and `dist/server/` (compiled production build).
 */
export function findProjectRoot(startDir: string = path.dirname(fileURLToPath(import.meta.url))): string {
  let dir = startDir;
  for (;;) {
    if (existsSync(path.join(dir, 'package.json'))) {
      return dir;
    }
    const parent = path.dirname(dir);
    if (parent === dir) {
      throw new Error(`Could not find package.json above ${startDir}`);
    }
    dir = parent;
  }
}

/**
 * Reads the clients payload once at startup. The bytes are served unchanged; parsing here only
 * fails fast on a missing or malformed file instead of serving it.
 */
export function loadClientsJson(filePath: string): Buffer {
  const bytes = readFileSync(filePath);
  try {
    JSON.parse(bytes.toString('utf8'));
  } catch (error) {
    throw new Error(`Clients data at ${filePath} is not valid JSON`, { cause: error });
  }
  return bytes;
}
