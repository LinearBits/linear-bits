#!/usr/bin/env node
/**
 * `check:lint`: ESLint over `src` and `scripts`, one fresh process per shard.
 *
 * One `eslint src scripts` process stopped fitting in an 8 GB heap once the ERP
 * modules landed. Every process pays for the whole-project type program (about
 * 4.7 GB live after GC) and then keeps what its own files add, so
 * one process over everything ran out while each shard here peaks near 5 GB.
 * If a shard nears HEAP_MB, split it; if the shared floor itself nears HEAP_MB,
 * more shards will not help and the heap has to grow.
 *
 * Nothing is weakened: same config, same rules, `--max-warnings=0` per shard (so
 * zero overall), and no `--cache` (the typed rules and no-cycle read other files,
 * so a per-file cache could pass a file whose imports changed under it).
 *
 * Coverage is exact by construction: a file belongs to the most specific listed
 * directory that contains it (a shard ignores the listed directories nested in
 * it), and the last shard lints `src scripts` with every listed directory
 * ignored, so a new directory lands there without anyone editing this list.
 * Every shard runs even after one fails, so one run reports every problem.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const HEAP_MB = 8192;
const TARGETS = ['src', 'scripts'];
/** Linted in their own process; everything else under TARGETS is the last shard. */
const OWN_SHARDS = [
  'src/surfaces/platform/admin',
  'src/surfaces/learning/learn',
  'src/surfaces/learning',
  'src/surfaces/career',
  'src/surfaces',
  'src/shell',
];

const require = createRequire(import.meta.url);
const eslintPkgPath = require.resolve('eslint/package.json');
const eslintBin = resolve(dirname(eslintPkgPath), require(eslintPkgPath).bin.eslint);

for (const dir of OWN_SHARDS) {
  if (!existsSync(resolve(ROOT, dir))) {
    console.error(
      `✗ lint shard ${dir} does not exist; update OWN_SHARDS in scripts/gates/lint-sharded.mjs`,
    );
    process.exit(2);
  }
}

const ignoring = (dirs) => dirs.flatMap((dir) => ['--ignore-pattern', `${dir}/**`]);
const shards = [
  ...OWN_SHARDS.map((dir) => ({
    label: dir,
    args: [dir, ...ignoring(OWN_SHARDS.filter((other) => other.startsWith(`${dir}/`)))],
  })),
  { label: `${TARGETS.join(' + ')} (rest)`, args: [...TARGETS, ...ignoring(OWN_SHARDS)] },
];

const args = process.argv.slice(2);
const onlyValues = args
  .filter((arg) => arg.startsWith('--only='))
  .flatMap((arg) => arg.slice('--only='.length).split(','))
  .map((s) => s.trim())
  .filter(Boolean);
const eslintExtraArgs = args.filter((arg) => !arg.startsWith('--only='));
const concurrencyRaw = Number.parseInt(process.env.LINT_CONCURRENCY ?? '1', 10);
const concurrency = Number.isInteger(concurrencyRaw) && concurrencyRaw > 0 ? concurrencyRaw : 1;

const selectedShards = onlyValues.length
  ? shards.filter((shard) => onlyValues.some((needle) => shard.label.includes(needle)))
  : shards;
if (selectedShards.length === 0) {
  console.error(`✗ no lint shards matched --only=${onlyValues.join(',')}`);
  process.exit(2);
}

const failed = [];
async function runShard({ label, args: shardArgs }) {
  const started = Date.now();
  console.log(`▶ eslint ${label}`);
  const result = await new Promise((resolveRun) => {
    const child = spawn(
      process.execPath,
      [
        `--max-old-space-size=${HEAP_MB}`,
        eslintBin,
        ...shardArgs,
        '--max-warnings=0',
        ...eslintExtraArgs,
      ],
      { cwd: ROOT, stdio: 'inherit' },
    );
    child.on('error', (error) => resolveRun({ error, status: 1, signal: null }));
    child.on('close', (status, signal) => resolveRun({ status, signal }));
  });
  const seconds = Math.round((Date.now() - started) / 1000);
  if (result.status === 0) {
    console.log(`✓ eslint ${label} (${seconds}s)`);
    return;
  }
  const why =
    result.error?.message ??
    (result.signal ? `killed by ${result.signal}` : `exit ${result.status}`);
  console.error(`✗ eslint ${label}: ${why} (${seconds}s)`);
  // ESLint exits 1 for lint problems; anything else is a crash, and a heap
  // exhaustion here means the shard outgrew HEAP_MB.
  if (result.status !== 1) {
    console.error(`  If that was a heap out-of-memory, split ${label} into smaller OWN_SHARDS.`);
  }
  failed.push(label);
}

let cursor = 0;
await Promise.all(
  Array.from({ length: Math.min(concurrency, selectedShards.length) }, async () => {
    while (cursor < selectedShards.length) {
      const idx = cursor;
      cursor += 1;
      await runShard(selectedShards[idx]);
    }
  }),
);

if (failed.length > 0) {
  console.error(
    `✗ check:lint failed in ${failed.length} of ${selectedShards.length} shards: ${failed.join(', ')}`,
  );
  process.exit(1);
}
console.log(`✓ check:lint: ${selectedShards.length} shards clean`);
