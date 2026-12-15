import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

function stripAnsi(value) {
  return value.replace(/\u001B\[[0-?]*[ -/]*[@-~]/g, '');
}

function fail(message) {
  throw new Error(message);
}

function auditNode(output, label) {
  const counters = new Map();
  for (const match of output.matchAll(
    /^\s*(?:#|ℹ)\s*(tests|pass|fail|cancelled|skipped|todo)\s+(\d+)\s*$/gm,
  )) {
    const values = counters.get(match[1]) ?? [];
    values.push(Number.parseInt(match[2], 10));
    counters.set(match[1], values);
  }

  const tests = counters.get('tests') ?? [];
  if (tests.length === 0 || tests.some((count) => count === 0)) {
    fail(`${label}: no non-empty Node test summary was reported`);
  }
  for (const name of ['pass', 'fail', 'cancelled', 'skipped', 'todo']) {
    if ((counters.get(name) ?? []).length !== tests.length) {
      fail(`${label}: incomplete Node test counters for ${name}`);
    }
  }
  const passed = counters.get('pass');
  const failed = counters.get('fail');
  const cancelled = counters.get('cancelled');
  const skipped = counters.get('skipped');
  const todo = counters.get('todo');
  for (let index = 0; index < tests.length; index += 1) {
    if (
      passed[index] !== tests[index] ||
      failed[index] !== 0 ||
      cancelled[index] !== 0 ||
      skipped[index] !== 0 ||
      todo[index] !== 0
    ) {
      fail(
        `${label}: incomplete Node tests (tests=${tests[index]}, pass=${passed[index]}, fail=${failed[index]}, cancelled=${cancelled[index]}, skipped=${skipped[index]}, todo=${todo[index]})`,
      );
    }
  }
}

function auditVitest(output, label) {
  const summaries = [...output.matchAll(/^\s*Tests\s+(.+?)\s+\((\d+)\)\s*$/gm)];
  if (summaries.length === 0) fail(`${label}: no Vitest test summary was reported`);
  for (const [, disposition, totalText] of summaries) {
    const total = Number.parseInt(totalText, 10);
    const passedMatch = disposition.match(/(?:^|\s)(\d+)\s+passed(?:\s|$)/);
    const passed = passedMatch ? Number.parseInt(passedMatch[1], 10) : 0;
    if (
      total === 0 ||
      passed !== total ||
      /\b(?:failed|skipped|pending|todo|cancelled)\b/i.test(disposition)
    ) {
      fail(`${label}: incomplete Vitest tests (${disposition.trim()} (${total}))`);
    }
  }
}

export function auditTestLane(rawOutput, mode, label = 'test lane') {
  const output = stripAnsi(rawOutput);
  if (/#[ \t]*SKIP\b/i.test(output) || /^\s*[↓○]\s/m.test(output)) {
    fail(`${label}: explicit skipped or todo test marker found`);
  }
  if (/\bskip(?:ped)?\b[^\n]*\bunavailable\b|\bunavailable\b[^\n]*\bskip(?:ped)?\b/i.test(output)) {
    fail(`${label}: unavailable capability was skipped`);
  }

  if (mode === 'node' || mode === 'mixed') auditNode(output, label);
  if (mode === 'vitest' || mode === 'mixed') auditVitest(output, label);
  if (!['node', 'vitest', 'mixed'].includes(mode)) fail(`${label}: unknown audit mode ${mode}`);
}

// A string compare against argv[1] misses a path with spaces (percent-encoded in
// the URL) or a symlink, and the audit then exited 0 without reading the log.
if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  const [mode, logPath, label = 'test lane'] = process.argv.slice(2);
  if (!mode || !logPath) {
    console.error('Usage: testLaneAudit.mjs <node|vitest|mixed> <log-path> [label]');
    process.exit(2);
  }
  try {
    auditTestLane(readFileSync(logPath, 'utf8'), mode, label);
    console.log(`[ok] ${label}: strict zero-skip evidence`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
