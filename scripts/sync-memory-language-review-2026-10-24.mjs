import { existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  resolvePrivateBitsPath,
  writablePrivateBitsPath,
} from './lib/private-repo.mjs';
import {
  memoryLanguagePath,
  skipWithoutMemoryLanguage,
} from '../web/scripts/lib/memoryLanguage.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const reviewRel = 'backend/private/memory-language/review-2026-10-24';
const existingOutput = resolvePrivateBitsPath(root, reviewRel);
const output = writablePrivateBitsPath(root, reviewRel);
const check = process.argv.includes('--check');
const documents = [
  [
    'v3.1 causal grammar',
    'docs/memory-room-grammar-v3-human-inference.md',
    'memory-room-grammar-v3-1-2026-10-24.md',
  ],
  [
    'v2.19 retained grammar',
    'docs/memory-room-grammar.md',
    'memory-room-grammar-v2-19-2026-10-24.md',
  ],
  [
    'Historical illustrated book · v2.18 (outcome rule superseded)',
    'docs/memory-language-book.md',
    'memory-language-book-manuscript-2026-10-24.md',
  ],
  [
    'Two Sum · hash map',
    'docs/memory-room-specs/two-sum-human-inference-v2-2026-10-24.md',
    'two-sum-hash-spec-v2-2026-10-24.md',
  ],
  [
    'Two Sum II · two pointers',
    'docs/memory-room-specs/two-sum-sorted-human-inference-v2-2026-10-24.md',
    'two-sum-sorted-spec-v2-2026-10-24.md',
  ],
  [
    '3Sum · fixed pivot',
    'docs/memory-room-specs/three-sum-human-inference-v2-2026-10-24.md',
    'three-sum-spec-v2-2026-10-24.md',
  ],
];
const gallery = [
  {
    id: 'two-sum-hash',
    title: 'Two Sum · hash map',
    kind: 'room',
    summary: 'Find the complement among earlier values before storing the arriving value.',
    spec: 'two-sum-hash-spec-v2-2026-10-24.md',
    versions: [
      [
        'Earlier room',
        'two-sum-hash-original-2026-10-24.webp',
        'Retained reference',
        'Earlier cabinet interpretation.',
      ],
      [
        'V2 · pass 1',
        'two-sum-hash-v2-2026-10-24-pass-1.webp',
        'Review draft',
        'The arriving index is absent.',
      ],
      [
        'V2 · pass 2',
        'two-sum-hash-v2-2026-10-24-pass-2.webp',
        'Needs correction',
        'Index 3 appears on the cabinet.',
      ],
      [
        'V2 · selected',
        'two-sum-hash-v2-2026-10-24.webp',
        'Selected test',
        'Earlier 2 has index 1; arriving 7 has index 3.',
      ],
    ],
  },
  {
    id: 'two-sum-sorted',
    title: 'Two Sum II · two pointers',
    kind: 'room',
    summary: 'Sorted jars constrain which pointer can move after a high or low sum.',
    spec: 'two-sum-sorted-spec-v2-2026-10-24.md',
    versions: [
      [
        'Earlier room',
        'two-sum-sorted-original-2026-10-24.webp',
        'Retained reference',
        'Long arms remain a valid pointer shape.',
      ],
      [
        'V2 · pass 1',
        'two-sum-sorted-v2-2026-10-24-pass-1.webp',
        'Review draft',
        'Position labels are absent.',
      ],
      [
        'V2 · selected',
        'two-sum-sorted-v2-2026-10-24.webp',
        'Selected test',
        'One-based positions and the balance are visible.',
      ],
    ],
  },
  {
    id: 'three-sum',
    title: '3Sum · fixed pivot and sweep',
    kind: 'room',
    summary: 'Fix one value, sweep two others, and skip duplicate triplets.',
    spec: 'three-sum-spec-v2-2026-10-24.md',
    versions: [
      [
        'Earlier room',
        'three-sum-original-2026-10-24.webp',
        'Retained reference',
        'Long-arm 3Sum interpretation.',
      ],
      [
        'V2 · pass 1',
        'three-sum-v2-2026-10-24-pass-1.webp',
        'Review draft',
        'The chosen right pointer is ambiguous.',
      ],
      [
        'V2 · pass 2',
        'three-sum-v2-2026-10-24-pass-2.webp',
        'Needs correction',
        'The balance tilts for a zero-sum triplet.',
      ],
      [
        'V2 · selected',
        'three-sum-v2-2026-10-24.webp',
        'Selected test',
        'Pivot clamp and pointer jaws choose −2, 0, and 2; balance is level.',
      ],
    ],
  },
  ...[
    ['prof-quest', 'Professor Quest', 'White hair, goggles, tan field clothes, and pack.'],
    ['ness', 'Ness', 'Dark curls, black outfit, boots, and badge.'],
    ['dex', 'Dex Spellman', 'Violet hair, round glasses, and purple coat.'],
  ].map(([id, title, summary]) => ({
    id,
    title,
    kind: 'cast',
    summary,
    versions: [
      [
        'Original sheet',
        `${id}-original-2026-10-24.webp`,
        'Identity reference',
        'Canonical identity reference.',
      ],
      [
        'Tactile v2',
        `${id}-v2-2026-10-24.webp`,
        'Additive cast variant',
        'Handcrafted miniature rendition.',
      ],
    ],
  })),
];
const manifest = {
  revision: '2026-10-24',
  access: 'owner or content-admin only',
  documents: documents.map(([title, , file]) => ({ title, file })),
  gallery: gallery.map((entry) => ({
    ...entry,
    versions: entry.versions.map(([label, file, status, note]) => ({ label, file, status, note })),
  })),
};
const privateDocument = (source, name) => {
  const text = readFileSync(memoryLanguagePath(source), 'utf8');
  if (name !== 'memory-room-grammar-v3-1-2026-10-24.md') return Buffer.from(text);
  const base = '/api/admin/memory-language/review-2026-10-24/docs/';
  return Buffer.from(
    text
      .replaceAll('](memory-room-grammar.md)', `](${base}memory-room-grammar-v2-19-2026-10-24.md)`)
      .replaceAll(
        '](memory-room-specs/two-sum-human-inference-v2-2026-10-24.md)',
        `](${base}two-sum-hash-spec-v2-2026-10-24.md)`,
      )
      .replaceAll(
        '](memory-room-specs/two-sum-sorted-human-inference-v2-2026-10-24.md)',
        `](${base}two-sum-sorted-spec-v2-2026-10-24.md)`,
      )
      .replaceAll(
        '](memory-room-specs/three-sum-human-inference-v2-2026-10-24.md)',
        `](${base}three-sum-spec-v2-2026-10-24.md)`,
      ),
  );
};
if (check && !existingOutput) {
  console.log('Memory Language review gallery is absent from this checkout.');
  process.exit(0);
}
if (check && skipWithoutMemoryLanguage('Memory Language review check')) process.exit(0);
const targetDir = check ? existingOutput : output;
const expected = [
  ...documents.map(([, source, name]) => [
    join(targetDir, 'docs', name),
    privateDocument(source, name),
  ]),
  [
    join(targetDir, 'manifest', 'manifest-2026-10-24.json'),
    Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`),
  ],
];
for (const [dest, content] of expected) {
  if (check) {
    if (!readFileSync(dest).equals(content))
      throw new Error(`Stale private review artifact: ${dest}`);
  } else {
    mkdirSync(resolve(dest, '..'), { recursive: true });
    writeFileSync(dest, content);
  }
}
const actualAssets = new Set(readdirSync(join(targetDir, 'assets')));
for (const entry of manifest.gallery) {
  for (const version of entry.versions) {
    if (!actualAssets.has(version.file))
      throw new Error(`Missing private review art: ${version.file}`);
  }
}
console.log(
  `Memory Language review ${manifest.revision}: ${documents.length} documents, ${manifest.gallery.length} galleries verified.`,
);
