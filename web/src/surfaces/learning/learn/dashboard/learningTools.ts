import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import type { ProgressData } from '@/store/persistence';

function isDrillable(item: Item): boolean {
  return Boolean(
    item.pluginId && item.requiredForCompletion !== false && item.curriculumRole !== 'reference',
  );
}

function daySeed(now: Date): number {
  const key = `${now.getUTCFullYear()}-${now.getUTCMonth() + 1}-${now.getUTCDate()}`;
  return Array.from(key).reduce((seed, character) => (seed * 31 + character.charCodeAt(0)) | 0, 17);
}

function itemForId(catalog: Catalog, id: string): Item | undefined {
  const item = catalog.getItem(id);
  return item && isDrillable(item) ? item : undefined;
}

export function selectDailyChallenge(
  catalog: Catalog,
  progress: ProgressData,
  now = new Date(),
  options: { isPracticeBlocked?: (id: string) => boolean; dailyItemId?: string } = {},
): Item | undefined {
  // The pool only offers problems the viewer can actually WORK: the daily is a
  // drill ("solve today's challenge"), and a problem you may only read is not
  // one.
  const isBlocked = options.isPracticeBlocked ?? (() => false);
  const drillable = catalog.items.filter((item) => isDrillable(item) && !isBlocked(item.id));
  const unfinished = drillable.filter((item) => !progress.stats?.[item.id]?.mastered);
  const dailyPool = unfinished.length ? unfinished : drillable;
  const localDaily = dailyPool.length
    ? dailyPool[Math.abs(daySeed(now)) % dailyPool.length]
    : undefined;
  // A shared daily is the whole point of the server pick, so it wins — but only
  // when this viewer can actually attempt it. An unknown or practice-gated id
  // falls back to the deterministic local pick rather than handing out a
  // challenge the viewer cannot answer.
  const serverDaily = options.dailyItemId
    ? isBlocked(options.dailyItemId)
      ? undefined
      : itemForId(catalog, options.dailyItemId)
    : undefined;
  return serverDaily ?? localDaily;
}
