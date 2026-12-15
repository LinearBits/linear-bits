#!/usr/bin/env node
// Scaffold a drop-in curated ProblemPlugin under packages/anim-animations and a
// zero-conflict course contribution under web/src/content/community/.
// Usage:
//   npm run new-problem -- <kebab-id> "Title" [--difficulty Easy|Medium|Hard] [--course <course-id>] [--dry-run] [--no-register]

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const frontendRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const animPkgRoot = resolve(frontendRoot, '../packages/anim-animations');
const animRoot = join(animPkgRoot, 'src');
const communityDir = join(frontendRoot, 'src/content/community/entries');
const DIFFICULTIES = new Set(['Easy', 'Medium', 'Hard']);
const USAGE =
  'Usage: npm run new-problem -- <kebab-id> "Title" [--difficulty Easy|Medium|Hard] [--course <course-id>] [--dry-run] [--no-register]';
let values;
let positionals;
try {
  ({ values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'dry-run': { type: 'boolean', default: false },
      'no-register': { type: 'boolean', default: false },
      difficulty: { type: 'string', default: 'Easy' },
      course: { type: 'string', default: 'arrays' },
    },
  }));
} catch (error) {
  console.error(error.message);
  console.error(USAGE);
  process.exit(1);
}

function tsString(value) {
  return JSON.stringify(String(value));
}

const id = positionals[0];
const title = positionals[1] ?? id;
const dryRun = values['dry-run'];
const noRegister = values['no-register'];
const { difficulty, course } = values;
const kebabId = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

if (positionals.length > 2 || !kebabId.test(id ?? '')) {
  console.error(USAGE);
  console.error('  <kebab-id> must be lower-kebab-case, e.g. "two-sum".');
  process.exit(1);
}

if (!DIFFICULTIES.has(difficulty)) {
  console.error('  --difficulty must be one of Easy, Medium, Hard.');
  process.exit(1);
}
if (!kebabId.test(course)) {
  console.error('  --course must be a lower-kebab-case course ID.');
  process.exit(1);
}

const camel = id.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const Pascal = camel.charAt(0).toUpperCase() + camel.slice(1);
const pluginVar = `${camel}Plugin`;

const template = `import {
  definePlugin,
  type Frame,
  type InspectorProps,
  type PluginViewProps,
  wireTeachingStack,
  ArrayRow,
  VizStatRow,
  VizEmpty,
  VizInspector,
  VizStage,
} from '@linear-anim/runtime';
import { quiz, codePieces, goSolution } from './practice';
import { goodCases, intro } from './cases';

export interface ${Pascal}Input {
  values: number[];
}

export interface ${Pascal}State {
  values: number[];
  active: number | null;
  best: number | null;
  done: boolean;
}

function record({ values }: ${Pascal}Input): Frame<${Pascal}State>[] {
  const frames: Frame<${Pascal}State>[] = [];
  let best: number | null = null;
  const emit = (type: string, note: string, caption: string, active: number | null, done = false) =>
    frames.push({
      move: { type, note, caption },
      state: { values, active, best, done },
    });

  emit('INIT', 'Start', 'Read the input array.', null);
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    best = best === null ? value : Math.max(best, value);
    emit('SCAN', \`Visit index \${i}\`, \`The largest value seen so far is \${best}.\`, i);
  }
  emit('DONE', 'Finished', \`Return \${best ?? 0}.\`, null, true);
  return frames;
}

function View({ frame }: PluginViewProps<${Pascal}State>) {
  if (!frame) return <VizEmpty />;
  const s = frame.state;
  return (
    <VizStage>
      <ArrayRow
        values={s.values}
        pointers={s.active === null ? [] : [{ i: s.active, label: 'current' }]}
      />
    </VizStage>
  );
}

function Inspector({ frame }: InspectorProps<${Pascal}State>) {
  if (!frame) return null;
  const s = frame.state;
  return (
    <VizInspector>
      <VizStatRow k="active" v={s.active ?? '—'} />
      <VizStatRow k="largest" v={s.best ?? '—'} />
      <VizStatRow k="done" v={s.done ? 'yes' : 'no'} />
    </VizInspector>
  );
}

const inputs = [
  { id: 'demo', label: '[5, 2, 8, 1]', value: { values: [5, 2, 8, 1] } },
  { id: 'negative', label: '[-5, -2, -8]', value: { values: [-5, -2, -8] } },
];
const verdict = (frames: Frame<${Pascal}State>[]) => {
  const state = frames[frames.length - 1]?.state;
  return { ok: state?.done === true, label: state?.done ? String(state.best ?? 0) : 'In progress' };
};
const teaching = wireTeachingStack({
  record,
  View,
  inputs,
  verdict,
  practice: {
    quiz,
    codePieces,
    cases: { good: goodCases, intro },
    simulateQuestion: 'Which move comes next?',
  },
});

export const ${pluginVar} = definePlugin<${Pascal}Input, ${Pascal}State>({
  meta: {
    id: ${tsString(id)},
    title: ${tsString(title)},
    difficulty: ${tsString(difficulty)},
    tags: [${tsString(course)}],
    summary: ${tsString(`Step-by-step trace and practice drills for ${title}.`)},
    timeComplexity: 'O(n)',
    spaceComplexity: 'O(1)',
  },
  inputs,
  record,
  View,
  Inspector,
  verdict,
  code: { text: goSolution, lang: 'go', file: 'solution.go' },
  codePieces,
  quiz,
  tabs: teaching.tabs,
  wires: teaching.wires,
});
`;

const practiceTemplate = `import {
  splitCodeIntoPieces,
  type CodePiece,
  type QuizQuestion,
} from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'invariant-step',
    difficulty: 'Easy',
    prompt: ${tsString(`In ${title}, what does each iteration inspect?`)},
    choices: [
      { label: 'One element and its index state in sequence', correct: true },
      { label: 'Random pairs across the entire heap' },
      { label: 'Only the middle element after sorting' },
    ],
    explain: 'A single left-to-right pass maintains the loop invariant across each index.',
  },
  {
    id: 'boundary-condition',
    difficulty: 'Easy',
    prompt: ${tsString(`When does the scan in ${title} stop?`)},
    choices: [
      { label: 'Once every element up to len(values)-1 has been visited', correct: true },
      { label: 'After inspecting index 0 twice' },
      { label: 'Only when the input array is empty' },
    ],
    explain: 'Stopping after the final index guarantees every element has been processed once.',
  },
  {
    id: 'state-update',
    difficulty: 'Medium',
    prompt: ${tsString(`What state changes during the main loop of ${title}?`)},
    choices: [
      { label: 'The running accumulator and active index advance together', correct: true },
      { label: 'An extra copy of the array is allocated per element' },
      { label: 'Recursion depth doubles on every iteration' },
    ],
    explain: 'Updating scalar state in place keeps auxiliary memory constant.',
  },
  {
    id: 'complexity-bound',
    difficulty: 'Hard',
    prompt: ${tsString(`What are the time and space bounds for this ${title} pass?`)},
    choices: [
      { label: 'O(n) time and O(1) space', correct: true },
      { label: 'O(n log n) time and O(n) space' },
      { label: 'O(n²) time and O(1) space' },
    ],
    explain: 'Visiting each element once with scalar state gives linear time and constant space.',
  },
];

export const goSolution = \`func solve${Pascal}(values []int) int {
	best := 0
	for i, v := range values {
		if i == 0 || v > best {
			best = v
		}
	}
	return best
}
\`;

export const codePieces: CodePiece[] = splitCodeIntoPieces(goSolution) ?? [];
`;

const casesTemplate = `import type { WorkedCase } from '@linear-anim/runtime';
import type { ${Pascal}Input } from './index';

export const intro = ${tsString(`Worked examples for ${title}.`)};

export const goodCases: WorkedCase<${Pascal}Input>[] = [
  {
    id: 'demo',
    title: 'Demo input',
    input: { values: [5, 2, 8, 1] },
    inputLabel: '[5, 2, 8, 1]',
    returns: '8',
    tone: 'ok',
    question: 'Why does the last value leave the maximum unchanged?',
    answer: 'The maximum is 8 after the first three values. The last value, 1, is smaller.',
  },
];
`;

const rel = `${id}/index.tsx`;
const target = join(animRoot, rel);
const communityFile = join(communityDir, `${id}.ts`);
const communityTemplate = `import { defineCommunityItems } from '../types';

export default defineCommunityItems({
  courseId: ${tsString(course)},
  items: [{ id: ${tsString(id)}, kind: 'problem', pluginId: ${tsString(id)}, estimatedMinutes: 20 }],
});
`;

function registerPlugin() {
  mkdirSync(communityDir, { recursive: true });
  if (existsSync(communityFile)) {
    console.log(`ℹ src/content/community/entries/${id}.ts already exists`);
  } else {
    writeFileSync(communityFile, communityTemplate);
    console.log(`✓ created web/src/content/community/entries/${id}.ts (zero-conflict drop-in)`);
  }

  execFileSync(
    process.execPath,
    [join(animPkgRoot, '../../scripts/ensure-content-sync.mjs'), '--force'],
    {
      cwd: resolve(animPkgRoot, '../..'),
      stdio: 'inherit',
    },
  );
  console.log(
    '✓ refreshed local build-time @linear-anim/animations manifest and plugin meta (gitignored)',
  );
}

if (dryRun) {
  console.log(`# (dry run) would write packages/anim-animations/src/${rel}\n`);
  console.log(template);
  console.log(`# (dry run) would write packages/anim-animations/src/${id}/practice.ts\n`);
  console.log(practiceTemplate);
  console.log(`# (dry run) would write packages/anim-animations/src/${id}/cases.ts\n`);
  console.log(casesTemplate);
  if (!noRegister) {
    console.log(`# (dry run) would write web/src/content/community/entries/${id}.ts\n`);
    console.log(communityTemplate);
  }
  process.exit(0);
}

const dir = join(animRoot, id);
const existing = [target, join(dir, 'practice.ts'), join(dir, 'cases.ts')].find(existsSync);
if (existing) {
  console.error(`✗ ${existing} already exists.`);
  process.exit(1);
}
mkdirSync(dir, { recursive: true });
writeFileSync(target, template);
writeFileSync(join(dir, 'practice.ts'), practiceTemplate);
writeFileSync(join(dir, 'cases.ts'), casesTemplate);
console.log(`✓ created packages/anim-animations/src/${id}/`);

if (!noRegister) registerPlugin();
else {
  console.log(`\nNext, run:`);
  console.log(`  1. npm --workspace @linear-anim/animations run build:manifest`);
  console.log(`  2. Add a drop-in file under web/src/content/community/entries/${id}.ts`);
  console.log(`  3. npm --prefix web run build-plugin-meta`);
}
