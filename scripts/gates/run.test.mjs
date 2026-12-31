import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { GATES, TIERS } from './manifest.mjs';
import {
  formatDuration,
  formatList,
  formatSummary,
  parseArgs,
  runGates,
  selectGates,
  validateManifest,
} from './run.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const RUNNER = fileURLToPath(new URL('./run.mjs', import.meta.url));

const FIXTURE_TIERS = ['fast', 'pr', 'release'];
const FIXTURE = [
  { id: 'lint', tier: 'fast', command: 'true' },
  { id: 'unit', tier: 'pr', command: 'true' },
  { id: 'build', tier: 'release', command: 'true' },
  { id: 'types', tier: 'fast', command: 'true' },
  { id: 'budget', tier: 'release', command: 'true' },
];

const ids = (gates) => gates.map((gate) => gate.id);

test('no selection flags select every gate in manifest order', () => {
  assert.deepEqual(ids(selectGates(FIXTURE, {}, FIXTURE_TIERS)), ids(FIXTURE));
});

test('--tier selects that tier and every cheaper one, keeping manifest order', () => {
  assert.deepEqual(ids(selectGates(FIXTURE, { tier: 'fast' }, FIXTURE_TIERS)), ['lint', 'types']);
  assert.deepEqual(ids(selectGates(FIXTURE, { tier: 'pr' }, FIXTURE_TIERS)), [
    'lint',
    'unit',
    'types',
  ]);
  assert.deepEqual(ids(selectGates(FIXTURE, { tier: 'release' }, FIXTURE_TIERS)), ids(FIXTURE));
});

test('--only keeps manifest order whatever order the ids are given in', () => {
  assert.deepEqual(ids(selectGates(FIXTURE, { only: ['budget', 'lint'] }, FIXTURE_TIERS)), [
    'lint',
    'budget',
  ]);
});

test('--from starts at the named gate and composes with --tier and --only', () => {
  assert.deepEqual(ids(selectGates(FIXTURE, { from: 'build' }, FIXTURE_TIERS)), [
    'build',
    'types',
    'budget',
  ]);
  assert.deepEqual(ids(selectGates(FIXTURE, { tier: 'pr', from: 'unit' }, FIXTURE_TIERS)), [
    'unit',
    'types',
  ]);
  assert.deepEqual(
    ids(selectGates(FIXTURE, { from: 'unit', only: ['lint', 'budget'] }, FIXTURE_TIERS)),
    ['budget'],
  );
});

// A typo must not become a green run of nothing.
test('an unknown tier or gate id is an error', () => {
  assert.throws(() => selectGates(FIXTURE, { tier: 'nightly' }, FIXTURE_TIERS), /unknown tier/);
  assert.throws(() => selectGates(FIXTURE, { only: ['lint', 'nope'] }, FIXTURE_TIERS), /nope/);
  assert.throws(() => selectGates(FIXTURE, { from: 'nope' }, FIXTURE_TIERS), /nope/);
  assert.throws(
    () => selectGates(FIXTURE, { tier: 'fast', only: ['build'] }, FIXTURE_TIERS),
    /not in tier "fast": build/,
  );
  assert.throws(
    () => selectGates(FIXTURE, { tier: 'fast', from: 'unit' }, FIXTURE_TIERS),
    /not in tier "fast": unit/,
  );
});

test('parseArgs reads both flag spellings and rejects what it does not know', () => {
  assert.deepEqual(parseArgs([]), {
    list: false,
    help: false,
    tier: null,
    from: null,
    only: null,
    jobs: 1,
  });
  assert.deepEqual(
    parseArgs(['--list', '--tier', 'release', '--only', 'a, b,,c', '--from=b', '--jobs', '4']),
    {
      list: true,
      help: false,
      tier: 'release',
      from: 'b',
      only: ['a', 'b', 'c'],
      jobs: 4,
    },
  );
  assert.equal(parseArgs(['--tier=release']).tier, 'release');
  assert.equal(parseArgs(['-j', '2']).jobs, 2);
  assert.throws(() => parseArgs(['--jobs', '0']), /positive integer/);
  assert.throws(() => parseArgs(['--tier']), /--tier needs a value/);
  assert.throws(() => parseArgs(['--only', '--list']), /--only needs a value/);
  assert.throws(() => parseArgs(['--from=']), /--from needs a value/);
  assert.throws(() => parseArgs(['--onyl', 'a']), /unknown argument: --onyl/);
  assert.throws(() => parseArgs(['docs-check']), /unknown argument: docs-check/);
});

function fakeSpawn(statusById) {
  const calls = [];
  const spawn = (file, args, options) => {
    calls.push({ file, args, options });
    const command = args.at(-1);
    return { status: statusById[command] ?? 0, signal: null };
  };
  return { calls, spawn };
}

function fakeClock(stepMilliseconds) {
  let current = 0;
  return () => (current += stepMilliseconds);
}

test('gates run in order through bash with the recipe shell flags, cwd and env', async () => {
  const { calls, spawn } = fakeSpawn({});
  const results = await runGates(
    [
      { id: 'one', tier: 'release', command: 'first' },
      { id: 'two', tier: 'release', command: 'second', cwd: 'sub/dir', env: { MODE: 'ci' } },
    ],
    { root: '/repo', spawn, log: () => {}, now: fakeClock(250) },
  );
  assert.deepEqual(
    results.map((result) => [result.id, result.ok, result.exitCode, result.milliseconds]),
    [
      ['one', true, 0, 250],
      ['two', true, 0, 250],
    ],
  );
  assert.equal(calls[0].file, 'bash');
  assert.deepEqual(calls[0].args, ['-eu', '-o', 'pipefail', '-c', 'first']);
  assert.equal(calls[0].options.cwd, '/repo');
  assert.equal(calls[0].options.stdio, 'inherit');
  assert.equal(calls[1].options.cwd, '/repo/sub/dir');
  assert.equal(calls[1].options.env.MODE, 'ci');
  assert.equal(calls[0].options.env.MODE, process.env.MODE);
});

test('the first failing gate stops the run and keeps its exit code', async () => {
  const selected = [
    { id: 'one', tier: 'release', command: 'first' },
    { id: 'two', tier: 'release', command: 'second' },
    { id: 'three', tier: 'release', command: 'third' },
  ];
  const { calls, spawn } = fakeSpawn({ second: 7 });
  const lines = [];
  const results = await runGates(selected, {
    root: '/repo',
    spawn,
    log: (line) => lines.push(line),
    now: fakeClock(1500),
  });
  assert.deepEqual(ids(results), ['one', 'two']);
  assert.equal(calls.length, 2);
  assert.deepEqual(results[1], { id: 'two', ok: false, exitCode: 7, milliseconds: 1500 });
  assert.ok(lines.some((line) => line.includes('[2/3] two: second')));
  assert.ok(lines.some((line) => line === '<== two: FAIL in 1.5s'));

  const summary = formatSummary(selected, results);
  assert.match(summary, /pass\s+1\.5s\s+one/);
  assert.match(summary, /FAIL \(exit 7\)\s+1\.5s\s+two/);
  assert.match(summary, /not run\s+-\s+three/);
  assert.match(summary, /1\/3 gates passed in 3\.0s/);
});

test('a gate that cannot start or dies on a signal is a failure, never a pass', async () => {
  const selected = [{ id: 'one', tier: 'release', command: 'first' }];
  const options = { root: '/repo', log: () => {}, now: fakeClock(1) };
  const killed = await runGates(selected, {
    ...options,
    spawn: () => ({ status: null, signal: 'SIGTERM' }),
  });
  assert.deepEqual([killed[0].ok, killed[0].exitCode], [false, 1]);
  const missing = await runGates(selected, {
    ...options,
    spawn: () => ({ status: null, signal: null, error: new Error('spawn bash ENOENT') }),
  });
  assert.deepEqual([missing[0].ok, missing[0].exitCode], [false, 1]);
});

test('durations read as seconds, then minutes, then hours', () => {
  assert.equal(formatDuration(0), '0.0s');
  assert.equal(formatDuration(59_940), '59.9s');
  assert.equal(formatDuration(61_000), '1m 01s');
  assert.equal(formatDuration(3_723_000), '1h 02m 03s');
});

test('--list shows the environment and directory a gate runs with', () => {
  const listing = formatList([
    { id: 'build', tier: 'release', command: 'npm run build', env: { MODE: 'ci' }, cwd: 'app' },
  ]);
  assert.match(listing, /^#\s+id\s+tier\s+command$/m);
  assert.match(listing, /^1\s+build\s+release\s+MODE=ci npm run build {2}\(in app\)$/m);
});

test('validateManifest names every malformed record', () => {
  assert.deepEqual(validateManifest(FIXTURE, FIXTURE_TIERS), []);
  const problems = validateManifest(
    [
      { id: 'ok', tier: 'fast', command: 'true' },
      { id: 'ok', tier: 'fast', command: 'true' },
      { id: 'Bad_Id', tier: 'fast', command: 'true' },
      { id: 'no-tier', tier: 'nightly', command: 'true' },
      { id: 'no-command', tier: 'fast', command: ' ' },
      { id: 'outside', tier: 'fast', command: 'true', cwd: '../sibling' },
      { id: 'absolute', tier: 'fast', command: 'true', cwd: '/tmp' },
      { id: 'env', tier: 'fast', command: 'true', env: { PORT: 1 } },
      { id: 'extra', tier: 'fast', command: 'true', needs: ['docker'] },
    ],
    FIXTURE_TIERS,
  );
  assert.deepEqual(problems, [
    'ok: duplicate id',
    'Bad_Id: id must be kebab-case',
    'no-tier: tier must be one of fast, pr, release',
    'no-command: command must be a non-empty string',
    'outside: cwd must be a path inside the repository',
    'absolute: cwd must be a path inside the repository',
    'env: env must map names to strings',
    'extra: unknown field "needs"',
  ]);
});

test('the real manifest is well formed and the release tier is the whole of it', () => {
  assert.deepEqual(validateManifest(GATES, TIERS, { root: REPO_ROOT }), []);
  assert.deepEqual(ids(selectGates(GATES, { tier: 'release' })), ids(GATES));
});

test('release certification runs SDK and installed-pack contracts before Learn coverage', async (t) => {
  const release = selectGates(GATES, { tier: 'release' });
  const requiredCommands = [
    'npm run check:linearbits-sdk-api',
    'npm run test:sdk',
    'npm run test:sync-installed-packs',
  ];
  const coverageIndex = release.findIndex((gate) => gate.id === 'learn-test-ci');
  assert.ok(coverageIndex >= 0, 'Learn coverage must be part of release certification');
  for (const command of requiredCommands) {
    await t.test(command, async () => {
      const matching = release.filter((gate) => gate.command === command);
      assert.equal(matching.length, 1, `${command} must run exactly once`);
      const gate = matching[0];
      assert.ok(release.indexOf(gate) < coverageIndex, `${command} must precede Learn coverage`);
      const { calls, spawn } = fakeSpawn({ [command]: 7 });
      const results = await runGates(release, {
        root: REPO_ROOT,
        spawn,
        log: () => {},
        now: fakeClock(1),
      });
      assert.equal(calls.at(-1).args.at(-1), command);
      assert.deepEqual(results.at(-1), { id: gate.id, ok: false, exitCode: 7, milliseconds: 1 });
    });
  }
});

test('workspace library lint gates use their in-repo workspace source', () => {
  const libraries = new Map([
    ['shared-lint', 'packages/shared'],
    ['realtime-lint', 'packages/realtime'],
    ['sdk-lint', 'packages/sdk'],
  ]);
  for (const gate of GATES) {
    const library = libraries.get(gate.id);
    let command = gate.command;
    if (library) {
      const location = `cd ${library}`;
      assert.ok(command.includes(location), `${gate.id} must lint ${library}`);
      assert.match(command, /\/eslint" --config .* src --max-warnings=0$/);
      command = command.replace(location, 'cd .');
    }
    assert.doesNotMatch(command, /(^|[\s=])\.\.\//, `${gate.id} names another sibling path`);
    assert.doesNotMatch(gate.command, /\bmake\b.*\s-C\s/, `${gate.id} runs another Makefile`);
  }
});

test('make check is one call to the runner at the release tier', () => {
  const makefile = readFileSync(new URL('../../Makefile', import.meta.url), 'utf8');
  const recipe = /^check:[^\n]*\n((?:\t[^\n]*\n)+)/m.exec(makefile);
  assert.ok(recipe, 'Makefile has no check: recipe');
  assert.deepEqual(recipe[1].trimEnd().split('\n'), [
    '\tnode scripts/gates/run.mjs --tier release $(GATE_ARGS)',
  ]);
});

test('--jobs runs independent gates concurrently and stops scheduling after a failure', async () => {
  const selected = [
    { id: 'one', tier: 'fast', command: 'first' },
    { id: 'two', tier: 'fast', command: 'second' },
    { id: 'three', tier: 'fast', command: 'third' },
  ];
  const calls = [];
  const results = await runGates(selected, {
    root: '/repo',
    jobs: 2,
    spawn: async (_file, args) => {
      const cmd = args.at(-1);
      calls.push(cmd);
      return { status: cmd === 'second' ? 3 : 0, signal: null, stdout: `out:${cmd}`, stderr: '' };
    },
    log: () => {},
    now: fakeClock(100),
  });
  assert.equal(results.find((r) => r.id === 'two')?.exitCode, 3);
  assert.equal(results.find((r) => r.id === 'one')?.ok, true);
  assert.ok(calls.includes('first') && calls.includes('second'));
});

test('--list prints the selection without running a gate, and bad input exits 2', () => {
  const list = spawnSync(process.execPath, [RUNNER, '--list', '--tier', 'release'], {
    encoding: 'utf8',
  });
  assert.equal(list.status, 0, list.stderr);
  const rows = list.stdout.trimEnd().split('\n');
  assert.equal(rows.length, GATES.length + 1);
  for (const [index, gate] of GATES.entries()) {
    assert.ok(rows[index + 1].includes(` ${gate.id} `), `row ${index + 1} is not ${gate.id}`);
  }

  const unknown = spawnSync(process.execPath, [RUNNER, '--only', 'no-such-gate'], {
    encoding: 'utf8',
  });
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /no-such-gate/);
  assert.equal(unknown.stdout, '');
});
