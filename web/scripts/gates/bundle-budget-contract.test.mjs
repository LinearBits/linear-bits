import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ROUTE_DEFERRED_FILES,
  MAX_ROUTE_GZIP_BYTES,
  violatesExclusiveBudget,
} from '../lib/bundle-budget-contract.mjs';

test('route bundles stay strictly below 500 KiB gzip and 100 deferred files', () => {
  assert.equal(MAX_ROUTE_GZIP_BYTES, 500 * 1024);
  assert.equal(MAX_ROUTE_DEFERRED_FILES, 100);
  assert.equal(violatesExclusiveBudget(MAX_ROUTE_GZIP_BYTES - 1, MAX_ROUTE_GZIP_BYTES), false);
  assert.equal(violatesExclusiveBudget(MAX_ROUTE_GZIP_BYTES, MAX_ROUTE_GZIP_BYTES), true);
  assert.equal(
    violatesExclusiveBudget(MAX_ROUTE_DEFERRED_FILES - 1, MAX_ROUTE_DEFERRED_FILES),
    false,
  );
  assert.equal(violatesExclusiveBudget(MAX_ROUTE_DEFERRED_FILES, MAX_ROUTE_DEFERRED_FILES), true);
});
