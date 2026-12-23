import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { isMemoryLanguagePath, withoutMemoryLanguageUrls } from './memoryLanguageSitemap.mjs';

const sitemap = readFileSync(new URL('../../public/sitemap.xml', import.meta.url), 'utf8');
const locs = (xml) =>
  [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => new URL(match[1]).pathname);

test('owns the Memory hub, grammar chapters, and Memory House, not Recall or look-alike paths', () => {
  assert.equal(isMemoryLanguagePath('/learn/memory'), true);
  assert.equal(isMemoryLanguagePath('/learn/memory/grammar/keepers-and-first-signs'), true);
  assert.equal(isMemoryLanguagePath('/learn/memory/rooms'), true);
  assert.equal(isMemoryLanguagePath('/learn/memory/worlds/big-o-city'), true);
  assert.equal(isMemoryLanguagePath('/learn/memory/worlds/algorithms-house'), false);
  assert.equal(isMemoryLanguagePath('/learn/memory/worlds'), false);
  assert.equal(isMemoryLanguagePath('/learn/memory-language'), true);
  assert.equal(isMemoryLanguagePath('/learn/memory-language/chapter-1'), true);
  assert.equal(isMemoryLanguagePath('/learn/memory-rooms'), true);
  assert.equal(isMemoryLanguagePath('/learn/memory/recall'), false);
  assert.equal(isMemoryLanguagePath('/learn/memory-alphabet'), false);
  assert.equal(isMemoryLanguagePath('/learn/memory-languages'), false);
});

test('a detached sitemap keeps every other row, intact and well formed', () => {
  const detached = withoutMemoryLanguageUrls(sitemap);
  const before = locs(sitemap);
  const after = locs(detached);
  assert.ok(before.some(isMemoryLanguagePath));
  assert.deepEqual(
    after,
    before.filter((path) => !isMemoryLanguagePath(path)),
  );
  assert.equal((detached.match(/<url>/g) ?? []).length, (detached.match(/<\/url>/g) ?? []).length);
  assert.match(detached, /<\/urlset>\s*$/);
});
