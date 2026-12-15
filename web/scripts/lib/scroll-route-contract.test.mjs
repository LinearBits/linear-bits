import test from 'node:test';
import assert from 'node:assert/strict';
import { expectedScrollInterior } from './scroll-route-contract.mjs';

test('public and unrecognized roles never provide authenticated interior evidence', () => {
  for (const role of ['public', 'admin', '', undefined]) {
    assert.equal(expectedScrollInterior('/profile', role, true), null);
    assert.equal(expectedScrollInterior('/admin/users', role, true), null);
  }
});

test('unknown routes and tenantless ERP shells do not inherit a parent contract', () => {
  for (const path of [
    '/unknown',
    '/jobs/unknown',
    '/profile/unknown',
    '/erp',
    '/erp/sales',
    '/admin',
  ]) {
    assert.equal(expectedScrollInterior(path, 'pro', true), null);
  }
  assert.equal(expectedScrollInterior(undefined, 'pro'), null);
});

test('known member routes expose leaf selectors for Free and Pro sessions', () => {
  for (const role of ['free', 'pro']) {
    for (const path of ['/jobs', '/profile', '/learn/plans']) {
      const contract = expectedScrollInterior(path, role);
      assert.ok(contract?.selector);
      assert.ok(contract?.description);
      assert.notEqual(contract.selector, '#main-content');
    }
  }
});

test('Practice recognizes settled empty queues and populated detail without using its shell', () => {
  const contract = expectedScrollInterior('/learn/plans/#plan/example', 'pro');
  assert.deepEqual(contract, expectedScrollInterior('/learn/plans', 'pro'));
  assert.equal(contract.selector, '.plans-hub__empty, .plans-hub__queue-list, .plan-detail__body');
});

test('Accounts requires an independently verified admin and a ready workbench', () => {
  assert.equal(expectedScrollInterior('/admin/users', 'free'), null);
  const contract = expectedScrollInterior('/admin/users?search=example', 'free', true);
  assert.equal(contract.selector, '.admin-users-page[data-admin-workbench-state="ready"]');
});

test('Pro dashboard evidence is not assumed for the distinct Free dashboard', () => {
  assert.equal(expectedScrollInterior('/learn', 'free'), null);
  assert.equal(
    expectedScrollInterior('/learn/', 'pro').selector,
    '.learning-dashboard-body .lw__stat',
  );
});
