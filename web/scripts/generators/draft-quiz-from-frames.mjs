#!/usr/bin/env node
// Draft multiple-choice questions from manifest meta (starter output).
// Human review required before pasting into a simulator's practice bundle.
//
// Usage:
//   node scripts/generators/draft-quiz-from-frames.mjs <plugin-id>
//   node scripts/generators/draft-quiz-from-frames.mjs prep-arrays-two-sum --promote
//   node scripts/generators/draft-quiz-from-frames.mjs prep-arrays-two-sum --out practice-quiz.ts
//
// --promote  Emit paste-ready TypeScript for sim.practice (not JSON).
// --out <file>  Write the TypeScript practice quiz export to a file.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const options = { id: '', promote: false, out: '' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--promote') {
      options.promote = true;
    } else if (arg === '--out') {
      const next = argv[++i];
      if (!next || next.startsWith('-')) {
        console.error('Usage: --out <file>');
        process.exit(1);
      }
      options.out = next.trim();
      options.promote = true;
    } else if (arg.startsWith('--out=')) {
      options.out = arg.slice('--out='.length).trim();
      if (!options.out) {
        console.error('Usage: --out=<file>');
        process.exit(1);
      }
      options.promote = true;
    } else if (arg.startsWith('-')) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    } else if (!options.id) {
      options.id = arg.trim();
    } else {
      console.error(`Unexpected argument: ${arg}`);
      process.exit(1);
    }
  }
  return options;
}

const { id, promote, out } = parseArgs(process.argv.slice(2));

if (!id) {
  console.error(
    'Usage: node scripts/generators/draft-quiz-from-frames.mjs <plugin-id> [--promote] [--out <file>]',
  );
  process.exit(1);
}

function defaultMeta(pluginId) {
  return {
    title: pluginId,
    pattern: '',
    time: '',
    space: '',
    difficulty: 'Medium',
    visual: '',
  };
}

function parseManifestArray(manifestSrc, exportName) {
  // Greedy match — non-greedy stops at the first `];` inside a code string.
  const match = manifestSrc.match(
    new RegExp(`export const ${exportName}[^=]*=\\s*(\\[[\\s\\S]*\\]);`),
  );
  return match ? JSON.parse(match[1]) : [];
}

function findManifestEntry(manifestSrc, exportName, pluginId) {
  const entry = parseManifestArray(manifestSrc, exportName).find((item) => item?.id === pluginId);
  if (!entry) return null;
  return {
    title: String(entry.title || pluginId).trim(),
    pattern: String(entry.pattern || '').trim(),
    time: String(entry.time || '').trim(),
    space: String(entry.space || '').trim(),
    difficulty: String(entry.difficulty || 'Medium').trim(),
    visual: String(entry.visual || '').trim(),
  };
}

function loadMeta(pluginId) {
  const animImported = join(root, '../packages/anim-animations/src/imported');
  if (pluginId.startsWith('imp-')) {
    const src = readFileSync(join(animImported, 'manifest.ts'), 'utf8');
    return findManifestEntry(src, 'IMPORTED_DATA', pluginId) ?? defaultMeta(pluginId);
  }
  if (pluginId.startsWith('prep-')) {
    const src = readFileSync(join(animImported, 'prepManifest.ts'), 'utf8');
    return findManifestEntry(src, 'PREP_DATA', pluginId) ?? defaultMeta(pluginId);
  }
  return defaultMeta(pluginId);
}

const meta = loadMeta(id);
const complexityLine = [meta.time, meta.space].filter(Boolean).join(' · ') || 'See plugin meta';

const draft = [
  {
    id: 'pattern',
    prompt: `What is the core pattern for “${meta.title}”?`,
    choices: [
      {
        label: `${meta.pattern || 'Replace with the core pattern'} — fits this problem`,
        correct: true,
      },
      { label: 'Brute-force enumerate all possibilities — different approach' },
      { label: 'Sort then scan linearly — different approach' },
      { label: 'Two pointers from both ends only — different approach' },
    ],
    explain: meta.pattern || meta.visual || 'Replace after reviewing recorder captions.',
  },
  {
    id: 'init-invariant',
    prompt: `At the start of a run (${meta.title}), what state is established?`,
    choices: [
      { label: 'Paste the INIT caption invariant here — matches recorder', correct: true },
      { label: 'The answer is already computed — wrong start state' },
      { label: 'The input array must be sorted descending — wrong start state' },
      { label: 'All nodes are permanently marked visited — wrong start state' },
    ],
    explain: 'Derive from recorder INIT move.caption — what variables are initialized and why.',
  },
  {
    id: 'complexity',
    prompt: `What is the typical time/space tradeoff for this problem?`,
    choices: [
      { label: `${complexityLine} — standard solution runtime`, correct: true },
      { label: 'O(1) time and space always — wrong order of growth' },
      { label: 'O(n³) time, O(n²) space — wrong order of growth' },
      { label: 'Exponential time is required for every input — wrong order of growth' },
    ],
    explain: `Manifest lists ${complexityLine}. Adjust if the visualized algorithm differs from the Go solution.`,
  },
];

function buildPracticeTs() {
  const questions = draft
    .map((q) => {
      const choices = q.choices
        .map(
          (c) => `      { label: ${JSON.stringify(c.label)}${c.correct ? ', correct: true' : ''} }`,
        )
        .join(',\n');
      return `  {\n    id: ${JSON.stringify(q.id)},\n    prompt: ${JSON.stringify(q.prompt)},\n    choices: [\n${choices},\n    ],\n    explain: ${JSON.stringify(q.explain)},\n  }`;
    })
    .join(',\n');
  const lines = [
    `// Draft quiz for ${id} — human review required before shipping.`,
    `import type { QuizQuestion } from '@linear-anim/runtime';`,
    `import type { ProblemSimulator } from '../types';`,
    '',
    'const practiceQuiz = [',
    questions,
    '] satisfies QuizQuestion[];',
    '',
    'export const practice = {',
    '  quiz: practiceQuiz,',
    `  simulateQuestion: ${JSON.stringify(draft[1]?.prompt ?? draft[0].prompt)},`,
    "} satisfies ProblemSimulator['practice'];",
    '',
  ];
  return lines.join('\n');
}

if (promote || out) {
  const ts = buildPracticeTs();
  if (out) {
    const outPath = out.startsWith('/') ? out : join(process.cwd(), out);
    mkdirSync(dirname(outPath), { recursive: true });
    writeFileSync(outPath, ts);
    console.log(`Wrote ${outPath}`);
  } else {
    console.log(`// Paste into prepSimulators/problems/<slug>.tsx after human review\n`);
    console.log(ts);
  }
} else {
  console.log(
    JSON.stringify(
      {
        pluginId: id,
        meta,
        quiz: draft,
        promoteHint: 'Re-run with --promote or --out <file> for TS export',
      },
      null,
      2,
    ),
  );
}
