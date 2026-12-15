import assert from 'node:assert/strict';
import { mergeInferenceIndex, splitMirror } from './memoryLanguageInferenceAssetHelpers.mts';

const sections = splitMirror(`# The Memory Room Grammar — v2.3

Intro.

## 3. Owners, Beacons & the Free Cast

### 3.7 Inference cues

#### Aged wait

Nested rule stays with its parent.

\`\`\`text
## 14. A fake section inside the render prompt
**Amendment log:**
\`\`\`

## 3a. The Gear Law — how the gearworks read

Gears remain separate.

## 16. A future top-level section

Additive filename.

## 14. Roster Notes, Open Slots & Owner Decisions

Existing section filename remains stable.

**Amendment log:**

Version entry.
`);
assert.deepEqual(
  [...sections.keys()],
  [
    '00-intro.md',
    '03-3-owners-beacons-the-free-cast.md',
    '04-3a-the-gear-law.md',
    'section-16.md',
    '21-14-roster-notes-open-slots-owner-decisions.md',
    '23-log-amendment-log.md',
  ],
);
assert.match(sections.get('03-3-owners-beacons-the-free-cast.md')!, /### 3\.7 Inference cues/);
assert.match(
  sections.get('03-3-owners-beacons-the-free-cast.md')!,
  /A fake section inside the render prompt/,
);
assert.match(sections.get('23-log-amendment-log.md')!, /^\*\*Amendment log:\*\*/);
assert.throws(() => splitMirror('## 3. First\n\n## 3. Duplicate\n'), /Duplicate mirror section/);

const existing = {
  version: 'v2.0',
  settings: [{ id: 'pantry-run' }],
  musicSignatures: [{ id: 'dfs' }],
  customFutureMetadata: { retained: true },
  inferenceCues: [
    { id: 'aged-wait', meaning: 'Old meaning', photos: [{ id: 'current', file: 'photo.webp' }] },
    { id: 'stale-generated-row' },
  ],
};
const entries = [{ id: 'aged-wait', meaning: 'Elapsed time' }];
const before = structuredClone(existing);
const merged = mergeInferenceIndex(existing, entries);
assert.deepEqual(existing, before);
assert.equal(merged.version, 'v2.0');
assert.deepEqual(merged.settings, before.settings);
assert.deepEqual(merged.musicSignatures, before.musicSignatures);
assert.deepEqual(merged.customFutureMetadata, before.customFutureMetadata);
assert.deepEqual(merged.inferenceCues, [
  { ...entries[0], photos: [{ id: 'current', file: 'photo.webp' }] },
]);
console.log(
  'Inference asset exporter: stable sections, fenced prompts, duplicate ids, and index preservation verified.',
);
