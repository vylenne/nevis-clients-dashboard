// Contract: GET /api/clients returns the original supplied payload, unchanged.
// Expectations come from the independently kept fixture and hand-written values below,
// never from the server's own data file or from client-side code.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../server/app.js';
import { loadClientsJson } from '../../server/data.js';

const projectRoot = path.resolve(import.meta.dirname, '../..');
const expectedBytes = readFileSync(path.join(projectRoot, 'tests', 'fixtures', 'clients.expected.json'));

type PathSegment = string | number;

/** Walks a parsed JSON value; fails loudly instead of returning undefined for a missing step. */
function at(root: unknown, segments: readonly PathSegment[]): unknown {
  let current: unknown = root;
  for (const segment of segments) {
    if (typeof segment === 'number') {
      if (!Array.isArray(current)) throw new Error(`Expected an array before [${String(segment)}]`);
      const items: readonly unknown[] = current;
      if (segment >= items.length) throw new Error(`Index [${String(segment)}] out of range`);
      current = items[segment];
    } else {
      if (typeof current !== 'object' || current === null || !Object.hasOwn(current, segment)) {
        throw new Error(`Expected an object with property "${segment}"`);
      }
      current = Object.getOwnPropertyDescriptor(current, segment)?.value;
    }
  }
  return current;
}

function keysAt(root: unknown, segments: readonly PathSegment[]): string[] {
  const node = at(root, segments);
  if (typeof node !== 'object' || node === null) throw new Error('Expected an object');
  return Object.keys(node);
}

let responseText: string;
let responseBody: unknown;
let contentLength: string | undefined;

beforeAll(async () => {
  // Same loading path as production: server/index.ts → loadClientsJson(data/clients.json).
  const clientsJson = loadClientsJson(path.join(projectRoot, 'data', 'clients.json'));
  const response = await request(createApp({ clientsJson })).get('/api/clients');
  expect(response.status).toBe(200);
  responseText = response.text;
  responseBody = response.body;
  contentLength = response.headers['content-length'];
});

describe('GET /api/clients payload contract', () => {
  it('is byte-for-byte identical to the expected fixture', () => {
    expect(responseText).toBe(expectedBytes.toString('utf8'));
    expect(contentLength).toBe(String(expectedBytes.byteLength));
  });

  it('is structurally identical to the expected fixture', () => {
    expect(responseBody).toStrictEqual(JSON.parse(expectedBytes.toString('utf8')));
  });

  it('contains every node ID once, in source order', () => {
    const ids = [
      at(responseBody, ['id']),
      at(responseBody, ['branches', 0, 'id']),
      at(responseBody, ['branches', 0, 'employees', 0, 'id']),
      at(responseBody, ['branches', 0, 'employees', 0, 'channels', 0, 'id']),
      at(responseBody, ['branches', 0, 'employees', 0, 'channels', 1, 'id']),
      at(responseBody, ['branches', 0, 'employees', 0, 'channels', 2, 'id']),
      at(responseBody, ['branches', 0, 'employees', 1, 'id']),
      at(responseBody, ['branches', 0, 'employees', 2, 'id']),
      at(responseBody, ['branches', 0, 'employees', 3, 'id']),
      at(responseBody, ['branches', 0, 'employees', 4, 'id']),
      at(responseBody, ['branches', 1, 'id']),
      at(responseBody, ['branches', 2, 'id']),
    ];

    expect(ids).toStrictEqual([
      'd6e00056-dce4-4ef4-b034-d6467db6187d', // Company
      'd6b668e1-89a4-4467-bdf6-c9ebaf2cea5f', // Branch 1
      'e3c4637b-2f21-4b7e-883e-b13ae1a6df6a', // Anna Blackwood
      '716e7c30-b7c3-45c5-aa64-cbcf483917e0', // Existing clients
      'bc5cd63a-668b-4c37-854d-69c1bd5fcbcd', // New organic
      'abbf873a-a0eb-46b8-b4cf-dc58e5f7a2d7', // New paid
      'afe9ebc0-6c35-4690-80b0-20e9bc0d8c7d', // James Walker
      'bb012770-02d3-4999-aa08-c11a9065235d', // Maria Gutierrez
      '61cd9425-2d8e-456f-b228-f7e7c6a76e5d', // Robert Chen
      '3e4efd29-e7e4-4695-a1dc-6f3b0853c19d', // Sarah Smith
      '71da0b06-5785-4a60-9273-4df2be619ee4', // Branch 2
      '63b01d42-922f-43ff-b0f8-2f3484e74c43', // Branch 3
    ]);
    expect(at(responseBody, ['branches'])).toHaveLength(3);
    expect(at(responseBody, ['branches', 0, 'employees'])).toHaveLength(5);
    expect(at(responseBody, ['branches', 0, 'employees', 0, 'channels'])).toHaveLength(3);
  });

  it('keeps optional child properties absent where the original omits them', () => {
    const leafKeys = ['id', 'name', 'values'];

    expect(keysAt(responseBody, [])).toStrictEqual(['id', 'name', 'values', 'branches']);
    expect(keysAt(responseBody, ['branches', 0])).toStrictEqual(['id', 'name', 'values', 'employees']);
    expect(keysAt(responseBody, ['branches', 0, 'employees', 0])).toStrictEqual([
      'id',
      'name',
      'values',
      'channels',
    ]);
    // Channels never have children.
    for (const channel of [0, 1, 2]) {
      expect(keysAt(responseBody, ['branches', 0, 'employees', 0, 'channels', channel])).toStrictEqual(leafKeys);
    }
    // James Walker, Maria Gutierrez, Robert Chen, Sarah Smith: no `channels` key (not an empty array).
    for (const employee of [1, 2, 3, 4]) {
      expect(keysAt(responseBody, ['branches', 0, 'employees', employee])).toStrictEqual(leafKeys);
    }
    // Branch 2 and Branch 3: no `employees` key (not an empty array).
    expect(keysAt(responseBody, ['branches', 1])).toStrictEqual(leafKeys);
    expect(keysAt(responseBody, ['branches', 2])).toStrictEqual(leafKeys);
  });

  it('keeps parent totals that differ from the sum of their children unchanged', () => {
    // Company, May 2024 (index 3): reported 301; branches report 156 + 87 + 36 = 279.
    expect(at(responseBody, ['values', 3])).toBe(301);
    expect(at(responseBody, ['branches', 0, 'values', 3])).toBe(156);
    expect(at(responseBody, ['branches', 1, 'values', 3])).toBe(87);
    expect(at(responseBody, ['branches', 2, 'values', 3])).toBe(36);

    // Branch 1, Aug 2024 (index 6): reported 214; advisers report 38 + 16 + 51 + 58 + 53 = 216.
    expect(at(responseBody, ['branches', 0, 'values', 6])).toBe(214);
    expect([0, 1, 2, 3, 4].map((e) => at(responseBody, ['branches', 0, 'employees', e, 'values', 6]))).toStrictEqual([
      38, 16, 51, 58, 53,
    ]);

    // Anna Blackwood, Jun 2024 (index 4): reported 32; channels report 31 + 0 + 2 = 33.
    expect(at(responseBody, ['branches', 0, 'employees', 0, 'values', 4])).toBe(32);
    expect([0, 1, 2].map((c) => at(responseBody, ['branches', 0, 'employees', 0, 'channels', c, 'values', 4]))).toStrictEqual(
      [31, 0, 2],
    );
  });

  it('serves the complete monthly series for representative nodes', () => {
    expect(at(responseBody, ['values'])).toStrictEqual([250, 267, 284, 301, 317, 334, 350, 250, 250, 250, 250, 350]);
    expect(at(responseBody, ['branches', 2, 'values'])).toStrictEqual([27, 30, 34, 36, 39, 41, 42, 28, 28, 28, 28, 45]);
    expect(at(responseBody, ['branches', 0, 'employees', 0, 'channels', 2, 'values'])).toStrictEqual([
      0, 0, 1, 1, 2, 1, 0, 2, 1, 1, 1, 2,
    ]);
  });
});
