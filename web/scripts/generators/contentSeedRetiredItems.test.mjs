import test from 'node:test';
import assert from 'node:assert/strict';
import {
  retiredBuiltInItems,
  retiredItemsStatement,
  seededItemIds,
} from './contentSeedRetiredItems.mjs';

const seed = (ids, retired = []) =>
  [
    'insert into public.topics (id) values',
    "  ('not-an-item', 'x'),",
    'on conflict (id) do nothing;',
    'insert into public.items (id, course_id) values',
    ...ids.map(
      (id, i) => `  ('${id.replaceAll("'", "''")}', 'arrays')${i === ids.length - 1 ? '' : ','}`,
    ),
    'on conflict (id) do update set',
    "  ('also-not-an-item', 'x')",
    ...retiredItemsStatement(retired),
  ].join('\n');

test('reads the items a previous seed inserted and retired', () => {
  assert.deepEqual([...seededItemIds(seed(['two-sum', "it's"], ['old-lesson']))].sort(), [
    "it's",
    'old-lesson',
    'two-sum',
  ]);
});

test('an item that left the source is archived and stays retired', () => {
  const first = retiredBuiltInItems(seed(['two-sum', 'gone']), ['two-sum']);
  assert.deepEqual(first, ['gone']);
  const next = seed(['two-sum'], first);
  assert.deepEqual(retiredBuiltInItems(next, ['two-sum']), ['gone']);
  assert.deepEqual(retiredBuiltInItems(next, ['two-sum', 'gone']), []);
  assert.deepEqual(retiredBuiltInItems(next, ['two-sum'], ['gone']), []);
  const sql = retiredItemsStatement(first).join('\n');
  assert.match(sql, /set archived_at = coalesce\(archived_at, now\(\)\)/);
  assert.match(sql, /extension_pack_id is null/);
  assert.doesNotMatch(sql, /delete/i);
});

test('nothing to retire emits nothing', () => {
  assert.deepEqual(retiredBuiltInItems('', ['two-sum']), []);
  assert.deepEqual(retiredItemsStatement([]), []);
});
