import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compareRawFetch,
  countRawFetch,
  isScannedFile,
  lowerBaseline,
} from './check-raw-fetch.mjs';

describe('raw-fetch ratchet', () => {
  it('counts fetch, window.fetch, globalThis.fetch and self.fetch calls only', () => {
    const count = countRawFetch(`
      const a = await fetch('/x');
      const b = await window.fetch('/y');
      const c = await globalThis.fetch('/z');
      const d = await self.fetch('/w');
      const e = await platformFetchResult('/ok');
      const f = client.fetch('/not-global');
      const g = { fetch: window.fetch };
      const h = String('fetch(');
    `);
    assert.equal(count, 4);
  });

  it('skips tests, generated files and test support', () => {
    assert.equal(isScannedFile('surfaces/a/api.ts'), true);
    assert.equal(isScannedFile('surfaces/a/api.test.ts'), false);
    assert.equal(isScannedFile('lib/_generated/x.ts'), false);
    assert.equal(isScannedFile('lib/test-support/net.ts'), false);
  });

  it('fails a new file or a raised count, and only lowers on update', () => {
    assert.equal(compareRawFetch({ 'a.ts': 1 }, { 'a.ts': 1 }).length, 0);
    assert.equal(compareRawFetch({ 'a.ts': 2 }, { 'a.ts': 1 }).length, 1);
    assert.equal(compareRawFetch({ 'a.ts': 1, 'b.ts': 1 }, { 'a.ts': 1 }).length, 1);
    assert.equal(compareRawFetch({}, { 'a.ts': 1 }).length, 1);
    assert.deepEqual(lowerBaseline({ 'a.ts': 1, 'b.ts': 5 }, { 'a.ts': 3 }), { 'a.ts': 1 });
    assert.deepEqual(lowerBaseline({}, { 'a.ts': 3 }), {});
  });
});
