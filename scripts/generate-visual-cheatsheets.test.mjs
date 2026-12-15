import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  CHEATSHEET_ROOMS,
  renderCheatsheetSvg,
  generateAllCheatsheets,
} from './generate-visual-cheatsheets.mjs';

test('renderCheatsheetSvg produces valid SVG with room metadata and invariants', () => {
  const svg = renderCheatsheetSvg('two-pointers');

  assert.ok(svg.startsWith('<?xml version="1.0"'));
  assert.ok(svg.includes('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('Two Pointers Hall'));
  assert.ok(svg.includes('Ness'));
  assert.ok(svg.includes('Balance Scale'));
  assert.ok(svg.includes('CORE NON-NEGOTIABLE INVARIANT'));
  assert.ok(svg.includes('https://linearbits.com/start?problem=two-pointers&amp;ref=cheatsheet'));
  assert.ok(svg.includes('left &lt; right; if (nums[l] + nums[r] &gt; target)'));
  assert.ok(!svg.includes('left < right;'));
});

test('generateAllCheatsheets writes cheatsheet files for all defined rooms', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'lb-cheatsheets-'));

  try {
    const files = generateAllCheatsheets(tempDir);
    assert.equal(files.length, Object.keys(CHEATSHEET_ROOMS).length);

    for (const f of files) {
      assert.ok(existsSync(f), `File ${f} must exist on disk`);
    }
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});
