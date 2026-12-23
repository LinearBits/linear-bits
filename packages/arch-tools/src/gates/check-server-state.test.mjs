import assert from 'node:assert/strict';
import test from 'node:test';
import {
  compareServerState,
  countServerState,
  isServerStateScannedFile,
  lowerServerStateBaseline,
} from './check-server-state.mjs';

test('counts top-level let, empty collections, and stateful cache bindings', () => {
  const src = `
    let a = 1, b = 2;
    export let c: string | null = null;
    const m = new Map<string, number>();
    const s = new Set();
    const wm = new WeakMap<object, string>();
    const filled = new Set(['x']);
    const myCache = {};
    const listCache = [];
    const builtCache = createCache();
    const cacheTtlMs = 5000;
    const clearCache = () => {};
    export function inside() {
      let local = 0;
      const localMap = new Map();
      return local + localMap.size;
    }
  `;
  const counts = countServerState(src, 'sample.ts');
  assert.deepEqual(counts, { 'module-state': 9, 'effect-guard': 0 });
});

test('ignores top-level non-state cache names and comments/strings', () => {
  const src = `
    // let commented = 1;
    const note = "let fake = new Map()";
    const tpl = \`new WeakMap() \${1 + 2} let x = 1\`;
    const cacheEnabled = true;
    const cacheFn = () => new Map();
  `;
  assert.deepEqual(countServerState(src, 'clean.ts'), { 'module-state': 0, 'effect-guard': 0 });
});

test('counts effect guards with AbortController and boolean flags', () => {
  const src = `
    export function Comp() {
      useEffect(() => {
        const ctrl = new AbortController();
        fetch('/api', { signal: ctrl.signal });
        return () => ctrl.abort();
      }, []);
      React.useLayoutEffect(function load() {
        let cancelled = false;
        void Promise.resolve().then(() => {
          if (!cancelled) console.log('ok');
        });
        return () => { cancelled = true; };
      }, []);
      useEffect(() => {
        let count = 0;
        count += 1;
      }, []);
      return null;
    }
  `;
  assert.deepEqual(countServerState(src, 'Comp.tsx'), { 'module-state': 0, 'effect-guard': 2 });
});

test('handles TSX text apostrophes and self-closing icons before closing tags', () => {
  const src = `
    export function Card() {
      return (
        <div>
          <p>Don't lose this apostrophe</p>
          <button type="button">
            <Icon className="h-3.5 w-3.5" /> Retry
          </button>
        </div>
      );
    }
    let leaked = 0;
    const map = new Map<string, { a: number; b: string }>();
    const constArr = ['a', 'b'] as const;
  `;
  assert.deepEqual(countServerState(src, 'Card.tsx'), { 'module-state': 2, 'effect-guard': 0 });
});

test('scanned file filter matches production ts/tsx only', () => {
  assert.equal(isServerStateScannedFile('apps/erp/store.ts'), true);
  assert.equal(isServerStateScannedFile('apps/erp/View.tsx'), true);
  assert.equal(isServerStateScannedFile('apps/erp/types.d.ts'), false);
  assert.equal(isServerStateScannedFile('apps/erp/store.test.ts'), false);
  assert.equal(isServerStateScannedFile('apps/erp/__tests__/x.ts'), false);
  assert.equal(isServerStateScannedFile('apps/erp/foo.generated.ts'), false);
});

test('compare and lower implement shrink-only ratchet', () => {
  const baseline = {
    'module-state': { 'a.ts': 3, 'b.ts': 1 },
    'effect-guard': { 'c.tsx': 2 },
  };
  const found = {
    'module-state': { 'a.ts': 2, 'd.ts': 1 },
    'effect-guard': { 'c.tsx': 3 },
  };
  const problems = compareServerState(found, baseline);
  assert.equal(problems.length, 4);
  assert.deepEqual(lowerServerStateBaseline(found, baseline), {
    'module-state': { 'a.ts': 2 },
    'effect-guard': { 'c.tsx': 2 },
  });
});
