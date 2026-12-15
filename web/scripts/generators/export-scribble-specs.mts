/**
 * Doodle explainer specs (TS authoring files) → backend embedded JSON + id list.
 *
 *   Run:   `npm run export-scribble-specs`   -> writes internal/content/scribble_specs.json
 *                                               and src/content/_generated/scribbleSpecIds.ts
 *   Check: `npm run check-scribble-specs`    -> fails (exit 1) if either is stale
 *
 * Every spec ends on the problem's verbatim reference solution, so specs never
 * ship in a JS chunk: `GET /api/content/problems/{id}/doodles` serves one spec
 * to viewers the problem's own access check already lets see its solution.
 * The browser only gets the id list, which decides where the Doodles button
 * shows. The TS files under scribble/specs stay the authoring source, imported
 * by tests and THIS script only.
 *
 * Alternate methods (`specs/<course>/<itemId>/<approachId>.ts`) go under
 * `methodSpecs`, keyed `<itemId>/<approachId>`, served by `?method=<approachId>`
 * to viewers the problem page shows that alternate to. Their reference spec
 * gets a `methods` list (reference first, labelled with the catalog pattern)
 * so the dialog can offer them.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { emit, parseArgs } from '../lib/generated.mjs';
import { memoryLanguagePath, skipWithoutMemoryLanguage } from '../lib/memoryLanguage.mjs';
import type {
  ScribbleSpec,
  SpecMethod,
} from '@/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpec';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const backendRoot = process.env.LINEAR_PAD_BACKEND_ROOT?.trim() || join(root, '..', 'backend');
const jsonPath = join(backendRoot, 'internal/domains/learning/content/scribble_specs.json');
const idsPath = join(root, 'src/content/_generated/scribbleSpecIds.ts');
const catalogPath = memoryLanguagePath('catalog/designed/problems/problems.json');
const SCHEMA_VERSION = 2;

const modules = import.meta.glob<{ default: ScribbleSpec }>(
  [
    '../../src/surfaces/learning/learn/studio/notebook/scribble/specs/*/*.ts',
    '../../src/surfaces/learning/learn/studio/notebook/scribble/specs/*/*/*.ts',
    '!**/*.test.ts',
  ],
  { eager: true },
);

interface Loaded {
  references: ScribbleSpec[];
  /** Alternate methods, keyed `<itemId>/<approachId>`. */
  methods: Map<string, ScribbleSpec>;
}

function load(): Loaded {
  const references: ScribbleSpec[] = [];
  const methods = new Map<string, ScribbleSpec>();
  for (const [path, module] of Object.entries(modules)) {
    const spec = module.default;
    // <course>/<itemId> or <course>/<itemId>/<approachId>
    const [, itemId, approachId] = path
      .replace(/^.*\/specs\//, '')
      .replace(/\.ts$/, '')
      .split('/');
    if (!spec?.itemId) throw new Error(`${path} has no default-exported spec`);
    if (spec.itemId !== itemId) throw new Error(`${path} exports itemId "${spec.itemId}"`);
    if (spec.methods) throw new Error(`${path} authors methods; the exporter writes them`);
    if (approachId === undefined) {
      if (spec.solution) throw new Error(`${path} is a reference spec with a solution block`);
      references.push(spec);
      continue;
    }
    if (spec.solution?.approachId !== approachId) {
      throw new Error(`${path} needs solution.approachId "${approachId}"`);
    }
    methods.set(`${itemId}/${approachId}`, spec);
  }
  if (references.length === 0) throw new Error('no scribble specs found');
  const ids = new Set(references.map((spec) => spec.itemId));
  for (const key of methods.keys()) {
    if (!ids.has(key.split('/')[0]!)) throw new Error(`${key} has no reference explainer`);
  }
  references.sort((a, b) => a.itemId.localeCompare(b.itemId));
  return {
    references,
    methods: new Map([...methods].sort(([a], [b]) => a.localeCompare(b))),
  };
}

/** The reference spec plus the method picker its dialog shows (reference first). */
function withMethods(
  spec: ScribbleSpec,
  methods: Map<string, ScribbleSpec>,
  patterns: Map<string, string>,
): ScribbleSpec {
  const alternates: SpecMethod[] = [];
  for (const [key, method] of methods) {
    if (key.startsWith(`${spec.itemId}/`) && method.solution) {
      alternates.push({ approachId: method.solution.approachId, label: method.solution.label });
    }
  }
  if (alternates.length === 0) return spec;
  const label = patterns.get(spec.itemId)?.trim() || 'Main method';
  return { ...spec, methods: [{ label }, ...alternates] };
}

function catalogPatterns(): Map<string, string> {
  const problems = JSON.parse(readFileSync(catalogPath, 'utf8')) as {
    id: string;
    pattern?: string;
  }[];
  return new Map(problems.map((problem) => [problem.id, problem.pattern ?? '']));
}

/** One spec per line: a changed explainer is a one-line diff in review. */
function buildJson({ references, methods }: Loaded): string {
  const patterns = catalogPatterns();
  const lines = references.map(
    (spec) =>
      `${JSON.stringify(spec.itemId)}:${JSON.stringify(withMethods(spec, methods, patterns))}`,
  );
  const methodLines = [...methods].map(
    ([key, spec]) => `${JSON.stringify(key)}:${JSON.stringify(spec)}`,
  );
  const sourceDigest = createHash('sha256')
    .update([...lines, ...methodLines].join('\n'))
    .digest('hex');
  return (
    `{"schemaVersion":${SCHEMA_VERSION},"sourceDigest":${JSON.stringify(sourceDigest)},` +
    `"count":${references.length},"methodCount":${methods.size},` +
    `"specs":{\n${lines.join(',\n')}\n},` +
    `"methodSpecs":{\n${methodLines.join(',\n')}\n}}\n`
  );
}

function buildIds(all: ScribbleSpec[]): string {
  return [
    '// AUTO-GENERATED by scripts/generators/export-scribble-specs.mts — do not edit by hand.',
    '// Run `npm run export-scribble-specs` after adding or removing a doodle spec.',
    '',
    '/** Catalog item ids with a doodle explainer (served by /api/content/problems/{id}/doodles). */',
    'export const SCRIBBLE_SPEC_IDS: readonly string[] = [',
    ...all.map((spec) => `  ${JSON.stringify(spec.itemId)},`),
    '];',
    '',
  ].join('\n');
}

function main(): void {
  const { check } = parseArgs(process.argv.slice(2), ['--check']);
  if (check && skipWithoutMemoryLanguage('check-scribble-specs')) return;
  const loaded = load();
  emit(
    [
      [jsonPath, buildJson(loaded)],
      [idsPath, buildIds(loaded.references)],
    ],
    {
      check,
      staleMessage: (label: string) =>
        `${label} is stale. Run \`npm run export-scribble-specs\` and commit it.`,
      summary: check
        ? 'scribble specs are up to date.'
        : `Wrote ${jsonPath} and ${idsPath} (${loaded.references.length} specs, ` +
          `${loaded.methods.size} alternate methods)`,
    },
  );
}

main();
