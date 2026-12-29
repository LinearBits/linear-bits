import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { scrollRouteInventory } from './scroll-route-inventory.mjs';
const routeSource =
  "segment: 'home', segment: 'learn', segment: 'learn/plans', segment: 'profile', segment: 'jobs', segment: 'erp', segment: 'learn'";
test('public inventory includes every declared surface and explicit missing-route evidence once', () => {
  const routes = scrollRouteInventory({ routeSource, missingPath: '/missing-fixture' });
  assert.ok(routes.includes('/home'));
  assert.ok(routes.includes('/profile'));
  assert.ok(routes.includes('/erp/site'));
  assert.ok(routes.includes('/missing-fixture'));
  assert.equal(routes.filter((path) => path === '/learn').length, 1);
});
test('member inventory covers nested Jobs and personal ERP without adding tenant fixtures', () => {
  const routes = scrollRouteInventory({ routeSource, role: 'pro' });
  assert.ok(routes.includes('/learn/plans'));
  assert.ok(routes.includes('/jobs/work-search'));
  assert.ok(routes.includes('/erp/course-workbench'));
  assert.ok(!routes.includes('/home'));
  assert.ok(!routes.some((path) => path.includes('tenant=')));
  assert.deepEqual(routes, scrollRouteInventory({ routeSource, role: 'free' }));
});
test('default admin sweep covers registered modules and the articles extension once', () => {
  const routes = scrollRouteInventory({ routeSource, admin: true });
  const expected = new Set(['/admin', '/admin/overview', '/admin/articles']);
  for (const file of [
    'shell/adminRegistryModules.tsx',
    'modules/companies/companiesModule.ts',
    'modules/comps/compsModule.ts',
  ]) {
    const source = readFileSync(
      new URL('../../src/surfaces/platform/admin/' + file, import.meta.url),
      'utf8',
    );
    const paths = [...source.matchAll(/path:\s*['"]([^'"]+)['"]/g)];
    assert.ok(paths.length, 'Missing route declarations in ' + file);
    for (const [, path] of paths) expected.add('/admin/' + path);
  }
  assert.ok(expected.has('/admin/users'));
  assert.deepEqual(new Set(routes), expected);
  assert.equal(routes.length, expected.size);
});
