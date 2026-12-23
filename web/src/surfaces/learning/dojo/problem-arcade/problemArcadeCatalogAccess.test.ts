import { afterEach, describe, expect, it } from 'vitest';
import { problemContentIdForItem, type Catalog } from '@/content/catalog';
import { getLiveCatalog, resetLiveCatalogForTests, setLiveCatalog } from '@/content/catalogStore';
import { hasProblemArcadeGame } from '@/content/dojo/problem-arcade/problemArcadeCatalog';
import { staticCatalog } from '@/content/staticCatalog';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { catalogItemForProblemArcade } from './problemArcadeCatalogAccess';

const owner = staticCatalog.items.find(
  (item) => item.kind === 'problem' && hasProblemArcadeGame(problemContentIdForItem(item)),
)!;
const pluginId = problemContentIdForItem(owner);

describe('problem arcade catalog access', () => {
  const runtime = createTestRuntime();
  afterEach(() => resetLiveCatalogForTests(runtime));

  it('scans a catalog once and keeps the canonical item per plugin', () => {
    const reference = { ...owner, id: `${owner.id}-ref`, curriculumRole: 'reference' };
    let scans = 0;
    const catalog = {
      get items() {
        scans += 1;
        return [reference, owner];
      },
    } as unknown as Catalog;

    const first = catalogItemForProblemArcade(catalog, ` ${pluginId.toUpperCase()} `);
    expect(first).toBe(owner);
    expect(catalogItemForProblemArcade(catalog, pluginId)).toBe(first);
    expect(catalogItemForProblemArcade(catalog, 'no-such-problem')).toBeUndefined();
    expect(catalogItemForProblemArcade(catalog, '  ')).toBeUndefined();
    expect(scans).toBe(1);
  });

  it('rejects problems without an arcade game', () => {
    const extra = { ...owner, id: 'future-api-problem', pluginId: 'future-api-problem' };
    const catalog = { items: [owner, extra] } as Catalog;
    expect(catalogItemForProblemArcade(catalog, 'future-api-problem')).toBeUndefined();
  });

  it('resolves the new item object after a catalog swap that reuses ids', () => {
    const thin = { items: [owner] } as Catalog;
    const liveItem = { ...owner };
    const live = { items: [liveItem] } as Catalog;

    expect(catalogItemForProblemArcade(thin, pluginId)).toBe(owner);
    expect(catalogItemForProblemArcade(live, pluginId)).toBe(liveItem);
  });

  it('rebuilds when the runtime live catalog swaps', () => {
    resetLiveCatalogForTests(runtime);
    expect(catalogItemForProblemArcade(getLiveCatalog(runtime), pluginId)).toBeUndefined();
    setLiveCatalog({ items: [owner] } as Catalog, 'api', runtime);
    expect(catalogItemForProblemArcade(getLiveCatalog(runtime), pluginId)).toBe(owner);
  });
});
