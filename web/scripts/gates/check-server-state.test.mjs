import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  compareServerState,
  countServerState,
  isScannedFile,
  lowerBaseline,
} from './check-server-state.mjs';

describe('server-state ratchet', () => {
  it('counts module state and self-guarding effects', () => {
    const counts = countServerState(`
      import { useEffect } from 'react';
      const SUPPORTED = new Set(['a', 'b']);
      const byId = new Map();
      const loadCache = {};
      const CACHE_TTL_MS = 60_000;
      const clearCache = () => byId.clear();
      let pending = null;
      export function Screen() {
        useEffect(() => {
          let cancelled = false;
          void load().then(() => { if (!cancelled) set(); });
          return () => { cancelled = true; };
        }, []);
        React.useEffect(() => {
          const controller = new AbortController();
          return () => controller.abort();
        }, []);
        useEffect(() => { document.title = 'x'; }, []);
      }
    `);
    assert.deepEqual(counts, { 'module-state': 3, 'effect-guard': 2 });
  });

  it('skips tests, generated files and test support', () => {
    assert.equal(isScannedFile('surfaces/a/Screen.tsx'), true);
    assert.equal(isScannedFile('surfaces/a/Screen.test.tsx'), false);
    assert.equal(isScannedFile('content/_generated/catalog.ts'), false);
    assert.equal(isScannedFile('shell/routing/routeTable.generated.tsx'), false);
    assert.equal(isScannedFile('lib/test-support/fake.ts'), false);
  });

  it('fails a new file or a raised count, and only lowers on update', () => {
    const baseline = { 'module-state': { 'a.ts': 2 }, 'effect-guard': {} };
    assert.equal(
      compareServerState({ 'module-state': { 'a.ts': 2 }, 'effect-guard': {} }, baseline).length,
      0,
    );
    assert.equal(
      compareServerState({ 'module-state': { 'a.ts': 3 }, 'effect-guard': {} }, baseline).length,
      1,
    );
    assert.equal(
      compareServerState(
        { 'module-state': { 'a.ts': 2 }, 'effect-guard': { 'b.tsx': 1 } },
        baseline,
      ).length,
      1,
    );
    assert.equal(
      compareServerState({ 'module-state': { 'a.ts': 1 }, 'effect-guard': {} }, baseline).length,
      1,
    );
    assert.deepEqual(
      lowerBaseline({ 'module-state': { 'a.ts': 5, 'new.ts': 1 }, 'effect-guard': {} }, baseline),
      { 'module-state': { 'a.ts': 2 }, 'effect-guard': {} },
    );
  });
});
