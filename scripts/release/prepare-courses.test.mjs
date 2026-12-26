import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { ensureSiblingCourseBuilds } from '../build-workspaces.mjs';
import { prepareSiblingCourses } from './prepare-courses.mjs';

function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'course-setup-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const repoRoot = join(root, 'linear-bits');
  const courses = join(root, 'linear-courses');
  mkdirSync(repoRoot);
  mkdirSync(courses);
  return { repoRoot, courses };
}

test('an occupied sibling directory never gets overwritten', (t) => {
  const { repoRoot } = fixture(t);
  assert.throws(() => prepareSiblingCourses(repoRoot, {}), /Existing files were preserved/);
});

test('fresh math builds resolve the host KaTeX without replacing an installed course copy', (t) => {
  const { repoRoot, courses } = fixture(t);
  const host = join(repoRoot, 'node_modules/katex');
  const sibling = join(courses, 'node_modules/katex');
  mkdirSync(host, { recursive: true });
  mkdirSync(join(repoRoot, 'node_modules/.bin'));
  writeFileSync(join(repoRoot, 'node_modules/.bin/tsc'), '');
  mkdirSync(join(courses, 'courses'));
  ensureSiblingCourseBuilds({ repoRoot });
  assert.equal(realpathSync(sibling), realpathSync(host));
  rmSync(sibling);
  mkdirSync(sibling);
  ensureSiblingCourseBuilds({ repoRoot });
  assert.notEqual(realpathSync(sibling), realpathSync(host));
});

test('resolves nested web/node_modules/katex when root node_modules/katex is not hoisted', (t) => {
  const { repoRoot, courses } = fixture(t);
  const webKatex = join(repoRoot, 'web/node_modules/katex');
  const sibling = join(courses, 'node_modules/katex');
  mkdirSync(webKatex, { recursive: true });
  mkdirSync(join(repoRoot, 'node_modules/.bin'), { recursive: true });
  writeFileSync(join(repoRoot, 'node_modules/.bin/tsc'), '');
  mkdirSync(join(courses, 'courses'));
  ensureSiblingCourseBuilds({ repoRoot });
  assert.equal(realpathSync(sibling), realpathSync(webKatex));
});
