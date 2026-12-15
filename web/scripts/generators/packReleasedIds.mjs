// The released-ID ledger (backend/packs/released-ids.json) records every
// course, lesson, problem and checkpoint ID a committed pack catalog has
// published. Learner progress, enrollments and credentials are keyed by those
// IDs, so the ledger only grows: an ID may leave its pack only under a
// `rename-items` migration naming the lesson or checkpoint that replaced it.
// Removing a whole pack (its dependency, then the catalog) stays allowed; the
// API archives its rows and keeps learner progress.

export const RELEASED_KINDS = ['courses', 'lessons', 'problems', 'checkpoints'];
const RENAMABLE = new Set(['lessons', 'checkpoints']);
const singular = {
  courses: 'course',
  lessons: 'lesson',
  problems: 'problem',
  checkpoints: 'checkpoint',
};

/** The IDs each pack publishes, by kind. */
export function catalogIds(packs) {
  const out = new Map();
  for (const pack of packs ?? []) {
    const ids = Object.fromEntries(RELEASED_KINDS.map((kind) => [kind, new Set()]));
    for (const course of pack.courses ?? []) {
      ids.courses.add(course.id);
      for (const topic of course.topics ?? []) {
        for (const kind of ['lessons', 'problems', 'checkpoints']) {
          for (const item of topic[kind] ?? []) ids[kind].add(item.id);
        }
      }
    }
    out.set(pack.id, ids);
  }
  return out;
}

/** `ledger` with every ID `packs` publishes added, sorted for a stable diff. */
export function releasedIdLedger(ledger, packs) {
  const merged = new Map(
    Object.entries(ledger?.packs ?? {}).map(([packId, ids]) => [
      packId,
      Object.fromEntries(RELEASED_KINDS.map((kind) => [kind, new Set(ids[kind] ?? [])])),
    ]),
  );
  for (const [packId, ids] of catalogIds(packs)) {
    const entry =
      merged.get(packId) ?? Object.fromEntries(RELEASED_KINDS.map((kind) => [kind, new Set()]));
    for (const kind of RELEASED_KINDS) for (const id of ids[kind]) entry[kind].add(id);
    merged.set(packId, entry);
  }
  const sortedPacks = [...merged.keys()].sort();
  return {
    schema: 1,
    packs: Object.fromEntries(
      sortedPacks.map((packId) => [
        packId,
        Object.fromEntries(
          RELEASED_KINDS.map((kind) => [kind, [...merged.get(packId)[kind]].sort()]),
        ),
      ]),
    ),
  };
}

/**
 * Released IDs that `packs` no longer publish without a migration, as messages.
 * Packs absent from `packs` altogether were uninstalled and are not checked.
 */
export function releasedIdProblems(ledger, packs) {
  const current = catalogIds(packs);
  const problems = [];
  for (const pack of packs ?? []) {
    const released = ledger?.packs?.[pack.id];
    if (!released) continue;
    const ids = current.get(pack.id);
    const published = (id) => RELEASED_KINDS.find((kind) => ids[kind].has(id));
    const renamed = new Map(
      (pack.migrations ?? [])
        .filter(({ kind }) => kind === 'rename-items')
        .flatMap(({ items }) => items.map(({ from, to }) => [from, to])),
    );
    for (const kind of RELEASED_KINDS) {
      for (const id of released[kind] ?? []) {
        if (ids[kind].has(id)) continue;
        const to = renamed.get(id);
        if (RENAMABLE.has(kind) && to && RENAMABLE.has(published(to))) continue;
        const moved = published(id);
        problems.push(
          moved
            ? `${pack.id}: released ${singular[kind]} ${id} is now a ${singular[moved]}; give the new one its own ID`
            : RENAMABLE.has(kind)
              ? `${pack.id}: released ${singular[kind]} ${id} is gone; keep it, or add a rename-items migration mapping it to its replacement`
              : `${pack.id}: released ${singular[kind]} ${id} is gone; ${singular[kind]} IDs are permanent`,
        );
      }
    }
  }
  return problems;
}
