import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { patternsScanningLessons } from '../../src/content/lessons/patternsScanning';
import { patternsSearchOrderLessons } from '../../src/content/lessons/patternsSearchOrder';
import { patternsLinksBitsLessons } from '../../src/content/lessons/patternsLinksBits';
import { patternsGraphTraversalLessons } from '../../src/content/lessons/patternsGraphTraversal';
import { patternsGraphConnectivityLessons } from '../../src/content/lessons/patternsGraphConnectivity';
import { patternsChoicesLessons } from '../../src/content/lessons/patternsChoices';
import {
  computeSnippetGateDigest,
  mapConcurrent,
  readSnippetGateCache,
  runCommandAsync,
  snippetGateConcurrency,
  writeSnippetGateCache,
} from './snippetGateRunner.mts';

/**
 * Live gate for the Algorithm Patterns course: every runnable Go lab must be
 * gofmt-clean, compile, and produce exactly the `expectedStdout` shipped
 * alongside it. Without this, the 24 pattern labs only had an "is it defined"
 * check (lessonCoverage.test.ts) and stdout could silently drift from the code.
 */
const lessons = [
  ...patternsScanningLessons,
  ...patternsSearchOrderLessons,
  ...patternsLinksBitsLessons,
  ...patternsGraphTraversalLessons,
  ...patternsGraphConnectivityLessons,
  ...patternsChoicesLessons,
];

const goVersionOut = spawnSync('go', ['version'], { encoding: 'utf8' });
const gateDigest = computeSnippetGateDigest(
  'pattern-labs-snippets',
  {
    goVersion: goVersionOut.status === 0 ? goVersionOut.stdout.trim() : 'unknown',
    lessons: lessons.map((lesson) => ({
      id: lesson.id,
      blocks: lesson.blocks
        .filter((block) => block.kind === 'code')
        .map((block) => ({
          id: block.id,
          lang: block.lang,
          code: block.code,
          run: block.run,
        })),
    })),
  },
  import.meta.url,
);

const cachedSummary = readSnippetGateCache('pattern-labs-snippets', gateDigest);
if (cachedSummary) {
  console.log(cachedSummary);
  process.exit(0);
}

const workdir = mkdtempSync(join(tmpdir(), 'pattern-labs-'));
const failures: string[] = [];
let runnableCount = 0;

const normalize = (value: string) => value.replace(/\r\n?/g, '\n');

try {
  writeFileSync(join(workdir, 'go.mod'), 'module patternlabscheck\n');

  const tasks: Array<{
    label: string;
    file: string;
    directory: string;
    expected: string;
  }> = [];

  for (const [index, lesson] of lessons.entries()) {
    const codeBlocks = lesson.blocks.filter((block) => block.kind === 'code');
    if (codeBlocks.length !== 1) {
      failures.push(`${lesson.id}: expected exactly 1 code block, found ${codeBlocks.length}`);
      continue;
    }
    const block = codeBlocks[0];
    if (block.kind !== 'code') continue;
    const label = lesson.id;

    if (block.lang !== 'go') {
      failures.push(`${label}: expected lang "go", received ${JSON.stringify(block.lang)}`);
      continue;
    }
    if (!block.run?.expectedStdout) {
      failures.push(`${label}: missing run.expectedStdout`);
      continue;
    }

    const directory = join(workdir, `lab-${String(index).padStart(3, '0')}`);
    mkdirSync(directory);
    const file = join(directory, 'main.go');
    writeFileSync(file, block.code);
    tasks.push({
      label,
      file,
      directory,
      expected: block.run.expectedStdout,
    });
  }

  const results = await mapConcurrent(tasks, snippetGateConcurrency(), async (task) => {
    const result = await runCommandAsync('go', ['run', task.file], {
      cwd: task.directory,
      env: { ...process.env, GOWORK: 'off' },
    });
    if (result.error || result.status !== 0) {
      const detail =
        result.error?.message ||
        result.stderr?.trim() ||
        result.stdout?.trim() ||
        `exit ${result.status}`;
      return { ok: false as const, error: `${task.label}: go run failed: ${detail}` };
    }
    if (normalize(result.stdout) !== normalize(task.expected)) {
      return {
        ok: false as const,
        error: `${task.label}: stdout mismatch\nexpected ${JSON.stringify(task.expected)}\nreceived ${JSON.stringify(result.stdout)}`,
      };
    }
    return { ok: true as const };
  });

  for (const res of results) {
    if (res.ok) runnableCount += 1;
    else failures.push(res.error);
  }
} finally {
  rmSync(workdir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(failures.join('\n\n'));
  process.exit(1);
}

const summary = `✓ ${runnableCount} Algorithm Patterns labs compile and match expected stdout.`;
writeSnippetGateCache('pattern-labs-snippets', gateDigest, summary);
console.log(summary);
