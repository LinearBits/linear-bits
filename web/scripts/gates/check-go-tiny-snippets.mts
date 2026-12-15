import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync, type SpawnSyncReturns } from 'node:child_process';
import { packLessons } from '../../src/plugins/authoringCatalog.testSupport';
import {
  computeSnippetGateDigest,
  mapConcurrent,
  readSnippetGateCache,
  runCommandAsync,
  snippetGateConcurrency,
  writeSnippetGateCache,
} from './snippetGateRunner.mts';

const lessons = packLessons.filter((lesson) =>
  lesson.blocks.some((block) => block.kind === 'code' && block.lang === 'go'),
);
const goVersionOut = spawnSync('go', ['version'], { encoding: 'utf8' });
const gateDigest = computeSnippetGateDigest(
  'go-tiny-snippets',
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

const cachedSummary = readSnippetGateCache('go-tiny-snippets', gateDigest);
if (cachedSummary) {
  console.log(cachedSummary);
  process.exit(0);
}

const workdir = mkdtempSync(join(tmpdir(), 'golang-tiny-'));
const failures: string[] = [];
let runnableCount = 0;
let codeBlockCount = 0;
let testBlockCount = 0;

const normalize = (value: string) => value.replace(/\r\n?/g, '\n');

function commandFailure(
  label: string,
  command: string,
  args: string[],
  cwd = workdir,
): SpawnSyncReturns<string> {
  const result = spawnSync(command, args, {
    cwd,
    encoding: 'utf8',
    timeout: 60_000,
    env: { ...process.env, GOWORK: 'off' },
  });
  if (result.error || result.status !== 0) {
    const detail =
      result.error?.message ||
      result.stderr.trim() ||
      result.stdout.trim() ||
      `exit ${result.status}`;
    failures.push(`${label}: ${command} ${args.join(' ')} failed: ${detail}`);
  }
  return result;
}

function goPackage(code: string): string | undefined {
  return /^package\s+([A-Za-z_][A-Za-z0-9_]*)\s*$/m.exec(code)?.[1];
}

function withPackage(code: string, packageName: string): string | undefined {
  if (!goPackage(code)) return undefined;
  return code.replace(/^package\s+[A-Za-z_][A-Za-z0-9_]*\s*$/m, `package ${packageName}`);
}

try {
  writeFileSync(join(workdir, 'go.mod'), 'module golangtinycheck\n');

  const filesToFormat: Array<{ label: string; file: string }> = [];
  const runnableTasks: Array<{
    label: string;
    file: string;
    directory: string;
    expectedStdout?: string;
  }> = [];

  for (const lesson of lessons) {
    const codeBlocks = lesson.blocks.filter((block) => block.kind === 'code');
    const runnableBlocks = codeBlocks.filter((block) => block.run !== undefined);
    if (runnableBlocks.length === 0) {
      failures.push(`${lesson.id}: no runnable Go block`);
      continue;
    }

    for (const [index, block] of codeBlocks.entries()) {
      codeBlockCount += 1;
      const label = `${lesson.id}:${block.id ?? index}`;
      if (block.lang !== 'go') {
        failures.push(`${label}: expected lang "go", received ${JSON.stringify(block.lang)}`);
        continue;
      }

      const directory = join(workdir, `block-${String(codeBlockCount).padStart(3, '0')}`);
      mkdirSync(directory);
      const isTest = block.run === undefined && /\bfunc\s+Test[A-Za-z0-9_]*\s*\(/.test(block.code);
      const file = join(directory, isTest ? 'snippet_test.go' : 'main.go');
      writeFileSync(file, block.code);
      filesToFormat.push({ label, file });

      if (!block.run) {
        if (!goPackage(block.code)) {
          failures.push(`${label}: non-runnable Go block has no package declaration`);
          continue;
        }
        if (isTest) {
          testBlockCount += 1;
          const support = withPackage(runnableBlocks[0].code, goPackage(block.code)!);
          if (!support) {
            failures.push(`${label}: could not build the test's lesson implementation`);
            continue;
          }
          writeFileSync(join(directory, 'implementation.go'), support);
        }
        continue;
      }

      runnableCount += 1;
      runnableTasks.push({
        label,
        file,
        directory,
        expectedStdout: block.run.expectedStdout,
      });
    }
  }

  if (filesToFormat.length > 0) {
    const formatted = spawnSync('gofmt', ['-l', ...filesToFormat.map((entry) => entry.file)], {
      encoding: 'utf8',
    });
    if (formatted.error || formatted.status !== 0) {
      failures.push(`gofmt: failed: ${formatted.error?.message ?? formatted.stderr}`);
    } else if (formatted.stdout.trim()) {
      const unformatted = new Set(
        formatted.stdout
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean),
      );
      for (const entry of filesToFormat) {
        if (unformatted.has(entry.file)) {
          failures.push(`${entry.label}: snippet is not gofmt-formatted`);
        }
      }
    }
  }

  const runFailures = await mapConcurrent(runnableTasks, snippetGateConcurrency(), async (task) => {
    const result = await runCommandAsync('go', ['run', task.file], {
      cwd: task.directory,
      env: { ...process.env, GOWORK: 'off' },
    });
    if (result.error || result.status !== 0) {
      const detail =
        result.error?.message ||
        result.stderr.trim() ||
        result.stdout.trim() ||
        `exit ${result.status}`;
      return `${task.label}: go run ${task.file} failed: ${detail}`;
    }
    if (
      task.expectedStdout !== undefined &&
      normalize(result.stdout) !== normalize(task.expectedStdout)
    ) {
      return `${task.label}: stdout mismatch\nexpected ${JSON.stringify(task.expectedStdout)}\nreceived ${JSON.stringify(result.stdout)}`;
    }
    return null;
  });
  for (const failure of runFailures) {
    if (failure) failures.push(failure);
  }

  commandFailure('Micro Coding packages', 'go', ['test', './...']);
  commandFailure('Micro Coding packages', 'go', ['vet', './...']);
} finally {
  rmSync(workdir, { recursive: true, force: true });
}

if (failures.length > 0) {
  console.error(failures.join('\n\n'));
  process.exit(1);
}

const summary = `✓ ${codeBlockCount} Micro Coding blocks are gofmt-clean, compile, test, and pass go vet; ${runnableCount} runnable labs match expected stdout; ${testBlockCount} test example${testBlockCount === 1 ? '' : 's'} passed.`;
writeSnippetGateCache('go-tiny-snippets', gateDigest, summary);
console.log(summary);
