import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertScrollAdmin,
  assertScrollGeometry,
  classifyScrollCoverage,
  summarizeScrollResults,
} from './scroll-smoke-contract.mjs';

test('a signed-in viewer behind a gate never counts as authenticated content', () => {
  assert.equal(classifyScrollCoverage({ redirected: true }, true), 'redirect');
  assert.equal(classifyScrollCoverage({ accessGate: true }, true), 'access-gate');
  assert.equal(classifyScrollCoverage({ missing: true, accessGate: true }, true), 'not-found');
  assert.equal(classifyScrollCoverage({ unavailable: true }, true), 'unavailable');
  assert.equal(classifyScrollCoverage({ error: true }, true), 'error-state');
  assert.equal(classifyScrollCoverage({}, true), 'authenticated-shell');
  assert.equal(classifyScrollCoverage({ interiorReady: true }, true), 'authenticated-interior');
  assert.equal(classifyScrollCoverage({}, false), 'public-content');
});

test('owner verification requires the authoritative admin grant', () => {
  assert.throws(() => assertScrollAdmin({ body: { admin_role: 'owner' } }, true), /admin access/);
  assert.doesNotThrow(() => assertScrollAdmin({ body: { is_admin: true } }, true));
  assert.doesNotThrow(() => assertScrollAdmin(null, false));
  assert.throws(
    () => assertScrollAdmin({ body: { is_admin: true, admin_role: 'viewer' } }, true, 'owner'),
    /admin role/,
  );
  assert.doesNotThrow(() =>
    assertScrollAdmin({ body: { is_admin: true, admin_role: 'owner' } }, true, 'owner'),
  );
});

test('failed and gated cases do not inflate successful interior or interaction counts', () => {
  const result = summarizeScrollResults([
    { status: 'passed', coverage: 'access-gate', interactions: ['wheel'] },
    { status: 'passed', coverage: 'authenticated-interior', interactions: ['wheel', 'touch'] },
    { status: 'failed', coverage: 'authenticated-interior', interactions: ['keyboard'] },
  ]);
  assert.deepEqual(result, {
    passed: 2,
    failed: 1,
    coverage: { 'access-gate': 1, 'authenticated-interior': 1 },
    interactions: { wheel: 2, touch: 1 },
    interactionsByCoverage: {
      'access-gate': { wheel: 1 },
      'authenticated-interior': { wheel: 1, touch: 1 },
    },
  });
});

test('zero-height overflowing content cannot pass as a page with nothing to scroll', () => {
  const page = {
    documentOverflow: [0, 0],
    rootScroll: [0, 0],
    viewportTop: 0,
    rootTop: 0,
    visualPageTop: 0,
    unownedOverflow: 0,
    collapsedScrollers: ['table viewport'],
  };
  assert.throws(() => assertScrollGeometry(page), /Collapsed scroll area/);
  assert.doesNotThrow(() => assertScrollGeometry({ ...page, collapsedScrollers: [] }));
});
