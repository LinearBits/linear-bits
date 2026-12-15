import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  paidBrowserBoundaryFailures,
  PAID_CONTENT_CANARIES,
} from './check-paid-browser-boundary.mjs';

test('paid browser boundary scans nested chunks and rejects authored source', () => {
  const root = mkdtempSync(path.join(os.tmpdir(), 'linear-paid-boundary-'));
  try {
    mkdirSync(path.join(root, 'assets'));
    writeFileSync(path.join(root, 'assets', 'safe.js'), 'export const title="Clone Graph";');
    assert.deepEqual(paidBrowserBoundaryFailures([root]), []);

    writeFileSync(
      path.join(root, 'assets', 'paid.js'),
      `export const answer=${JSON.stringify(PAID_CONTENT_CANARIES[0])};`,
    );
    assert.equal(paidBrowserBoundaryFailures([root]).length, 1);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
