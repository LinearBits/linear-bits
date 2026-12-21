#!/usr/bin/env node
/**
 * check-test-lanes — every script test file must be reachable from `make check`.
 *
 * WHY THIS GATE EXISTS
 *
 * A test nothing runs is not coverage, it is a comment that looks like coverage.
 * Before this gate, twelve test files under web/scripts and
 * linear-services sat outside every lane `make check` runs. Among them were all
 * four test files for the production Hocuspocus relay — the service that owns
 * every canvas document — and two of those had rotted into `cancelled` rather
 * than `pass` (an unref'd timeout let the event loop drain before the bound
 * fired). Nothing noticed, because nothing ran them.
 *
 * WHY IT MEASURES FROM `make check` AND NOT "IS NAMED SOMEWHERE"
 *
 * The obvious cheap check — "does any npm script or shell file mention this
 * test?" — is the wrong question, and asking it is exactly how the rot hid.
 * longSessionGate.test.mjs and lib/catalogNetworkPolicy.test.mjs are both named,
 * loudly, in scripts/qa/learn-functional-audit.sh; test:audit:vitest-parser names
 * vitestAuditResults.test.mjs; test:memory-language-inference-assets names
 * build-memory-language-inference-assets.test.mts. Every one of them would have
 * passed a "named somewhere" check while never executing in CI, because none of
 * those lanes is on the path `make check` walks. So this gate starts at the
 * `check:` recipe in the Makefile and expands outwards — make prerequisites,
 * `$(MAKE) <target>`, `npm run` across every workspace, `run-s` / `run-p` script
 * lists — and calls a file reachable only if that expansion actually names it.
 *
 * The `check:` recipe is one call to the gate runner (scripts/gates/run.mjs), so
 * the walk follows that call into scripts/gates/manifest.mjs: it parses the
 * recipe's arguments with the runner's own parser, selects gates with the
 * runner's own selection function, and walks each selected gate's command. A
 * gate in a tier `make check` does not ask for is therefore not reachable, and
 * neither is anything if the recipe stops calling the runner.
 *
 * WHY IT KNOWS TWO RUNNERS
 *
 * The scripts tree runs tests two ways. `.test.mjs` files are node:test files
 * run by `node --test`; `.test.mts` files are bare `node:assert` scripts run by
 * `vite-node`, because they import application TypeScript (`@/...`, generated
 * content, the animations package) that node cannot load. A gate that only
 * understood `node --test` would report the three vite-node tests as unreachable
 * forever, and the standing false positive would train everyone to ignore it.
 *
 * THE OPT-OUT LIST IS A RATCHET, NOT AN ESCAPE HATCH
 *
 * OPT_OUTS excuses a file from the reachability requirement and demands a
 * written reason. It is checked in both directions: an entry whose file has
 * since become reachable, and an entry whose file no longer exists, both fail.
 * So the list can only ever shrink — you can delete an entry, you cannot let a
 * stale one quietly accumulate, and adding one is a visible diff with a reason
 * attached.
 *
 * WORKSPACE PACKAGES ARE COUNTED BY LANE, NOT BY FILE
 *
 * packages/* and extensions/* run their suites through vitest, which names no
 * files. For those the gate asks the question it can answer: does `make check`
 * reach the package's own `test` script? Thirteen of them once ran nowhere, and
 * four study-journal tests had gone stale unseen.
 *
 * SCOPE, AND WHAT IS DELIBERATELY NOT IN IT YET
 *
 * INVENTORY_ROOTS is the tree this gate claims. It covers web/scripts
 * (the learn workspace's gate and contract tests) and linear-services (the
 * Hocuspocus relay and the Cloudflare workers). The repo-root scripts/ tree is
 * NOT yet claimed: its ~20 test files hang off `make test-release-contracts`,
 * `make test-assets-publish` and friends, lanes `make check` does not run, and
 * several of them want Docker, a disposable database, or network before they can
 * join. Wiring that lane is a separate change with real prerequisites, not an
 * opt-out entry. Naming the boundary here rather than silently excluding it is
 * the point: the next person widening this gate starts by editing this constant.
 */

import * as fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { globSync as globPkgSync } from 'glob';

import { GATES, TIERS } from '../../../scripts/gates/manifest.mjs';
import { discoverSecondaryWorkspaces } from '../../../scripts/run-workspaces.mjs';
import { parseArgs, selectGates } from '../../../scripts/gates/run.mjs';

const { existsSync, readFileSync, statSync } = fs;
const globSync = typeof fs.globSync === 'function' ? fs.globSync : globPkgSync;

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

/** Trees whose test files must be reachable from `make check`. See the header. */
const INVENTORY_ROOTS = ['web/scripts', 'linear-services'];

/** The make target the release gate actually runs; reachability is measured from here. */
const ENTRY_TARGET = 'check';

/** The runner `make check` calls; its invocation expands to the manifest's gates. */
const GATE_RUNNER = 'scripts/gates/run.mjs';

const TEST_FILE_PATTERN = /\.test\.(?:mjs|mts|cjs|js|ts|tsx)$/;

const SKIPPED_DIRECTORIES = new Set(['node_modules', 'dist', '.git', 'coverage', '.vite']);

/**
 * Files knowingly outside every `make check` lane, each with the reason it is
 * excused. Both directions are enforced below: a reachable entry and a
 * nonexistent entry are each a failure, so this list can only shrink.
 *
 * Empty is the correct state. It was seeded empty on purpose — after Phase 6
 * every test file in INVENTORY_ROOTS runs in a lane the release gate reaches, so
 * inventing entries to populate the list would only manufacture excuses. The
 * machinery stays because the first honest exception must arrive with a reason
 * written next to it rather than as a silently deleted line in test:server.
 *
 * Format: { file: '<repo-relative path>', reason: '<why make check cannot run it>' }
 */
const OPT_OUTS = [];

/* ------------------------------------------------------------------ Makefile */

/**
 * Read `VAR := value` / `VAR ?= value` / `VAR = value` assignments so `$(NPM)`,
 * `$(NPM_ROOT)` and `$(HOCUSPOCUS_SERVICE_DIR)` expand to the commands and paths
 * they actually stand for. Without this the walk stops at the first variable.
 */
function readMakeVariables(makefile) {
  const variables = new Map();
  for (const line of makefile.split('\n')) {
    const match = /^([A-Za-z_][A-Za-z0-9_]*)\s*[:?]?=\s*(.*)$/.exec(line);
    if (!match) continue;
    variables.set(match[1], match[2].trim());
  }
  return variables;
}

function expandMakeVariables(text, variables, depth = 0) {
  if (depth > 12) return text;
  const expanded = text.replace(/\$[({]([A-Za-z_][A-Za-z0-9_]*)[)}]/g, (whole, name) =>
    variables.has(name) ? variables.get(name) : whole,
  );
  return expanded === text ? text : expandMakeVariables(expanded, variables, depth + 1);
}

/** Parse the Makefile into target -> { prerequisites, recipe lines }. */
function readMakeTargets(makefile) {
  const targets = new Map();
  const lines = makefile.split('\n');
  let current = null;
  for (let index = 0; index < lines.length; index += 1) {
    let line = lines[index];
    if (line.startsWith('\t')) {
      if (!current) continue;
      let recipe = line.slice(1);
      // Fold `\` continuations so a multi-line recipe stays one command.
      while (recipe.endsWith('\\') && index + 1 < lines.length) {
        index += 1;
        recipe = `${recipe.slice(0, -1)} ${lines[index].replace(/^\t/, '').trim()}`;
      }
      current.recipes.push(recipe.replace(/^[@\-+]+/, '').trim());
      continue;
    }
    if (/^\s*(#|$)/.test(line)) continue;
    const match = /^([A-Za-z0-9_.\-/$() ]+?):(?!=)([^=]*)$/.exec(line);
    if (!match) {
      current = null;
      continue;
    }
    const names = match[1].trim().split(/\s+/);
    const prerequisites = match[2].replace(/#.*$/, '').trim().split(/\s+/).filter(Boolean);
    for (const name of names) {
      if (name.startsWith('.')) continue;
      const entry = targets.get(name) ?? { prerequisites: [], recipes: [] };
      entry.prerequisites.push(...prerequisites);
      targets.set(name, entry);
      current = entry;
    }
  }
  return targets;
}

/* ----------------------------------------------------------------- packages */

/** name -> directory for every npm package `npm run -w <name>` can address. */
function readPackages(root) {
  const packages = new Map();
  const add = (directory) => {
    const manifestPath = path.join(root, directory, 'package.json');
    if (!existsSync(manifestPath)) return;
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    packages.set(directory, { directory, scripts: manifest.scripts ?? {} });
    if (manifest.name) packages.set(manifest.name, packages.get(directory));
  };
  add('.');
  const rootManifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
  for (const pattern of rootManifest.workspaces ?? []) {
    for (const match of globSync(pattern, { cwd: root })) {
      if (statSync(path.join(root, match)).isDirectory()) add(match);
    }
  }
  // Services are not npm workspaces; they are addressed by --prefix only.
  add('linear-services/hocuspocus');
  return packages;
}

/* ------------------------------------------------------------------- shell */

const SEGMENT_SPLIT = /&&|\|\||;|\n/;

function tokenize(segment) {
  const tokens = segment.match(/"[^"]*"|'[^']*'|\S+/g) ?? [];
  return tokens.map((token) => token.replace(/^["']|["']$/g, ''));
}

/** Drop `VAR=value` prefixes so `VITEST=1 vite-node x.mts` reads as `vite-node x.mts`. */
function stripEnvironmentPrefix(tokens) {
  let index = 0;
  while (index < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[index])) index += 1;
  if (index < tokens.length && tokens[index] === 'env') index += 1;
  return tokens.slice(index);
}

/* -------------------------------------------------------------- reachability */

class LaneWalker {
  constructor({ root, packages, targets, variables, gates, tiers }) {
    this.root = root;
    this.packages = packages;
    this.targets = targets;
    this.variables = variables;
    this.gates = gates;
    this.tiers = tiers;
    this.reached = new Map();
    this.seenTargets = new Set();
    this.seenScripts = new Set();
  }

  /** Record a reached test file, remembering the lane that got us there. */
  record(absolutePath, lane) {
    const relative = path.relative(this.root, absolutePath);
    if (!TEST_FILE_PATTERN.test(relative)) return;
    if (!this.reached.has(relative)) this.reached.set(relative, lane);
  }

  /** Resolve a path token against `cwd`, expanding `*` / `**` against the tree. */
  resolvePathToken(token, cwd, lane) {
    if (!TEST_FILE_PATTERN.test(token)) return;
    const relative = path.relative(this.root, path.resolve(this.root, cwd, token));
    if (relative.startsWith('..')) return;
    if (/[*?[]/.test(relative)) {
      for (const match of globSync(relative, { cwd: this.root })) {
        this.record(path.resolve(this.root, match), lane);
      }
      return;
    }
    if (existsSync(path.join(this.root, relative)))
      this.record(path.join(this.root, relative), lane);
  }

  walkTarget(name, lane) {
    const key = `make:${name}`;
    if (this.seenTargets.has(key)) return;
    this.seenTargets.add(key);
    const target = this.targets.get(name);
    if (!target) return;
    for (const prerequisite of target.prerequisites) {
      this.walkTarget(expandMakeVariables(prerequisite, this.variables), `${lane} -> ${name}`);
    }
    for (const recipe of target.recipes) {
      this.walkCommand(expandMakeVariables(recipe, this.variables), '.', `${lane} -> ${name}`);
    }
  }

  walkScript(packageKey, scriptName, lane) {
    const pkg = this.packages.get(packageKey);
    if (!pkg) return;
    const key = `npm:${pkg.directory}:${scriptName}`;
    if (this.seenScripts.has(key)) return;
    this.seenScripts.add(key);
    const body = pkg.scripts[scriptName];
    if (!body) return;
    this.walkCommand(body, pkg.directory, `${lane} -> ${pkg.directory}#${scriptName}`);
  }

  walkCommand(command, cwd, lane) {
    for (const segment of command.split(SEGMENT_SPLIT)) {
      const tokens = stripEnvironmentPrefix(tokenize(segment.trim()));
      if (tokens.length === 0) continue;
      this.walkSegment(tokens, cwd, lane);
    }
  }

  walkSegment(tokens, cwd, lane) {
    const [head, ...rest] = tokens;

    if (head === 'make' || head === '$(MAKE)' || head === 'npm-run-all') {
      if (head === 'npm-run-all') return this.walkRunAll(rest, cwd, lane);
      let directory = this.root;
      const targetNames = [];
      for (let index = 0; index < rest.length; index += 1) {
        const token = rest[index];
        if (token === '-C') {
          directory = path.resolve(this.root, cwd, rest[(index += 1)] ?? '.');
          continue;
        }
        if (token.startsWith('-')) continue;
        if (token.includes('=')) continue;
        targetNames.push(token);
      }
      // Only this repo's Makefile is walkable; sibling repos are out of tree.
      if (path.resolve(directory) !== path.resolve(this.root)) return;
      for (const name of targetNames) this.walkTarget(name, lane);
      return;
    }

    if (head === 'run-s' || head === 'run-p') return this.walkRunAll(rest, cwd, lane);

    if (head === 'npm' || head === 'pnpm' || head === 'yarn') return this.walkNpm(rest, cwd, lane);

    if (head === 'node' && rest.length > 0 && this.isGateRunner(rest[0], cwd)) {
      return this.walkGateRunner(rest.slice(1), lane);
    }

    if (head === 'node' && rest.length > 1 && this.isWorkspaceRunner(rest[0], cwd)) {
      for (const name of discoverSecondaryWorkspaces(this.root, rest[1])) {
        this.walkScript(name, rest[1], `${lane} -> run-workspaces ${rest[1]}`);
      }
      return;
    }

    if (head === 'node' || head === 'npx' || head === 'vite-node' || head === 'vitest') {
      for (const token of rest) this.resolvePathToken(token, cwd, lane);
      return;
    }

    for (const token of rest) this.resolvePathToken(token, cwd, lane);
  }

  isGateRunner(token, cwd) {
    return path.relative(this.root, path.resolve(this.root, cwd, token)) === GATE_RUNNER;
  }

  isWorkspaceRunner(token, cwd) {
    return (
      path.relative(this.root, path.resolve(this.root, cwd, token)) === 'scripts/run-workspaces.mjs'
    );
  }

  /**
   * `node scripts/gates/run.mjs <args>` runs exactly the gates the runner would
   * select for those arguments. A malformed invocation throws: the release gate
   * would fail the same way, and a silent empty walk would hide it.
   */
  walkGateRunner(args, lane) {
    const options = parseArgs(args);
    if (options.list || options.help) return;
    for (const gate of selectGates(this.gates, options, this.tiers)) {
      this.walkCommand(gate.command, gate.cwd ?? '.', `${lane} -> gate ${gate.id}`);
    }
  }

  /** `run-s a b c` / `run-p --print-label a b` run sibling scripts of the same package. */
  walkRunAll(tokens, cwd, lane) {
    const pkg = this.packages.get(cwd === '.' ? '.' : cwd);
    if (!pkg) return;
    for (const token of tokens) {
      if (token.startsWith('-')) continue;
      this.walkScript(pkg.directory, token, lane);
    }
  }

  walkNpm(tokens, cwd, lane) {
    let directory = cwd;
    const positional = [];
    const workspaces = [];
    for (let index = 0; index < tokens.length; index += 1) {
      const token = tokens[index];
      if (token === '--prefix') {
        directory = path.relative(
          this.root,
          path.resolve(this.root, cwd, tokens[(index += 1)] ?? '.'),
        );
        continue;
      }
      if (token === '-w' || token === '--workspace') {
        workspaces.push(tokens[(index += 1)]);
        continue;
      }
      if (token === '--') break;
      if (token.startsWith('-')) continue;
      positional.push(token);
    }
    const [verb, scriptName] = positional;
    const script = verb === 'test' ? 'test' : verb === 'run' ? scriptName : null;
    if (!script) return;
    const keys = workspaces.length > 0 ? workspaces : [directory || '.'];
    for (const key of keys) this.walkScript(key, script, lane);
  }
}

/* ------------------------------------------------------------------ inventory */

function collectTestFiles(root, relativeRoot, found = []) {
  const absolute = path.join(root, relativeRoot);
  if (!existsSync(absolute)) return found;
  for (const entry of globSync('**/*', { cwd: absolute, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const relative = path
      .relative(root, path.join(entry.parentPath ?? entry.path, entry.name))
      .split(path.sep)
      .join('/');
    if (relative.split('/').some((part) => SKIPPED_DIRECTORIES.has(part))) continue;
    if (TEST_FILE_PATTERN.test(relative)) found.push(relative);
  }
  return found;
}

/* ----------------------------------------------------------------------- run */

export function auditTestLaneReachability({
  root = REPO_ROOT,
  optOuts = OPT_OUTS,
  gates = GATES,
  tiers = TIERS,
} = {}) {
  const makefile = readFileSync(path.join(root, 'Makefile'), 'utf8');
  const walker = new LaneWalker({
    root,
    packages: readPackages(root),
    targets: readMakeTargets(makefile),
    variables: readMakeVariables(makefile),
    gates,
    tiers,
  });
  walker.walkTarget(ENTRY_TARGET, `make ${ENTRY_TARGET}`);

  const inventory = INVENTORY_ROOTS.flatMap((relativeRoot) =>
    collectTestFiles(root, relativeRoot),
  ).sort();
  const excused = new Map(optOuts.map((entry) => [entry.file, entry]));

  const unreachable = inventory.filter((file) => !walker.reached.has(file) && !excused.has(file));
  const unreachedPackages = [...new Set(walker.packages.values())]
    .filter(
      ({ directory, scripts }) => /^(?:packages|extensions)\//.test(directory) && scripts.test,
    )
    .map(({ directory }) => directory)
    .filter((directory) => !walker.seenScripts.has(`npm:${directory}:test`))
    .sort();
  const staleReachable = [...excused.keys()].filter((file) => walker.reached.has(file));
  const staleMissing = [...excused.keys()].filter((file) => !existsSync(path.join(root, file)));
  const unreasoned = optOuts.filter((entry) => !entry.reason || entry.reason.trim().length < 20);

  return {
    inventory,
    reached: walker.reached,
    unreachable,
    unreachedPackages,
    staleReachable,
    staleMissing,
    unreasoned,
    ok:
      unreachable.length === 0 &&
      unreachedPackages.length === 0 &&
      staleReachable.length === 0 &&
      staleMissing.length === 0 &&
      unreasoned.length === 0,
  };
}

function main() {
  const verbose = process.argv.includes('--explain');
  const result = auditTestLaneReachability();

  if (verbose) {
    for (const file of result.inventory) {
      const lane = result.reached.get(file);
      console.log(`${lane ? '✓' : '✗'} ${file}${lane ? `  ${lane}` : ''}`);
    }
    console.log('');
  }

  for (const file of result.unreachable) {
    console.error(`✗ ${file}: no lane reachable from \`make ${ENTRY_TARGET}\` runs this test file`);
  }
  for (const directory of result.unreachedPackages) {
    console.error(
      `✗ ${directory}: no lane reachable from \`make ${ENTRY_TARGET}\` runs its test script`,
    );
  }
  for (const file of result.staleReachable) {
    console.error(
      `✗ ${file}: stale opt-out — \`make ${ENTRY_TARGET}\` now runs it; delete the entry`,
    );
  }
  for (const file of result.staleMissing) {
    console.error(`✗ ${file}: stale opt-out — the file no longer exists; delete the entry`);
  }
  for (const entry of result.unreasoned) {
    console.error(`✗ ${entry.file}: opt-out needs a written reason, not a bare path`);
  }

  if (!result.ok) {
    console.error(
      `\ncheck-test-lanes: ${result.unreachable.length} unreachable test file(s) in ${INVENTORY_ROOTS.join(', ')}, ${result.unreachedPackages.length} unreached package suite(s).`,
    );
    console.error(
      'Wire it into a lane `make check` walks (root `test:packages` for a package), or add an OPT_OUTS entry with the reason it cannot be.',
    );
    process.exit(1);
  }

  console.log(
    `✓ check-test-lanes: ${result.inventory.length} test file(s) in ${INVENTORY_ROOTS.join(', ')} run in a lane \`make ${ENTRY_TARGET}\` reaches` +
      (OPT_OUTS.length > 0 ? ` (${OPT_OUTS.length} opted out)` : ''),
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) main();
