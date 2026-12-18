import { describe, expect, it } from 'vitest';
import { authoringCatalog, learnerCatalog } from '@/plugins/authoringCatalog.testSupport';
import { seoRoute } from '@/lib/seo';
import {
  buildPublicStatementSeo,
  publicProblemPath,
  publicProblemRedirects,
} from '@/surfaces/learning/learn/public-problems/publicProblemsSeo';
import { SAME_PROBLEM_TWINS, primaryTwinOf } from '@/lib/content/catalogTwins';
import {
  LEGACY_ITEM_ALIASES,
  RETIRED_TWIN_ALIASES,
  canonicalItemId,
  problemContentIdForItem,
} from '@/lib/content/itemAliases';

const titleOf = (id: string) => authoringCatalog.items.find((item) => item.id === id)?.title;

describe('merged same-problem twins', () => {
  it('pairs authored problems that share one title', () => {
    for (const { primary, twins } of SAME_PROBLEM_TWINS) {
      expect(titleOf(primary), primary).toBeTruthy();
      for (const twin of twins) expect(titleOf(twin), twin).toBe(titleOf(primary));
    }
  });

  it('never makes a primary someone else’s twin, or a twin of another alias', () => {
    for (const { primary } of SAME_PROBLEM_TWINS) {
      expect(primaryTwinOf(primary)).toBeUndefined();
      expect(canonicalItemId(primary), primary).toBe(primary);
    }
  });

  it('aliases every retired twin to its primary', () => {
    const pairs = SAME_PROBLEM_TWINS.flatMap(({ primary, twins }) =>
      twins.map((twin) => [twin, primary] as const),
    );
    expect(pairs).toHaveLength(18);
    expect(Object.entries(RETIRED_TWIN_ALIASES)).toEqual(pairs);
    for (const [twin, primary] of pairs) {
      expect(LEGACY_ITEM_ALIASES[twin], twin).toBe(primary);
      expect(canonicalItemId(twin), twin).toBe(primary);
    }
  });

  it('opens the primary for a retired twin, which no learner catalog lists', () => {
    for (const [twin, primary] of Object.entries(RETIRED_TWIN_ALIASES)) {
      expect(
        learnerCatalog.items.some((item) => item.id === twin),
        twin,
      ).toBe(false);
      expect(learnerCatalog.getItem(twin)?.id, twin).toBe(primary);
      expect(learnerCatalog.breadcrumb(twin).item?.id, twin).toBe(primary);
    }
  });

  it('keeps each primary on its own problem content, never the twin’s', () => {
    for (const [twin, primary] of Object.entries(RETIRED_TWIN_ALIASES)) {
      const item = learnerCatalog.getItem(primary)!;
      expect(problemContentIdForItem({ id: primary }), primary).toBe(item.pluginId);
      expect(problemContentIdForItem({ id: primary }), primary).not.toBe(twin);
    }
  });

  it('moves a retired twin’s old public URL to its primary’s page', () => {
    const redirects = publicProblemRedirects();
    for (const [twin, primary] of Object.entries(RETIRED_TWIN_ALIASES)) {
      expect(redirects[`/learn/problems/${twin}`], twin).toBe(publicProblemPath(primary));
    }
  });

  it('canonicalises a secondary twin’s statement page to its primary', () => {
    const seo = buildPublicStatementSeo({
      origin: 'https://linearbits.com',
      route: { ...seoRoute('learn-memory'), path: '/learn/problems' },
      statement: {
        itemId: 'prep-trees-print-side-view',
        title: 'Binary Tree Right Side View',
        statement: 'Return the values visible from the right side of a binary tree.',
      } as Parameters<typeof buildPublicStatementSeo>[0]['statement'],
    });
    expect(seo.path).toBe('/learn/problems/prep-trees-binary-tree-right-side-view');
  });
});
