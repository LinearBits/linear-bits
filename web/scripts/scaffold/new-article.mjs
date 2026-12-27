#!/usr/bin/env node
/**
 * Scaffold a zero-conflict article under web/content/articles/<series>/
 * with per-article drop-in arc and visual storyboard files (no edits to
 * central article-arcs.json or article-visuals.json).
 *
 * Usage:
 *   npm --prefix web run new-article -- <series> <slug> "Title" [--part <n>] [--dry-run]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const learnRoot = join(dirname(fileURLToPath(import.meta.url)), '../..');
const articlesRoot = join(learnRoot, 'content/articles');

function parseArgs(argv) {
  const positional = [];
  let part = 99;
  let dryRun = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--part') part = Number(argv[++i] ?? 99);
    else if (arg.startsWith('--')) {
      console.error(`Unknown option: ${arg}`);
      process.exit(1);
    } else positional.push(arg);
  }
  return {
    series: positional[0] ?? '',
    slug: positional[1] ?? '',
    title: positional[2] ?? positional[1] ?? '',
    part: Number.isFinite(part) && part > 0 ? Math.floor(part) : 99,
    dryRun,
  };
}

const { series, slug, title, part, dryRun } = parseArgs(process.argv.slice(2));

if (!/^[a-z][a-z0-9-]*$/.test(series) || !/^[a-z][a-z0-9-]*$/.test(slug)) {
  console.error(
    'Usage: npm --prefix web run new-article -- <series-kebab> <slug-kebab> "Title" [--part <n>] [--dry-run]',
  );
  process.exit(1);
}

const partPrefix = String(part).padStart(2, '0');
const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
  .map((part) => String(part).padStart(2, '0'))
  .join('-');

const mdTemplate = `---
title: ${JSON.stringify(title)}
part: ${part}
date: ${today}
category: "Systems"
hero_alt: ${JSON.stringify(`Illustrated opening scene for ${title}.`)}
---

Introduce the central constraint behind ${title}.

## First constraint in the room

Explain the first mental model step clearly after the reader inspects the room.

> [!KEY]
> State the invariant this room establishes.

## Second constraint in the room

Show how the invariant scales when inputs or concurrency grow.

> [!SUMMARY]
> Summarize the takeaway in one crisp paragraph.

### Sources

- Primary reference source for ${title}
`;

const scenesTemplate =
  JSON.stringify(
    [
      {
        section: 'First constraint in the room',
        stop: 1,
        room: 'Workshop bench',
        setting: 'workshop',
        cast: 'tya',
        supportCast: 'leo',
        temporal_mode: 'decisive_instant',
        causal_inference: {
          visual_paradox:
            'Two weighted brass latches refuse to drop until the single numbered slot clicks shut.',
          constraint_question: 'Why must the single slot latch before Leo logs the entry?',
          invariant_rule:
            'Each slot owns one discrete invariant step before adjacent transitions advance.',
          code_mapping: 'Validate and commit one state transition before advancing the cursor.',
          counterfactual:
            'Leaving the latch open lets concurrent writes overwrite the shared slot.',
        },
        action: 'places a weighted brass card into a numbered slot while Leo checks the ledger',
        interaction:
          'Tya locks the heavy brass latch while Leo reads the matching boundary number aloud.',
        meaning: 'Each slot holds one invariant step before the cursor moves forward.',
        probe: 'Why does the brass latch click shut before Leo records the slot entry?',
      },
      {
        section: 'Second constraint in the room',
        stop: 2,
        room: 'Archive shelf',
        setting: 'archive',
        cast: 'tya',
        supportCast: 'ness',
        temporal_mode: 'cause_and_recoil',
        causal_inference: {
          visual_paradox:
            'Spring-loaded archive trays snap apart smoothly once a single brass divider drops between them.',
          constraint_question: 'What keeps adjacent updates from colliding on the shared shelf?',
          invariant_rule:
            'Isolating independent domains behind an explicit boundary prevents cross-talk.',
          code_mapping: 'Separate module state behind explicit contract seams.',
          counterfactual: 'Removing the divider merges both trays and jams the rail.',
        },
        action:
          'drops a thick brass divider between two spring-tensioned trays while Ness tests each handle',
        interaction:
          'Ness pulls one tray free without disturbing the neighboring spring tray held back by Tya.',
        meaning: 'Independent work stays isolated without disturbing adjacent domain trays.',
        probe: 'What prevents two concurrent contributors from colliding on the same archive tray?',
      },
    ],
    null,
    2,
  ) + '\n';

const arcTemplate =
  JSON.stringify(
    {
      seriesId: series,
      question: `How does ${title} stay predictable as inputs scale?`,
      bigIdea: `By separating independent invariants into discrete rooms, ${title} keeps each transition verifiable in isolation.`,
      highlightStop: 1,
      rooms: [
        {
          stop: 1,
          beat: 'Anchor the invariant',
          connection:
            'Establishing the single-slot invariant prevents hidden state drift across the rest of the route.',
        },
        {
          stop: 2,
          beat: 'Isolate updates',
          connection:
            'Separating trays lets multiple transitions proceed independently without rewriting shared state.',
        },
      ],
    },
    null,
    2,
  ) + '\n';

const visualTemplate =
  JSON.stringify(
    {
      style_mode: 'handcrafted_1_12_miniature_diorama_stop_motion',
      palace_wing: 'Workshop & Archive Wing',
      lead: 'tya',
      support: ['leo', 'ness'],
      room: 'A warm 1:12 handcrafted timber workshop and archive hallway diorama',
      motif: 'Weighted walnut trays and hand-machined brass dividers',
      focalAction:
        'Tya drops a heavy brass divider between two tensioned walnut trays while Leo braces the index latch and Ness tests the free rail.',
      probe:
        'Notice how Ness slides one tray cleanly because Tya’s divider blocks recoil from the neighbor.',
      alt: `Handcrafted 1:12 miniature diorama and tactile stop-motion scene of Tya, Leo, and Ness organizing weighted walnut trays for ${title}.`,
      glimpses: [1, 2],
    },
    null,
    2,
  ) + '\n';

const seriesDir = join(articlesRoot, series);
const mdPath = join(seriesDir, `${partPrefix}-${slug}.md`);
const scenesPath = join(seriesDir, 'scenes', `${slug}.json`);
const arcPath = join(seriesDir, 'arcs', `${slug}.json`);
const visualPath = join(seriesDir, 'visuals', `${slug}.json`);

if (dryRun) {
  console.log(`# (dry run) would write content/articles/${series}/${partPrefix}-${slug}.md\n`);
  console.log(mdTemplate);
  console.log(`# (dry run) would write content/articles/${series}/scenes/${slug}.json\n`);
  console.log(scenesTemplate);
  console.log(`# (dry run) would write content/articles/${series}/arcs/${slug}.json\n`);
  console.log(arcTemplate);
  console.log(`# (dry run) would write content/articles/${series}/visuals/${slug}.json\n`);
  console.log(visualTemplate);
  process.exit(0);
}

for (const target of [mdPath, scenesPath, arcPath, visualPath]) {
  if (existsSync(target)) {
    console.error(`✗ ${target} already exists — aborting.`);
    process.exit(1);
  }
}

mkdirSync(join(seriesDir, 'scenes'), { recursive: true });
mkdirSync(join(seriesDir, 'arcs'), { recursive: true });
mkdirSync(join(seriesDir, 'visuals'), { recursive: true });
writeFileSync(mdPath, mdTemplate);
writeFileSync(scenesPath, scenesTemplate);
writeFileSync(arcPath, arcTemplate);
writeFileSync(visualPath, visualTemplate);

console.log(`✓ created drop-in article under content/articles/${series}/`);
console.log(
  `Next: add illustrations under public/articles/{heroes,covers,scenes/${series}}/ then run:`,
);
console.log(`  npm --prefix web run articles:import`);
