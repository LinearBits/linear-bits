#!/usr/bin/env node
// Scaffold a prep simulator stub. Usage:
//   npm run scaffold-prep-sim -- <manifestId-or-slug> [--force]
// Reads packages/anim-animations prepManifest.ts for title/id and writes
// packages/anim-animations/.../prepSimulators/problems/<slug>.tsx
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const animImported = resolve(frontendRoot, '../packages/anim-animations/src/imported');
const manifestPath = join(animImported, 'prepManifest.ts');
const outDir = join(animImported, 'prepSimulators/problems');

function parseArgs(argv) {
  const options = { force: false, query: '' };
  for (const arg of argv) {
    if (arg === '--force') {
      options.force = true;
    } else if (arg.startsWith('--')) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    } else if (!options.query) {
      options.query = arg.trim();
    } else {
      console.error(`Unexpected argument: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

function slugify(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function tsString(value) {
  return JSON.stringify(String(value ?? ''));
}

const { force, query } = parseArgs(process.argv.slice(2));

if (!query) {
  console.error('Usage: npm run scaffold-prep-sim -- <manifestId-or-slug> [--force]');
  process.exit(1);
}

if (!existsSync(manifestPath)) {
  console.error(`Missing prep manifest at ${manifestPath}`);
  console.error('packages/anim-animations must exist in this repo.');
  process.exit(1);
}

const raw = readFileSync(manifestPath, 'utf8');
const jsonMatch = raw.match(/export const PREP_DATA[^=]*=\s*(\[[\s\S]*\]);/);
if (!jsonMatch) {
  console.error('Could not parse prepManifest.ts');
  process.exit(1);
}
const entries = JSON.parse(jsonMatch[1]);
const normalizedQuery = slugify(query);
const entry = entries.find(
  (e) =>
    e.id === query ||
    e.slug === query ||
    slugify(e.slug) === normalizedQuery ||
    e.id.endsWith(`-${normalizedQuery}`),
);
if (!entry) {
  console.error(`No prep manifest entry for "${query}"`);
  process.exit(1);
}

const slug = slugify(entry.slug);
if (!slug) {
  console.error(`Prep manifest entry has no usable slug: ${entry.id}`);
  process.exit(1);
}

const outPath = join(outDir, `${slug}.tsx`);
if (existsSync(outPath) && !force) {
  console.error(`Already exists: ${outPath} (use --force to overwrite)`);
  process.exit(1);
}

const pascal = slug
  .split('-')
  .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
  .join('');

const boardHint =
  entry.visual?.trim() ||
  entry.pattern?.trim() ||
  `Walk the ${entry.title} state: highlight the active cell and the running answer.`;
const initCaption = `${entry.title}: set up the input and the invariant before the first move.`;
const midBase = boardHint.replace(/\s+$/, '').replace(/\.?$/, '.');
const midCaption = `${midBase} Advance one algorithmic step and update the board.`;
const doneCaption = `${entry.title}: record the final answer and mark the run complete.`;

const template = `import {
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  type SampleInput,
} from '@linear-anim/runtime';
import type { ProblemSimulator } from '../types';
import { createPrepRecorder } from '../strictHelpers';
import { cn, VizStatRow, VizInspector, VizEmpty, vizText } from '@linear-anim/runtime';

interface ${pascal}Input {
  [key: string]: unknown;
}

interface ${pascal}State {
  op: string;
  step: number;
  done: boolean;
}

function record(_input: ${pascal}Input): Frame<${pascal}State>[] {
  const { emit, frames } = createPrepRecorder<${pascal}State>(() => ({
    op: 'init',
    step: 0,
    done: false,
  }));

  // ≥3 frames: INIT → mid work → DONE. Replace captions/state with the real algorithm.
  emit('INIT', 'start', ${tsString(initCaption)}, { op: 'init', step: 0 });
  emit('STEP', 'work', ${tsString(midCaption)}, { op: 'work', step: 1 });
  emit('DONE', 'done', ${tsString(doneCaption)}, { op: 'done', step: 2, done: true }, 'good');

  return frames;
}

function View({ frame }: PluginViewProps<${pascal}State>) {
  const s = frame.state;
  return (
    <div className="board-area">
      {/* Board hint: ${boardHint.replace(/\*\//g, '* /')} */}
      <div className={cn(vizText.sm, 'text-ink3')}>
        op = <span className="font-mono text-ink">{s.op}</span>
        {' · '}
        step = <span className="font-mono text-ink">{s.step}</span>
        {s.done && ' ✓'}
      </div>
    </div>
  );
}

function Inspector({ frame }: InspectorProps<${pascal}State>) {
  if (!frame) return <VizEmpty />;
  return (
    <VizInspector>
      <VizStatRow k="op" v={frame.state.op} />
      <VizStatRow k="step" v={frame.state.step} />
      <VizStatRow k="done" v={frame.state.done ? 'yes' : 'no'} />
    </VizInspector>
  );
}

export const manifestId = ${tsString(entry.id)};
export const title = ${tsString(entry.title)};

export const simulator: ProblemSimulator = {
  inputs: [
    { id: 'ex1', label: 'example', value: {} as ${pascal}Input },
  ] satisfies SampleInput<${pascal}Input>[],
  record,
  View,
  Inspector,
  // Placeholder verdict: this only reports whether the recording ran to
  // completion. Replace it with a real comparison against the expected answer
  // before this simulator is used for grading.
  verdict: (frames) => {
    const s = frames[frames.length - 1]?.state as ${pascal}State | undefined;
    return s?.done ? { ok: true, label: 'done' } : { ok: false, label: 'incomplete' };
  },
};
`;

mkdirSync(outDir, { recursive: true });
writeFileSync(outPath, template);
console.log(`Wrote ${outPath}`);
console.log(`  manifestId: ${entry.id}`);
console.log(`  title: ${entry.title}`);
