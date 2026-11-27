import { afterEach, describe, expect, test } from 'bun:test';
import { makeId } from '../src/lib/db';

const originalCrypto = globalThis.crypto;

afterEach(() => {
  Object.defineProperty(globalThis, 'crypto', { configurable: true, value: originalCrypto });
});

describe('local record identifiers', () => {
  test('uses randomUUID when the browser provides it', () => {
    const id = '12345678-1234-4123-8123-123456789abc';
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: {
        randomUUID: () => id,
        getRandomValues: () => { throw new Error('Fallback should not run'); }
      }
    });

    expect(makeId()).toBe(id);
  });

  test('creates unique UUID v4 values without randomUUID', () => {
    let seed = 0;
    Object.defineProperty(globalThis, 'crypto', {
      configurable: true,
      value: {
        getRandomValues: (bytes: Uint8Array) => {
          for (let index = 0; index < bytes.length; index += 1) bytes[index] = seed + index;
          return bytes;
        }
      }
    });

    const first = makeId();
    seed = 16;
    const second = makeId();

    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(second).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(second).not.toBe(first);
  });
});
