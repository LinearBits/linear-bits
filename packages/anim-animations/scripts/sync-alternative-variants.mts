#!/usr/bin/env -S npx tsx
/**
 * sync-alternative-variants.mts — list every authored alternate-solution replay
 * under its problem in problemVariants.json, labelled with the method names the
 * code picker shows. Files (see `alternativeFile` in build-manifest.mjs):
 *   prep      src/imported/prepSimulators/alternatives/<slug>--<approachId>.tsx
 *   imported  src/imported/simulators/alternatives/<problemId>--<approachId>.tsx
 *   curated   src/curatedAlternatives/<problemId>--<approachId>.tsx
 * `npm run sync:alternatives` runs this, then the manifest build.
 *
 *   npx tsx scripts/sync-alternative-variants.mts [--check]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import prettier from 'prettier';
import { ALTERNATIVE_APPROACHES } from '../src/imported/alternativeApproaches';
import { IMPORTED_DATA } from '../src/imported/manifest';
import { PREP_DATA } from '../src/imported/prepManifest';
import { courseAnimationVariants } from './course-animation-variants.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const VARIANTS = path.join(ROOT, 'problemVariants.json');
const MANIFEST = path.join(ROOT, 'manifest.json');

/** Curated plugins name no method, so their reference tab is labelled here. */
const CURATED_REFERENCE_LABELS: Record<string, string> = {
  'bubble-sort': 'Adjacent swaps',
  'heap-sort': 'In-place max-heap',
  'insertion-sort': 'Shift and insert',
  'longest-substring': 'Last-seen index window',
  'max-subarray-sum-k': 'Sliding window',
  'merge-sort': 'Bottom-up merge',
  'quick-sort': 'Lomuto partition',
  'selection-sort': 'Select the minimum',
  'two-sum-sorted': 'Two pointers',
  'union-find': 'Kruskal + union-find',
};

function listed(dir: string): string[] {
  const full = path.join(ROOT, 'src', dir);
  return fs.existsSync(full) ? fs.readdirSync(full).filter((f) => f.endsWith('.tsx')) : [];
}
const curatedIds = (
  JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as {
    animations: { id: string; group: string; problemId?: string }[];
  }
).animations
  .filter((row) => row.group === 'curated' && (row.problemId ?? row.id) === row.id)
  .map((row) => row.id);

/** Every problem that can own alternates: its id, reference label, and file names. */
const owners = [
  ...PREP_DATA.map((p) => ({
    id: p.id,
    label: p.pattern,
    dir: 'imported/prepSimulators/alternatives',
    stem: p.id.slice(`prep-${p.topic}-`.length),
  })),
  ...IMPORTED_DATA.map((p) => ({
    id: p.id,
    label: p.pattern,
    dir: 'imported/simulators/alternatives',
    stem: p.id,
  })),
  ...curatedIds.map((id) => ({
    id,
    label: CURATED_REFERENCE_LABELS[id] ?? '',
    dir: 'curatedAlternatives',
    stem: id,
  })),
];

type Entry = { animations: string[]; default?: string; labels?: Record<string, string> };
const raw = JSON.parse(fs.readFileSync(VARIANTS, 'utf8')) as { variants: Record<string, Entry> };
const next: Record<string, Entry> = {};
const courseOwned = courseAnimationVariants();
// Hand-authored entries (binary search's recursive walk) stay as they are.
for (const [id, entry] of Object.entries(raw.variants)) {
  if (!entry.animations.some((animation) => animation.startsWith(`${id}--`))) next[id] = entry;
}

const errors: string[] = [];
const claimed = new Set<string>();
for (const owner of owners) {
  const files = listed(owner.dir);
  // Id order: the public registry rebuilds each problem's tabs from the id-sorted
  // animation list, so any other order would disagree with it.
  const approaches = (ALTERNATIVE_APPROACHES[owner.id] ?? [])
    .filter((approach) => files.includes(`${owner.stem}--${approach.id}.tsx`))
    .sort((a, b) => a.id.localeCompare(b.id));
  const owned = courseOwned[owner.id];
  if (owned) {
    const actual = approaches.map((a) => `${owner.id}--${a.id}`).sort();
    const declared = owned.animations.filter((id) => id.startsWith(`${owner.id}--`)).sort();
    if (actual.join('\n') !== declared.join('\n')) {
      errors.push(
        `${owner.id} replay files disagree with the owning course's animation-variants.json`,
      );
    }
  }
  if (approaches.length === 0) continue;
  if (next[owner.id]) errors.push(`${owner.id} already has a hand-authored variant entry`);
  for (const a of approaches) claimed.add(`${owner.dir}/${owner.stem}--${a.id}.tsx`);
  next[owner.id] = {
    animations: [owner.id, ...approaches.map((a) => `${owner.id}--${a.id}`)],
    default: owner.id,
    labels: Object.fromEntries([
      [owner.id, owner.label?.trim() || 'Reference'],
      ...approaches.map((a) => [`${owner.id}--${a.id}`, a.label.trim()]),
    ]),
  };
}
for (const dir of new Set(owners.map((owner) => owner.dir))) {
  for (const file of listed(dir)) {
    if (!claimed.has(`${dir}/${file}`)) {
      errors.push(`${dir}/${file} matches no problem's alternative approach`);
    }
  }
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exit(1);
}

const sorted = Object.fromEntries(
  Object.entries({ ...next, ...courseOwned }).sort(([a], [b]) => a.localeCompare(b)),
);
const json = await prettier.format(JSON.stringify({ ...raw, variants: sorted }, null, 2), {
  ...(await prettier.resolveConfig(VARIANTS)),
  filepath: VARIANTS,
});
if (process.argv.includes('--check')) {
  if (json !== fs.readFileSync(VARIANTS, 'utf8')) {
    console.error('problemVariants.json is stale — run scripts/sync-alternative-variants.mts');
    process.exit(1);
  }
} else {
  fs.writeFileSync(VARIANTS, json);
  console.log(`problemVariants.json: ${Object.keys(sorted).length} multi-replay problems`);
}
