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
test('verified admin inventory follows registry leaf paths and excludes member assumptions', () => {
  assert.deepEqual(
    scrollRouteInventory({
      routeSource,
      admin: true,
      adminSource: "path: 'users', path: 'data', path: 'users'",
    }),
    ['/admin', '/admin/overview', '/admin/users', '/admin/data'],
  );
});
