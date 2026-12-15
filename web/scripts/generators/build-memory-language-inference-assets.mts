import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import type { ShowcaseInference } from '@/content/memoryRoomGrammar/types';
import { parseGrammarMarkdown } from '@/content/memoryRoomGrammar/parseGrammarMarkdown';
import { buildShowcase } from '@/content/memoryRoomGrammar/buildShowcase';
import { mergeInferenceIndex, splitMirror } from './memoryLanguageInferenceAssetHelpers.mts';
import { memoryLanguageGrammarSource } from './publicMemoryLanguageSource.mts';
import {
  memoryLanguagePath,
  requireMemoryLanguage,
  skipWithoutMemoryLanguage,
} from '../lib/memoryLanguage.mjs';

const learnRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const authoring = process.argv.includes('--authoring');
const { sourcePath, markdown: grammarMarkdown } = authoring
  ? {
      sourcePath: 'docs/memory-room-grammar.md',
      markdown: readFileSync(memoryLanguagePath('docs/memory-room-grammar.md'), 'utf8'),
    }
  : memoryLanguageGrammarSource(learnRoot);
const workstation = resolve(
  process.env.MEMORY_ROOM_WORKSTATION ?? memoryLanguagePath('catalog', 'designed'),
);
const check = process.argv.includes('--check');
if (!process.env.MEMORY_ROOM_WORKSTATION) {
  if (check && skipWithoutMemoryLanguage('check-memory-language-inference-assets')) process.exit(0);
  requireMemoryLanguage('build-memory-language-inference-assets');
}
const mirrorRoot = join(workstation, 'memory-language');
const familyRoot = join(mirrorRoot, 'inference-cues');
const buildCommand = authoring
  ? 'npm --prefix web run build-memory-language-inference-assets -- --authoring'
  : 'npm --prefix web run build-memory-language-inference-assets';
const checkCommand = authoring
  ? 'npm --prefix web run check-memory-language-inference-assets -- --authoring'
  : 'npm --prefix web run check-memory-language-inference-assets';

const characterReferences: Readonly<Record<string, readonly string[]>> = {
  'aged-wait': ['ness'],
  'cache-carrier': ['ness'],
  'shared-result': ['tya', 'ben'],
  'lazy-work': ['tya', 'ben'],
  'shared-handle': ['tya', 'ben'],
  'undo-checkpoint': ['ness'],
  'stale-answer': ['ness'],
  'circular-wait': ['ness', 'bruno'],
  'producer-backpressure': ['tya', 'bruno'],
  'idempotent-press': ['bruno'],
  'independent-copy': ['tya'],
  'consumed-token': ['ness'],
  'pigeonhole-overflow': ['ness', 'tya', 'bruno'],
  'signature-collision': ['leo'],
  'local-recompute': ['ness'],
  'dangling-handle': ['h'],
  'saturated-bound': ['bruno'],
  'partial-batch': ['tya'],
  'overlap-correction': ['leo'],
  'conserved-transfer': ['tya'],
  'all-results-join': ['ness'],
  'exclusive-access': ['ness', 'bruno'],
  'order-matters': ['tya'],
  'fallback-tool': ['leo'],
  'deadline-stop': ['bruno'],
  'propagation-lag': ['ness', 'tya'],
};

const textFields = [
  'id',
  'name',
  'meaning',
  'observation',
  'inference',
  'code',
  'when',
  'guard',
  'budget',
  'prompt',
  'question',
  'hint',
  'nearMiss',
  'nearMissRequires',
] as const;

function canonicalReferences(rule: ShowcaseInference): string[] {
  const characters = characterReferences[rule.id];
  if (!characters)
    throw new Error(`${rule.id}: register canonical character references before exporting.`);
  return characters.map((character) => `memory-language/characters/${character}/sheet.png`);
}

function validateRules(rules: readonly ShowcaseInference[]): void {
  if (!rules?.length) throw new Error('The canonical grammar has no inference cues.');
  const ids = new Set<string>();
  for (const rule of rules) {
    for (const field of textFields) {
      if (typeof rule[field] !== 'string' || !rule[field].trim()) {
        throw new Error(`${rule.id || 'Inference cue'}: missing ${field}.`);
      }
    }
    if (!/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(rule.id) || ids.has(rule.id)) {
      throw new Error(`Unsafe or duplicate inference cue id: ${rule.id}`);
    }
    if (rule.hops !== 1 && rule.hops !== 2) {
      throw new Error(`${rule.id}: inference must take one or two hops.`);
    }
    if (rule.nearMiss.trim() === rule.meaning.trim()) {
      throw new Error(`${rule.id}: the near miss repeats the correct meaning.`);
    }
    canonicalReferences(rule);
    ids.add(rule.id);
  }
}

function assetPrompt(rule: ShowcaseInference, version: string, style: string): string {
  const references = canonicalReferences(rule);
  const studyStyle = style.replace(/16:9/g, '4:3');
  return `# ${rule.name} — \`${rule.id}\`

> Generated from \`web/${sourcePath}\` §3.7 (${version}). Amend the canonical grammar, then run \`${buildCommand}\`; do not edit this brief independently.

## Meaning and inference

- **One stable meaning:** ${rule.meaning}
- **Visible evidence:** ${rule.observation}
- **Inference (${rule.hops} ${rule.hops === 1 ? 'hop' : 'hops'}):** ${rule.inference}
- **Code idea:** ${rule.code}
- **Use when:** ${rule.when}
- **Collision guard:** ${rule.guard}
- **Scene budget:** ${rule.budget}

## Canonical references

${references.map((reference) => `- [${reference.split('/').at(-2)} character sheet](../../../${reference})`).join('\n')}

Use the referenced face, hair, costume, materials, and palette. Changes expressly required by the cue preserve that identity; a person in a photograph is the same character. A carrier animal has no ownership of an algorithm: the visible carrying, key match, and retained answer carry the meaning.

## RENDER PROMPT — reference sheet

\`\`\`text
${studyStyle}

[REFERENCE] Use the supplied canonical sheets: ${references.join(', ')}. Preserve character identity exactly.
[SUBJECT] ${rule.prompt}
[READABILITY] One dominant scene, frozen mid-action. Every clue needed for the inference stays visible together at 200 px and in grayscale. Silhouette, contact, and visible before/after evidence carry the meaning. Do not add explanatory labels or repeated panels.
[GUARD] ${rule.guard}
[BUDGET] ${rule.budget}
[NEGATIVE] No captions, titles, legends, filenames, arrows added as explanation, glow, anonymous replacement characters, or decorative props. Only canonical costume text and explicitly permitted intrinsic glyphs may appear.
\`\`\`

## RENDER PROMPT — in-situ plate

For a new 16:9 ${version} problem room, keep its setting, anchor, DATA, difficulty rug stripes and runtime danger. Author one \`inferences\` entry with this id, visible \`evidence\`, its \`consequence\`, and explicitly counted \`participants\`. The room assembler quotes only that evidence, consequence, any new participant's canonical look, and the following guard within 80 words; it never pastes the standalone 4:3 study-card scene into a room. Give each participant one context-supported face and a body posture aimed at the physical evidence; the face never substitutes for the relationship.

\`\`\`text
[INFERENCE:${rule.id}] <room-specific visible evidence and its consequence> ${rule.guard}
\`\`\`

Room placement: ${rule.when}

Room budget: ${rule.budget}

## Retrieval check

- **Question:** ${rule.question}
- **Hint:** ${rule.hint}
- **Answer:** ${rule.meaning}
- **Near miss:** ${rule.nearMiss}
- **The near miss would require:** ${rule.nearMissRequires}

## Asset contract

Save the approved scene as \`sheet.png\` in this directory. Its corresponding \`spec.json\` records this complete rule, references, and authored-art key. Add a crop and accurate alternative text under \`inference/${rule.id}\` in Learn's \`cipherArtCrops.json\`, then run \`build-memory-language-cipher-art\`. A complete check requires the original PNG and the generated card/full-sheet WebP pair; generation alone does not approve the scene's meaning.
`;
}

async function main(): Promise<void> {
  if (!existsSync(workstation)) {
    if (check && !process.env.MEMORY_ROOM_WORKSTATION) {
      console.log(
        'Inference asset workstation absent; mirror, bundle, and source-art checks skipped.',
      );
      return;
    }
    throw new Error(`Memory Room workstation does not exist: ${workstation}`);
  }
  const assetIndexPath = join(workstation, 'assets', 'asset-index.json');
  if (!existsSync(assetIndexPath)) throw new Error(`Not an asset workstation: ${workstation}`);
  const markdown = grammarMarkdown;
  const grammar = parseGrammarMarkdown(markdown, { path: sourcePath });
  const showcase = buildShowcase(grammar);
  validateRules(showcase.inferences);
  const styleSection = grammar.sections.find((section) => section.id === '12');
  const styleBlock = styleSection?.blocks.find((block) => block.kind === 'code');
  const style =
    styleBlock?.kind === 'code'
      ? /\[STYLE\][\s\S]*?(?=\n\n\[SETTING\])/.exec(styleBlock.text)?.[0]
      : undefined;
  if (!style) throw new Error('Canonical grammar §12 has no STYLE block.');

  const digest = createHash('sha256').update(markdown).digest('hex');
  const entries = showcase.inferences.map((rule) => ({
    ...rule,
    family: 'inference',
    path: `memory-language/inference-cues/${rule.id}`,
    spec: `memory-language/inference-cues/${rule.id}/spec.json`,
    promptPath: `memory-language/inference-cues/${rule.id}/prompt.md`,
    sheet: `memory-language/inference-cues/${rule.id}/sheet.png`,
    artKey: `inference/${rule.id}`,
    characterReferences: canonicalReferences(rule),
  }));
  const source = { path: `web/${sourcePath}`, version: grammar.version, sha256: digest };
  const targets = new Map<string, string>([
    [join(mirrorRoot, 'memory-room-grammar.md'), markdown],
    [join(mirrorRoot, 'grammar.json'), `${JSON.stringify(grammar, null, 1)}\n`],
    [join(mirrorRoot, 'showcase.json'), `${JSON.stringify(showcase, null, 1)}\n`],
    [
      join(familyRoot, 'index.json'),
      `${JSON.stringify({ schemaVersion: 1, source, entries }, null, 2)}\n`,
    ],
    [
      join(familyRoot, 'README.md'),
      `# Inference cues\n\nThese optional cues use one or two visible reasoning steps to recover a precise code idea. The canonical source is \`web/${sourcePath}\` §3.7 (${grammar.version}); this isolated family is generated with \`${buildCommand}\`.\n\n| Cue | Meaning | Hops | Complete brief | Machine spec |\n| --- | --- | ---: | --- | --- |\n${entries.map((entry) => `| ${entry.name} | ${entry.meaning.replaceAll('|', '\\|')} | ${entry.hops} | [prompt](${entry.id}/prompt.md) | [spec](${entry.id}/spec.json) |`).join('\n')}\n\nEvery rule requires its own \`sheet.png\`, canonical character references, observable evidence, collision guard, scene budget, worked code idea, retrieval question, hint, and near-miss explanation. Artwork is indexed as \`inference/<id>\` in Learn's authored crop registry; exported source-art paths are in \`index.json\`.\n\nRun \`${checkCommand}\` to check source/mirror/bundle consistency and PNG availability, then \`npm --prefix web run check-memory-language-cipher-art\` to check cropped app artwork. Inspect the image itself to judge its inference: file validation cannot prove that a learner reads the intended idea.\n`,
    ],
  ]);
  const sections = splitMirror(markdown);
  for (const [file, content] of sections) targets.set(join(mirrorRoot, 'sections', file), content);
  targets.set(
    join(mirrorRoot, 'README.md'),
    `# The Memory Language — ${grammar.version}\n\nThe canonical source is \`web/${sourcePath}\`. This directory is its generated asset-workstation mirror; amend the canonical file, then run \`${buildCommand}\` from the linear-pad checkout with \`MEMORY_ROOM_WORKSTATION\` set to this \`Designed-Asset\` directory.\n\n- [Full grammar](memory-room-grammar.md) — the exact canonical document.\n- [Machine grammar](grammar.json) and [showcase](showcase.json) — parsed forms used by asset tools.\n- [Character references](characters/README.md) — the canonical cast and supplied artwork.\n- [Inference cues](inference-cues/README.md) — isolated complete rule bundles and their source artwork.\n\n## Grammar sections\n\n${[...sections.keys()].map((file) => `- [${file.slice(0, -3)}](sections/${file})`).join('\n')}\n\nThe export preserves existing section filenames and never deletes artwork. Run \`${checkCommand}\` with the same workstation setting to verify the mirror, all inference bundles, and their source PNGs.\n`,
  );
  for (const entry of entries) {
    targets.set(
      join(workstation, entry.spec),
      `${JSON.stringify({ schemaVersion: 1, source, ...entry }, null, 2)}\n`,
    );
    targets.set(join(workstation, entry.promptPath), assetPrompt(entry, grammar.version, style));
  }
  const assetIndex = JSON.parse(readFileSync(assetIndexPath, 'utf8')) as Record<string, unknown>;
  targets.set(
    assetIndexPath,
    `${JSON.stringify(mergeInferenceIndex(assetIndex, entries), null, 2)}\n`,
  );
  const failures: string[] = [];
  let written = 0;
  for (const [file, next] of targets) {
    const current = existsSync(file) ? readFileSync(file, 'utf8') : null;
    if (current === next) continue;
    if (check) failures.push(`Stale or missing generated file: ${file}`);
    else {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, next);
      written += 1;
    }
  }
  if (check) {
    const sourceImages = [
      ...new Set(entries.flatMap((entry) => [entry.sheet, ...entry.characterReferences])),
    ];
    const verifySourceArt =
      Boolean(process.env.MEMORY_ROOM_WORKSTATION) ||
      sourceImages.some((sourceImage) => existsSync(join(workstation, sourceImage)));
    if (verifySourceArt) {
      for (const sourceImage of sourceImages) {
        const path = join(workstation, sourceImage);
        if (!existsSync(path)) {
          failures.push(`Missing inference source image: ${sourceImage}`);
          continue;
        }
        try {
          const metadata = await sharp(path).metadata();
          if (
            metadata.format !== 'png' ||
            !metadata.width ||
            !metadata.height ||
            metadata.width < 640 ||
            metadata.height < 480
          ) {
            failures.push(`Inference reference must be a PNG of at least 640×480: ${sourceImage}`);
          }
        } catch {
          failures.push(`Unreadable inference source image: ${sourceImage}`);
        }
      }
    } else {
      console.log('Inference source art absent; checking generated bundles without PNGs.');
    }
  }
  if (failures.length) throw new Error(failures.join('\n'));
  console.log(
    check
      ? `Inference assets: ${entries.length} complete bundles and ${sections.size} mirror sections verified (${grammar.version}).`
      : `Inference assets: ${entries.length} bundles, ${written} generated files updated (${grammar.version}); artwork is verified by --check.`,
  );
}

await main();
