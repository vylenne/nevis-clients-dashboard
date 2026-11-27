import { readFileSync } from 'node:fs';
import path from 'node:path';

const expectedFixtureFile = path.resolve(import.meta.dirname, '../fixtures/clients.expected.json');

/** The independently kept copy of the original payload, as raw text. */
export function readExpectedPayloadText(): string {
  return readFileSync(expectedFixtureFile, 'utf8');
}

/** The independently kept copy of the original payload, freshly parsed on every call. */
export function readExpectedPayload(): unknown {
  return JSON.parse(readExpectedPayloadText());
}

/** Recursively freezes a value so any mutation by code under test throws in strict mode. */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const key of Object.keys(value)) {
      deepFreeze(Object.getOwnPropertyDescriptor(value, key)?.value);
    }
    Object.freeze(value);
  }
  return value;
}
