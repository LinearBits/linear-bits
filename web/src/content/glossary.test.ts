import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GLOSSARY, glossaryTermsForTags } from './glossary';
import { getTag } from './tags';

/** Tag ids the live catalog can assign: the seed's `public.tags` rows. */
function seededTagIds(): Set<string> {
  const seed = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), '../../../backend/db/seeds/content_seed.sql'),
    'utf8',
  );
  const block = seed.split('insert into public.tags (id, label) values')[1]?.split(';')[0] ?? '';
  return new Set([...block.matchAll(/\(\s*'([a-z0-9-]+)'/g)].map((match) => match[1]!));
}

describe('GLOSSARY', () => {
  it('tags terms only with ids a problem can actually carry', () => {
    const seeded = seededTagIds();
    expect(seeded.size).toBeGreaterThan(20);
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(25);
    const stray = GLOSSARY.flatMap((term) =>
      (term.tags ?? []).filter((tag) => !seeded.has(tag)).map((tag) => `${term.term}: ${tag}`),
    );
    expect(stray).toEqual([]);
  });

  it('filters terms matching problem tag sets via glossaryTermsForTags', () => {
    const matches = glossaryTermsForTags(['union-find', 'window-functions']);
    expect(matches.map((m) => m.term)).toEqual(
      expect.arrayContaining([
        'Path compression & union by rank',
        'Window frame (OVER / PARTITION BY)',
      ]),
    );
    expect(glossaryTermsForTags([])).toEqual([]);
  });
});

describe('getTag', () => {
  it('ignores inherited Object keys', () => {
    expect(getTag('constructor')).toEqual({
      id: 'constructor',
      label: 'Constructor',
      kind: 'meta',
    });
  });
});
