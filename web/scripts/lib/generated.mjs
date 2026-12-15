import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';

/**
 * The emit-or-check epilogue every content generator in this package ends with.
 *
 * WHY THIS FILE EXISTS
 *
 * A generator is a pure function from sources in the tree to a committed
 * artifact, plus eight lines that decide what to do with the result: parse the
 * flags, compare or write, print what happened, exit non-zero on drift. Those
 * eight lines were copied into 26 scripts, and the copies had quietly diverged
 * in ways that matter:
 *
 *   - Some wrote unconditionally, so a no-op regeneration still rewrote a
 *     multi-hundred-KB artifact and churned its mtime.
 *   - Some forgot `mkdirSync` on the parent, so the generator worked only in a
 *     checkout where the output directory already existed.
 *   - Multi-target generators reported the FIRST stale file and exited, so an
 *     operator fixing a two-file artifact saw half the problem per run.
 *
 * Multi-target is the normal case here, not an afterthought: an SQL exporter
 * writes the seed and the backend's embedded copy, `build-plugin-meta` writes
 * three modules, `build-seo-assets` writes five public files. So `emit` takes an
 * array of targets and always reports every stale one before exiting.
 *
 * WHAT THIS FILE DELIBERATELY DOES NOT OWN
 *
 * 1. THE FLAG SPELLINGS. `parseArgs` is told which flags a generator accepts;
 *    it hardcodes none of them. That is not stylistic. `check-generated-
 *    wiring.mjs` finds the generators to audit by scanning `scripts/` and
 *    `server/` for modules that mention the check flag as a string literal in
 *    code, and fails when one of them is not registered in
 *    `generated.manifest.mjs`. If this helper swallowed the flag name, a new
 *    generator could handle the flag without ever spelling it — invisible to
 *    that scan, unregistered, and therefore drifting from its source with
 *    nothing comparing the two. Keeping the spelling at the call site keeps the
 *    wiring gate's detection working.
 *
 * 2. THE PROSE. Every message is supplied by the caller. A generator's check
 *    output is operator-facing and some of it is quoted in product copy and
 *    docs, so this helper carries the SHAPE of the epilogue and none of the
 *    wording. Where two generators word the same thing differently, both
 *    wordings survive; `staleMessage` exists for the handful whose drift line
 *    predates the `✗ … is out of date` convention.
 *
 * 3. THE SKIP. `build-feature-flags.mts` and `check-memory-room-book.mts` exit 0
 *    when the Pad API tree is not present — there is nothing to drift
 *    against in a learner-only clone. That decision needs the generator's own
 *    knowledge of which path proves the checkout exists, and it happens before
 *    any target is built, so it stays an early return at the call site rather
 *    than a flag on this helper.
 */

/** `--from-static` -> `fromStatic`. */
function optionName(flag) {
  return flag.replace(/^--/, '').replace(/-([a-z])/g, (_match, letter) => letter.toUpperCase());
}

/**
 * Parse a generator's flags into `{ camelCasedFlag: boolean }`, rejecting
 * anything not declared in `known`.
 *
 * `known` holds the flags as written on the command line (`'--check'`), because
 * that literal is what the wiring gate scans a generator's source for — see the
 * header. Every declared flag is present in the result as `false` when absent,
 * so a caller can destructure without a default.
 *
 * A bare `--` is ignored: npm passes one through to forward the rest to
 * vite-node (`vite-node script.mts -- --check`), and while vite-node consumes
 * it today, two of these generators already tolerated it defensively and an
 * argv separator is never a user error worth exiting over.
 *
 * @param {string[]} argv - usually `process.argv.slice(2)`
 * @param {readonly string[]} known - accepted flags, e.g. `['--check']`
 * @returns {Record<string, boolean>}
 */
export function parseArgs(argv, known) {
  const accepted = new Set(known);
  /** @type {Record<string, boolean>} */
  const options = {};
  for (const flag of known) options[optionName(flag)] = false;
  for (const arg of argv) {
    if (arg === '--') continue;
    if (accepted.has(arg)) options[optionName(arg)] = true;
    else {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

/**
 * Write the targets, or in check mode compare them and exit 1 on any drift.
 *
 * A target is `[path, body]`, or `[path, body, label]` where the label that
 * appears in messages is not the file's basename — the backend's embedded copy
 * of a seed lives under a different path but is named for what it is. Two
 * targets MAY share a label (a file and its embedded twin); an identical
 * message is then printed once, because "the seed is stale" is one fact about
 * two files, not two facts.
 *
 * Only differing files are written, so regenerating one sidecar does not touch
 * the artifacts that did not change.
 *
 * @param {ReadonlyArray<readonly [string, string] | readonly [string, string, string]>} targets
 * @param {{
 *   check: boolean,
 *   runCommand?: string,
 *   summary?: string | ((written: number) => string | null) | null,
 *   logWrites?: boolean,
 *   staleMessage?: (label: string) => string,
 * }} options - `runCommand` is the npm script that regenerates the artifact; it
 *   is required unless `staleMessage` supplies the whole drift line. `summary`
 *   prints after a successful run — pass a function when the wording depends on
 *   whether anything was actually written, which is how the single-artifact
 *   generators stay silent on a no-op rebuild instead of claiming a write they
 *   did not make. `logWrites` additionally reports each written file, for
 *   generators whose individual artifacts are interesting on their own.
 * @returns {{ written: number, stale: string[] }}
 */
export function emit(
  targets,
  { check, runCommand, summary = null, logWrites = false, staleMessage },
) {
  const drifted = staleMessage ?? renderStale(runCommand);
  /** @type {string[]} */
  const stale = [];
  const reported = new Set();
  let written = 0;

  for (const [path, body, explicitLabel] of targets) {
    const label = explicitLabel ?? basename(path);
    const current = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (current === body) continue;
    if (check) {
      stale.push(label);
      const message = drifted(label);
      if (reported.has(message)) continue;
      reported.add(message);
      console.error(message);
      continue;
    }
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
    written += 1;
    if (logWrites) console.log(`✓ wrote ${label}`);
  }

  if (check && stale.length) process.exit(1);

  const line = typeof summary === 'function' ? summary(written) : summary;
  if (line) console.log(line);
  return { written, stale };
}

/** The drift line every generator written since the `✓`/`✗` convention uses. */
function renderStale(runCommand) {
  if (!runCommand) {
    throw new Error('emit() needs either runCommand or staleMessage to report drift.');
  }
  return (label) => `✗ ${label} is out of date — run \`npm run ${runCommand}\`.`;
}
