import { hasOwn } from '@/lib/runtime/hasOwn';
import { SOURCE_TO_GROUP } from './courseGrouping';
import { canonicalItemId } from '@/lib/content/itemAliases';
import type { CourseDef, ItemDef, TopicDef } from './types';

/** Imported category key → curated course id, derived from the lib- source routing. */
const MERGE_MAP: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(SOURCE_TO_GROUP)
    .filter(([source]) => source.startsWith('lib-'))
    .map(([source, group]) => [source.replace(/^lib-/, ''), group]),
);

const REFERENCE_TOPIC_TITLE = 'Reference problems';

function normalizeId(id: string): string {
  return id.trim().toLowerCase();
}

function cloneTopic(topic: TopicDef): TopicDef {
  return {
    id: topic.id,
    title: topic.title,
    items: topic.items.map((item) => ({ ...item })),
    ...(topic.summary ? { summary: topic.summary } : {}),
  };
}

function uniqueItems(items: readonly ItemDef[]): ItemDef[] {
  const seen = new Set<string>();
  const out: ItemDef[] = [];
  for (const item of items) {
    const id = normalizeId(item.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({ ...item, id });
  }
  return out;
}

/** Merge imported library topics into matching curated courses (buildCatalog owns ordering). */
export function mergeCourses(
  curated: readonly CourseDef[],
  imported: readonly CourseDef[],
): CourseDef[] {
  const byId = new Map<string, CourseDef>(
    curated.map((c) => [
      c.id,
      {
        id: c.id,
        ...(c.courseGroupId ? { courseGroupId: c.courseGroupId } : {}),
        title: c.title,
        topics: c.topics.map(cloneTopic),
        ...(c.summary ? { summary: c.summary } : {}),
        ...(c.icon ? { icon: c.icon } : {}),
      },
    ]),
  );

  // Every item id already present across the whole catalog. Imported ids must be
  // unique against this FULL set — not just the reference topic they land in — or an
  // imported id that collides with a curated item in a *different* topic slips through
  // and becomes a duplicate catalog id.
  const usedIds = new Set<string>();
  for (const course of byId.values()) {
    for (const topic of course.topics) {
      for (const item of topic.items) usedIds.add(normalizeId(item.id));
    }
  }

  for (const lib of imported) {
    const category = normalizeId(lib.id).replace(/^lib-/, '');
    const targetId = hasOwn(MERGE_MAP, category) ? MERGE_MAP[category] : undefined;
    if (!targetId) continue;

    const target = byId.get(targetId);
    if (!target) continue;

    // Merge imported items into one flat reference topic instead of difficulty buckets.
    const usedPluginIds = new Set(
      target.topics
        .flatMap((t) => t.items)
        .map((item) => item.pluginId)
        .filter((id): id is string => Boolean(id)),
    );
    const importedItems: ItemDef[] = [];
    for (const item of uniqueItems(lib.topics.flatMap((t) => t.items))) {
      // uniqueItems has already normalized the id and de-duped within this list.
      if (usedIds.has(item.id)) continue; // collides with an existing catalog id
      // A legacy imported twin (`imp-26-subsets`) of a curated item that lives in
      // another course escapes the per-target plugin dedupe below.
      if (usedIds.has(normalizeId(canonicalItemId(item.id)))) continue;
      if (item.pluginId && usedPluginIds.has(item.pluginId)) continue; // dup plugin ref
      importedItems.push({
        ...item,
        curriculumRole: 'reference',
        requiredForCompletion: false,
      });
      usedIds.add(item.id); // reserve so a later import source can't re-add it
      if (item.pluginId) usedPluginIds.add(item.pluginId);
    }
    if (importedItems.length === 0) continue;

    const refTopicId = `${targetId}-reference`;
    const existing = target.topics.find((t) => t.id === refTopicId);
    if (existing) {
      // importedItems were already checked against every catalog id; re-running
      // uniqueItems here would also lowercase the curated ids already in the topic.
      existing.items = [...existing.items, ...importedItems];
      existing.summary = `${existing.items.length} imported reference solutions`;
    } else {
      const refTopic: TopicDef = {
        id: refTopicId,
        title: REFERENCE_TOPIC_TITLE,
        summary: `${importedItems.length} imported reference solutions`,
        items: importedItems,
      };
      target.topics.push(refTopic);
    }
  }

  return [...byId.values()];
}
