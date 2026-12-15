import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isExpectedLongSessionRuntimeIssue,
  loadingFailureIssue,
  longSessionRouteContract,
  longSessionRouteFailures,
  responseFailureIssue,
} from './longSessionGate.lib.mjs';

test('ignores only the local optional reminder preference 404', () => {
  const detail =
    'http://127.0.0.1:8070/api/learning-reminders/preferences Failed to load resource: the server responded with a status of 404 (Not Found)';
  assert.equal(
    isExpectedLongSessionRuntimeIssue('browser-log', 'profile', detail, { localBase: true }),
    true,
  );
  assert.equal(
    isExpectedLongSessionRuntimeIssue('browser-log', 'profile', detail, { localBase: false }),
    false,
  );
  assert.equal(
    isExpectedLongSessionRuntimeIssue('browser-log', 'admin', detail, { localBase: true }),
    false,
  );
  assert.equal(
    isExpectedLongSessionRuntimeIssue('browser-log', 'profile', detail.replace('404', '500'), {
      localBase: true,
    }),
    false,
  );
});

test('binds every authenticated Studio state to its real non-gate surface', () => {
  assert.equal(
    longSessionRouteContract('learn/studio?page=gallery').expectedSelector,
    '.studio-gallery-body',
  );
  assert.equal(
    longSessionRouteContract('learn/studio?item=backtracking-pruning').expectedSelector,
    '.lesson-layout',
  );
  assert.equal(
    longSessionRouteContract('learn/studio?item=n-queens').expectedSelector,
    '[data-testid="problem-studio-book"]',
  );
  assert.equal(
    longSessionRouteContract('learn/studio?item=backtracking-checkpoint').expectedSelector,
    '.checkpoint-surface',
  );
  assert.equal(
    longSessionRouteContract('learn/studio').expectedSelector,
    'main#main-content[data-route="workspace"][aria-label="Studio"]',
  );
});

test('requires the authenticated admin shell and rejects gate states', () => {
  const contract = longSessionRouteContract('admin');
  assert.deepEqual(
    longSessionRouteFailures(
      {
        main: true,
        route: 'admin',
        selectorFound: true,
        expectedTextFound: true,
        gateFound: false,
        forbiddenTextFound: [],
      },
      contract,
      { authenticated: true },
    ),
    [],
  );
  assert.deepEqual(
    longSessionRouteFailures(
      {
        main: true,
        route: 'admin',
        selectorFound: false,
        expectedTextFound: false,
        gateFound: true,
        forbiddenTextFound: ['Access denied'],
      },
      contract,
      { authenticated: false },
    ),
    [
      'authenticated smoke credential is required',
      'expected authenticated surface .admin-app-shell',
      'expected authenticated text "Home"',
      'authentication or entitlement gate rendered',
      'forbidden gate state rendered: Access denied',
    ],
  );
});

test('treats cancellation as cancellation and reports real network failures', () => {
  assert.equal(
    loadingFailureIssue({ canceled: true, errorText: 'net::ERR_ABORTED' }, 'admin'),
    null,
  );
  assert.equal(
    loadingFailureIssue({ canceled: false, errorText: 'net::ERR_CONNECTION_RESET' }, 'admin'),
    'network load failed on admin: net::ERR_CONNECTION_RESET',
  );
  assert.equal(
    responseFailureIssue(
      { type: 'Fetch', response: { status: 401, url: 'http://127.0.0.1/api/admin/me' } },
      'admin',
    ),
    'HTTP 401 Fetch on admin: http://127.0.0.1/api/admin/me',
  );
  assert.equal(
    responseFailureIssue(
      { type: 'Fetch', response: { status: 404, url: 'http://127.0.0.1/api/bookings/x' } },
      'book',
    ),
    null,
  );
  assert.equal(
    responseFailureIssue(
      { type: 'Image', response: { status: 404, url: 'http://127.0.0.1/missing.webp' } },
      'learn',
    ),
    'HTTP 404 Image on learn: http://127.0.0.1/missing.webp',
  );
});
