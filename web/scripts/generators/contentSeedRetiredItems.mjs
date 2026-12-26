// Built-in items the content seed shipped before but whose source is gone.
// The committed seed is the ledger: its `learn.items` rows plus the IDs it
// already retired. Retired items are archived, never deleted, so learner
// progress keeps pointing at a real row.

const RETIRED_MARKER = '-- retired-built-in-items: ';
const ITEM_ROW = /^ {2}\('((?:[^']|'')*)', /;

/** Item IDs a previously generated seed inserted or retired. */
export function seededItemIds(previousSql) {
  const ids = new Set();
  let inItems = false;
  for (const line of (previousSql ?? '').split('\n')) {
    if (line.startsWith(RETIRED_MARKER)) {
      for (const id of JSON.parse(line.slice(RETIRED_MARKER.length))) ids.add(id);
      continue;
    }
    if (
      line.startsWith('insert into learn.items (') ||
      line.startsWith('insert into public.items (')
    ) {
      inItems = true;
      continue;
    }
    if (!inItems) continue;
    if (line.startsWith('on conflict')) {
      inItems = false;
      continue;
    }
    const match = ITEM_ROW.exec(line);
    if (match) ids.add(match[1].replaceAll("''", "'"));
  }
  return ids;
}

/** Previously seeded IDs no longer in `currentIds`, excluding `alreadyRetired`. */
export function retiredBuiltInItems(previousSql, currentIds, alreadyRetired = []) {
  const current = new Set(currentIds);
  const skip = new Set(alreadyRetired);
  return [...seededItemIds(previousSql)].filter((id) => !current.has(id) && !skip.has(id)).sort();
}

/** SQL archiving `ids`, carrying them forward for the next generation. */
export function retiredItemsStatement(ids) {
  if (!ids.length) return [];
  const list = ids.map((id) => `'${id.replaceAll("'", "''")}'`).join(', ');
  return [
    `${RETIRED_MARKER}${JSON.stringify(ids)}`,
    `update learn.items as items
set archived_at = coalesce(archived_at, now()),
    published_at = null
where items.extension_pack_id is null
  and items.id = any(array[${list}]::text[])
  and (items.archived_at is null or items.published_at is not null);`,
    '',
  ];
}
