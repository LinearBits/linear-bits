#!/usr/bin/env node
/**
 * Generic shrink-only lint rule ratchet for oxlint JSON output.
 * Mirrors Supabase's `packages/oxlint-config-supabase/ratchet-oxlint-rules.ts`.
 *
 * Usage:
 *   node packages/arch-tools/src/gates/ratchet-rules.mjs \
 *     --metadata .github/oxlint-rule-baselines.json \
 *     --rules-file packages/oxlint-config/ratchet-rules.json \
 *     [--oxlint-cmd "npx oxlint"] [--oxlint-args "web/src"] \
 *     [--init | --decrease-baselines]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function countDiagnosticsByRule(diagnostics, trackedRules) {
  const allowed = new Set(trackedRules);
  const counts = Object.fromEntries(trackedRules.map((rule) => [rule, 0]));
  for (const diag of diagnostics) {
    const code = diag?.code;
    if (typeof code === 'string' && allowed.has(code)) {
      counts[code] = (counts[code] ?? 0) + 1;
    }
  }
  return counts;
}

export function compareBaselines(current, baseline) {
  const regressions = [];
  const improvements = [];
  for (const [rule, currentCount] of Object.entries(current)) {
    const baseCount = baseline[rule] ?? 0;
    if (currentCount > baseCount) {
      regressions.push({ rule, baseline: baseCount, current: currentCount });
    } else if (currentCount < baseCount) {
      improvements.push({ rule, baseline: baseCount, current: currentCount });
    }
  }
  return { regressions, improvements };
}

export function lowerBaselines(baseline, current) {
  const next = { ...baseline };
  for (const [rule, currentCount] of Object.entries(current)) {
    if (next[rule] === undefined || currentCount < next[rule]) {
      next[rule] = currentCount;
    }
  }
  return Object.fromEntries(Object.entries(next).sort(([a], [b]) => a.localeCompare(b)));
}

function parseArgs(argv) {
  const opts = {
    metadata: '.github/oxlint-rule-baselines.json',
    rules: [],
    rulesFile: null,
    init: false,
    decrease: false,
    oxlintBin: 'node_modules/.bin/oxlint',
    oxlintArgs: ['.'],
    cwd: process.cwd(),
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--metadata' && argv[i + 1]) opts.metadata = argv[++i];
    else if (arg === '--rules-file' && argv[i + 1]) opts.rulesFile = argv[++i];
    else if (arg === '--rule' && argv[i + 1]) opts.rules.push(...argv[++i].split(','));
    else if (arg === '--oxlint-bin' && argv[i + 1]) opts.oxlintBin = argv[++i];
    else if (arg === '--oxlint-args' && argv[i + 1]) opts.oxlintArgs = argv[++i].split(/\s+/);
    else if (arg === '--cwd' && argv[i + 1]) opts.cwd = path.resolve(argv[++i]);
    else if (arg === '--init') opts.init = true;
    else if (arg === '--decrease-baselines') opts.decrease = true;
  }
  return opts;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const opts = parseArgs(process.argv.slice(2));
  const trackedRules = [...opts.rules];
  if (opts.rulesFile) {
    const parsed = JSON.parse(fs.readFileSync(path.resolve(opts.rulesFile), 'utf8'));
    trackedRules.push(...parsed);
  }
  const uniqueRules = [...new Set(trackedRules.filter(Boolean))];
  if (uniqueRules.length === 0) {
    console.error('ratchet-rules: provide --rule or --rules-file');
    process.exit(2);
  }

  const bin = path.isAbsolute(opts.oxlintBin) ? opts.oxlintBin : path.resolve(opts.oxlintBin);
  const res = spawnSync(bin, ['--format', 'json', ...opts.oxlintArgs], {
    cwd: opts.cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });

  if (!res.stdout?.trim()) {
    console.error('ratchet-rules: oxlint produced no JSON output');
    if (res.stderr) console.error(res.stderr);
    process.exit(2);
  }

  let diagnostics;
  try {
    const parsed = JSON.parse(res.stdout);
    diagnostics = Array.isArray(parsed) ? parsed : (parsed.diagnostics ?? []);
  } catch (err) {
    console.error('ratchet-rules: failed to parse oxlint JSON output:', err.message);
    process.exit(2);
  }

  const current = countDiagnosticsByRule(diagnostics, uniqueRules);
  const metadataPath = path.resolve(opts.metadata);

  if (opts.init) {
    fs.mkdirSync(path.dirname(metadataPath), { recursive: true });
    const sorted = Object.fromEntries(
      Object.entries(current).sort(([a], [b]) => a.localeCompare(b)),
    );
    fs.writeFileSync(metadataPath, JSON.stringify({ rules: sorted }, null, 2) + '\n', 'utf8');
    console.log(`Initialized ${metadataPath}`);
    process.exit(0);
  }

  const baselineData = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
  const { regressions, improvements } = compareBaselines(current, baselineData.rules ?? {});

  if (opts.decrease && improvements.length > 0 && regressions.length === 0) {
    const nextRules = lowerBaselines(baselineData.rules ?? {}, current);
    fs.writeFileSync(metadataPath, JSON.stringify({ rules: nextRules }, null, 2) + '\n', 'utf8');
    console.log(`Decreased baselines in ${metadataPath}:`);
    for (const item of improvements) {
      console.log(`  ${item.rule}: ${item.baseline} -> ${item.current}`);
    }
    process.exit(0);
  }

  if (regressions.length > 0) {
    console.error('Lint ratchet regressions detected:');
    for (const item of regressions) {
      console.error(`  ${item.rule}: ${item.current} > baseline ${item.baseline}`);
    }
    process.exit(1);
  }

  if (improvements.length > 0) {
    console.log('Lint ratchet passed with improvements (run --decrease-baselines to lock in):');
    for (const item of improvements) {
      console.log(`  ${item.rule}: ${item.current} < baseline ${item.baseline}`);
    }
  } else {
    console.log(`Lint ratchet clean (${uniqueRules.length} rules at baseline).`);
  }
}
