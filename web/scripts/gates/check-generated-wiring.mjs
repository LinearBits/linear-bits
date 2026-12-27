#!/usr/bin/env node
/**
 * Generated-artifact wiring gate — proves every generator in this package is
 * registered in scripts/gates/generated.manifest.mjs, and that the registry and the
 * hand-typed `check:generated` sequence in package.json say the same thing.
 *
 * THE FAILURE THIS PREVENTS
 *
 * `check:generated` is a string of 31 script names maintained by hand. Writing
 * a new `build-*.mts` with a `--check` mode and forgetting to append its check
 * script to that string produced NO error anywhere: the generator worked, the
 * artifact was committed once, and from then on it drifted from its source with
 * nothing comparing the two. The drift surfaced much later as a runtime bug in
 * an artifact everybody assumed a gate was watching.
 *
 * So this gate asserts, in both directions:
 *
 *   1. Every module under scripts/ and server/ that handles a `--check` flag is
 *      registered in the manifest — the check a missing name would have failed.
 *   2. The manifest's gated entries and the `check:generated` sequence are the
 *      same set: a name dropped from either side fails.
 *   3. Each registered check script's command matches the one DERIVED from the
 *      manifest entry (runner, env, flags), so the registry describes what
 *      package.json actually runs rather than what it once ran.
 *   4. Every artifact an entry declares is committed. An uncommitted generated
 *      file means a fresh checkout builds something different from what ships,
 *      and `--check` compares against a file that is not there.
 *
 * A generator that genuinely must stay outside `check:generated` is registered
 * with `gated: false` and a written reason in GENERATED_WIRING_EXCEPTIONS; a
 * reason whose artifact is gone also fails, so that list can only shrink.
 *
 * Checks tracked outputs in a checkout and file presence in a source export.
 * Zero dependencies; intended for `npm run check:all`.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkFiles } from '@linearbits/arch-tools/walkFiles';
import {
  FOREIGN_OUTPUT_ROOTS,
  GENERATED_ARTIFACTS,
  GENERATED_WIRING_EXCEPTIONS,
} from './generated.manifest.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const LEARN_ROOT = resolve(HERE, '../..');
const REPOSITORY_ROOT = resolve(LEARN_ROOT, '..');
const MANIFEST_FILE = 'scripts/gates/generated.manifest.mjs';
const PACKAGE_FILE = 'web/package.json';

/** Directories scanned for generators, relative to web/. */
const SCAN_ROOTS = ['scripts', 'server'];
const SCAN_EXTENSIONS = /\.(?:mts|mjs|cjs|ts|js)$/;
const IS_TEST = /(?:\.test\.|\.spec\.|(?:^|\/)__tests__\/)/;

/**
 * The two modules of this gate itself. Both necessarily contain the flag
 * literal — one to search for it, one to document it — and neither generates
 * anything, so scanning them would demand registering the scanner in its own
 * registry.
 */
const SCANNER_SELF_EXCLUSIONS = new Set([
  MANIFEST_FILE,
  'scripts/gates/check-generated-wiring.mjs',
  'scripts/gates/check-generated-batch.mjs',
]);

const FLAG = '--check';

/**
 * Whether a module handles the check flag in CODE rather than merely mentioning
 * it in prose. Block comments and whole-line `//` comments are removed first —
 * most generators describe `--check` in their header doc, and counting that as
 * handling it would force every gate script that documents the convention into
 * the registry. Trailing `//` comments are left alone on purpose: cutting at the
 * first `//` would also cut URLs out of string literals.
 */
export function handlesCheckFlag(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^[ \t]*\/\/.*$/gm, '');
  return code.includes(`'${FLAG}'`) || code.includes(`"${FLAG}"`);
}

/**
 * The check command an entry implies. Derived, never copied: package.json is
 * compared against this, so a hand-edit that changes how a generator is invoked
 * has to be reflected in the manifest.
 */
export function checkCommandFor(artifact) {
  const runner = artifact.runner ?? (artifact.entry.endsWith('.mts') ? 'vite-node' : 'node');
  const separator = artifact.argSeparator ?? (runner === 'vite-node' ? '--' : '');
  const env = Object.entries(artifact.env ?? {}).map(([key, value]) => `${key}=${value}`);
  const command = [
    ...env,
    runner,
    ...(artifact.runnerArgs ?? []),
    artifact.entry,
    ...(separator ? [separator] : []),
    ...(artifact.extraArgs ?? []),
    FLAG,
  ].join(' ');
  return artifact.prelude ? `${artifact.prelude} && ${command}` : command;
}

const FLAGS_WITH_VALUE = new Set(['--max-parallel', '-p', '--npm-path']);

/** Script names a `run-s`/`run-p` aggregate runs, ignoring its own flags. */
export function runSequenceNames(command) {
  const tokens = command.split(/\s+/).filter(Boolean);
  const names = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (token === 'run-s' || token === 'run-p') continue;
    if (FLAGS_WITH_VALUE.has(token)) {
      index += 1;
      continue;
    }
    if (token.startsWith('-')) continue;
    names.push(token);
  }
  return names;
}

/** Sorted names present in `left` but not in `right`. */
function missingFrom(left, right) {
  const known = new Set(right);
  return [...new Set(left)].filter((name) => !known.has(name)).sort();
}

/**
 * The whole audit as one pure function over injected facts, so the tests can
 * drive it with a manifest that is deliberately wrong — a gate nobody has seen
 * fail is a gate nobody knows works.
 *
 * @returns {{ problems: { headline: string, items: string[] }[], gated: number, exempt: number }}
 */
export function auditGeneratedWiring({
  artifacts,
  exceptions,
  foreignRoots,
  scripts,
  checkCapableEntries,
  entryExists,
  isTracked,
  hasTrackedUnder,
  isPresent = isTracked,
  hasPresentUnder = hasTrackedUnder,
}) {
  const problems = [];
  const add = (headline, items) => {
    if (items.length) problems.push({ headline, items });
  };

  const duplicates = [];
  const seenIds = new Set();
  for (const { id } of artifacts) {
    if (seenIds.has(id)) duplicates.push(id);
    seenIds.add(id);
  }
  add(
    `${duplicates.length} duplicate artifact id(s) — ids key the exception map, so they must be unique. Fix in ${MANIFEST_FILE}:`,
    duplicates.sort(),
  );

  add(
    `${artifacts.filter((artifact) => !entryExists(artifact.entry)).length} registered entry module(s) missing from disk — delete the entry from ${MANIFEST_FILE}, or restore the module:`,
    artifacts.filter((artifact) => !entryExists(artifact.entry)).map((a) => `${a.id}  ${a.entry}`),
  );

  const unregistered = checkCapableEntries.filter(
    (entry) => !artifacts.some((artifact) => artifact.entry === entry),
  );
  add(
    `${unregistered.length} generator(s) handle \`--check\` but are not registered — add an entry to ${MANIFEST_FILE} (and its check script to check:generated), or the artifact drifts from its source with nothing comparing them:`,
    unregistered.sort(),
  );

  const gatedArtifacts = artifacts.filter((artifact) => artifact.gated);
  const sequence = scripts['check:generated'];
  if (!sequence) {
    problems.push({
      headline: `check:generated is missing from ${PACKAGE_FILE} — this gate has nothing to compare the registry against:`,
      items: ['add the script back, or delete this gate'],
    });
  } else {
    const sequenced = runSequenceNames(sequence);
    add(
      `${
        missingFrom(
          gatedArtifacts.map((a) => a.checkScript),
          sequenced,
        ).length
      } registered check script(s) absent from check:generated — add them to the check:generated sequence in ${PACKAGE_FILE}, or mark the artifact \`gated: false\` with a reason:`,
      missingFrom(
        gatedArtifacts.map((artifact) => artifact.checkScript),
        sequenced,
      ),
    );
    add(
      `${
        missingFrom(
          sequenced,
          gatedArtifacts.map((a) => a.checkScript),
        ).length
      } check:generated entry(ies) with no registered artifact — register the generator in ${MANIFEST_FILE}, or remove the name from check:generated in ${PACKAGE_FILE}:`,
      missingFrom(
        sequenced,
        gatedArtifacts.map((artifact) => artifact.checkScript),
      ),
    );
  }

  const commandProblems = [];
  const scriptProblems = [];
  for (const artifact of artifacts) {
    if (artifact.checkScript) {
      const actual = scripts[artifact.checkScript];
      const expected = checkCommandFor(artifact);
      if (actual === undefined) {
        scriptProblems.push(
          `${artifact.id}  check script "${artifact.checkScript}" does not exist`,
        );
      } else if (actual !== expected) {
        commandProblems.push(
          `${artifact.id}  ${artifact.checkScript}\n      package.json: ${actual}\n      manifest:     ${expected}`,
        );
      }
    } else if (artifact.gated) {
      scriptProblems.push(`${artifact.id}  is gated but declares no check script`);
    }

    if (artifact.npmScript === null) {
      if (artifact.gated) {
        scriptProblems.push(`${artifact.id}  is gated but declares no build script`);
      }
    } else {
      const build = scripts[artifact.npmScript];
      if (build === undefined) {
        scriptProblems.push(`${artifact.id}  build script "${artifact.npmScript}" does not exist`);
      } else if (!build.includes(artifact.entry)) {
        scriptProblems.push(
          `${artifact.id}  build script "${artifact.npmScript}" does not run ${artifact.entry}`,
        );
      }
    }
  }
  add(
    `${scriptProblems.length} artifact(s) naming a script that does not exist or does not run their entry — fix the names in ${MANIFEST_FILE}, or restore the script in ${PACKAGE_FILE}:`,
    scriptProblems.sort(),
  );
  add(
    `${commandProblems.length} check command(s) disagreeing with the manifest — package.json changed how the generator runs; mirror it in ${MANIFEST_FILE} (env, extraArgs, argSeparator) or revert the script:`,
    commandProblems.sort(),
  );

  const exemptWithoutReason = artifacts
    .filter((artifact) => !artifact.gated && !exceptions.has(artifact.id))
    .map((artifact) => artifact.id);
  add(
    `${exemptWithoutReason.length} artifact(s) outside check:generated with no written reason — gate them, or add a GENERATED_WIRING_EXCEPTIONS reason in ${MANIFEST_FILE}:`,
    exemptWithoutReason.sort(),
  );

  const gatedWithReason = artifacts
    .filter((artifact) => artifact.gated && exceptions.has(artifact.id))
    .map((artifact) => artifact.id);
  add(
    `${gatedWithReason.length} gated artifact(s) still carrying an exemption reason — delete the GENERATED_WIRING_EXCEPTIONS entry in ${MANIFEST_FILE}:`,
    gatedWithReason.sort(),
  );

  const staleReasons = [...exceptions.keys()].filter(
    (id) => !artifacts.some((artifact) => artifact.id === id),
  );
  add(
    `${staleReasons.length} GENERATED_WIRING_EXCEPTIONS entry(ies) with no artifact — delete them from ${MANIFEST_FILE} so the list can only shrink:`,
    staleReasons.sort(),
  );

  const isForeign = (path) => foreignRoots.some((root) => path.startsWith(root));
  const hasOutput = (path) => (path.endsWith('/') ? hasTrackedUnder(path) : isTracked(path));
  const hasDiskOutput = (path) => (path.endsWith('/') ? hasPresentUnder(path) : isPresent(path));
  const undeclaredOutputs = artifacts
    .filter((artifact) => !artifact.outputs.length && !artifact.optionalOutputs?.length)
    .map((artifact) => artifact.id);
  add(
    `${undeclaredOutputs.length} artifact(s) declaring no output — name what the generator writes in ${MANIFEST_FILE}, or it is not an artifact:`,
    undeclaredOutputs.sort(),
  );

  const uncommitted = [];
  const wronglyForeign = [];
  for (const artifact of artifacts) {
    const optionalOutputs = artifact.optionalOutputs ?? [];
    const checkPresence = artifact.buildGenerated ? hasDiskOutput : hasOutput;
    const expectedOutputs = optionalOutputs.some(checkPresence)
      ? [...artifact.outputs, ...optionalOutputs]
      : artifact.outputs;
    for (const output of expectedOutputs) {
      const present = checkPresence(output);
      if (isForeign(output)) {
        if (present) wronglyForeign.push(`${artifact.id}  ${output}`);
      } else if (!present) {
        uncommitted.push(`${artifact.id}  ${output}`);
      }
    }
  }
  add(
    `${uncommitted.length} declared output(s) not committed — commit the generated file, or correct the path in ${MANIFEST_FILE}. An uncommitted artifact means a fresh checkout builds something else:`,
    uncommitted.sort(),
  );
  add(
    `${wronglyForeign.length} output(s) declared as another repository's but tracked here — remove the prefix from FOREIGN_OUTPUT_ROOTS in ${MANIFEST_FILE} so the commit assertion applies:`,
    wronglyForeign.sort(),
  );

  return {
    problems,
    gated: gatedArtifacts.length,
    exempt: artifacts.length - gatedArtifacts.length,
  };
}

/** Modules under SCAN_ROOTS that handle the check flag, as linear-learn paths. */
function findCheckCapableEntries() {
  const found = [];
  for (const root of SCAN_ROOTS) {
    const dir = join(LEARN_ROOT, root);
    if (!existsSync(dir)) continue;
    for (const file of walkFiles(dir, (_path, name) => SCAN_EXTENSIONS.test(name), {
      skipDirs: ['node_modules', '_generated', 'dist', 'generated'],
    })) {
      const rel = relative(LEARN_ROOT, file).replace(/\\/g, '/');
      if (IS_TEST.test(rel) || SCANNER_SELF_EXCLUSIONS.has(rel)) continue;
      if (handlesCheckFlag(readFileSync(file, 'utf8'))) found.push(rel);
    }
  }
  return found.sort();
}

/** Every path this repository tracks, as repo-relative POSIX strings. */
function trackedPaths() {
  const options = { cwd: REPOSITORY_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 };
  const gitRoot = spawnSync('git', ['rev-parse', '--show-toplevel'], options);
  if (gitRoot.status !== 0 || gitRoot.stdout.trim() !== realpathSync(REPOSITORY_ROOT)) {
    return null;
  }
  const out = execFileSync('git', ['ls-files', '-z'], options);
  return out.split('\0').filter(Boolean);
}

/**
 * Whether a source tree holds a path. One that leaves the repository belongs to
 * a sibling checkout: finding it on disk says nothing about this repository.
 */
export function sourceHolds(root, path) {
  return !path.startsWith('../') && existsSync(join(root, path));
}

/** The audit against the real tree. */
export function checkGeneratedWiring() {
  const scripts = JSON.parse(readFileSync(join(LEARN_ROOT, 'package.json'), 'utf8')).scripts ?? {};
  const tracked = trackedPaths();
  const trackedSet = new Set(tracked);
  const existsInSource = (path) => sourceHolds(REPOSITORY_ROOT, path);
  return auditGeneratedWiring({
    artifacts: GENERATED_ARTIFACTS,
    exceptions: GENERATED_WIRING_EXCEPTIONS,
    foreignRoots: FOREIGN_OUTPUT_ROOTS,
    scripts,
    checkCapableEntries: findCheckCapableEntries(),
    entryExists: (entry) => existsSync(join(LEARN_ROOT, entry)),
    isTracked: tracked ? (path) => trackedSet.has(path) : existsInSource,
    hasTrackedUnder: tracked
      ? (prefix) => tracked.some((path) => path.startsWith(prefix))
      : existsInSource,
    isPresent: existsInSource,
    hasPresentUnder: (prefix) => existsInSource(prefix.replace(/\/+$/, '')),
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { problems, gated, exempt } = checkGeneratedWiring();
  for (const { headline, items } of problems) {
    console.error(`\n✗ ${headline}\n`);
    for (const item of items) console.error(`  ${item}`);
    console.error('');
  }
  if (problems.length) process.exit(1);
  console.log(`✓ generated artifacts wired (${gated} gated by check:generated, ${exempt} exempt)`);
}
