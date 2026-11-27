// Phase 1 skeleton checks for the REST API. The full data contract suite is added in Phase 2.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { loadClientsJson } from '../../server/data.js';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const runtimeDataFile = path.join(projectRoot, 'data', 'clients.json');
const expectedFixtureFile = path.join(projectRoot, 'tests', 'fixtures', 'clients.expected.json');

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('GET /api/clients', () => {
  it('responds 200 with the runtime data file byte-for-byte as JSON', async () => {
    const clientsJson = loadClientsJson(runtimeDataFile);
    const response = await request(createApp({ clientsJson })).get('/api/clients');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toBe('application/json; charset=utf-8');
    expect(response.text).toBe(clientsJson.toString('utf8'));
  });

  it('serves a payload deep-equal to the independently kept fixture', async () => {
    const expected: unknown = JSON.parse(await readFile(expectedFixtureFile, 'utf8'));
    const response = await request(createApp({ clientsJson: loadClientsJson(runtimeDataFile) })).get(
      '/api/clients',
    );

    expect(response.body).toStrictEqual(expected);
  });

  it('rejects other methods with 405 and an Allow header', async () => {
    const response = await request(createApp({ clientsJson: Buffer.from('{}') })).post('/api/clients');

    expect(response.status).toBe(405);
    expect(response.headers['allow']).toBe('GET, HEAD');
  });
});

describe('unknown routes', () => {
  it('returns a JSON 404 for unknown API paths, even when static files are served', async () => {
    const staticDir = makeTempDir('clients-static-');
    writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>x</title>');
    const app = createApp({ clientsJson: Buffer.from('{}'), staticDir });

    const response = await request(app).get('/api/unknown');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/^application\/json/);
    expect(response.body).toStrictEqual({ error: 'Not found' });
  });

  it('serves index.html at the root when a static directory is configured', async () => {
    const staticDir = makeTempDir('clients-static-');
    writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>shell</title>');

    const response = await request(createApp({ clientsJson: Buffer.from('{}'), staticDir })).get('/');

    expect(response.status).toBe(200);
    expect(response.text).toContain('<title>shell</title>');
    expect(response.headers['cache-control']).toBe('no-cache');
  });
});

describe('loadClientsJson', () => {
  it('fails fast on a malformed data file', () => {
    const dir = makeTempDir('clients-data-');
    const file = path.join(dir, 'clients.json');
    writeFileSync(file, '{ "id": ');

    expect(() => loadClientsJson(file)).toThrow(/is not valid JSON/);
  });
});
