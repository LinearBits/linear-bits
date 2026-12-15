import { defineRoute } from '@linearbits/sdk';
import { prefetchPatternVersePage } from '@/shell/prefetchRouteChunks';
import { CITY_CAST_PROMISE, pageTitle } from '@/lib/seo/site';

/**
 * The BigO City cast. Public, and allowed back in under the disallowed `/learn` prefix, so the
 * `pattern_verse` flag it is gated on must stay on: `routes.seoFlags.test.ts` fails when the
 * advertised surface and this gate disagree.
 */
export default defineRoute({
  id: 'pattern-verse',
  path: '/learn/pattern-verse',
  label: 'BigO City cast',
  title: 'City cast — BigO City',
  load: () => prefetchPatternVersePage().then((m) => ({ default: m.PatternVersePage })),
  flags: { keys: ['pattern_verse'], feature: 'BigO City' },
  core: 'pattern-verse',
  analytics: 'pattern_verse',
  chrome: { sidebar: 'immersive' },
  nav: { navigators: { enterPatternVerse: '' } },
  seo: {
    index: {
      key: 'learn-pattern-verse',
      title: pageTitle('City cast'),
      description: CITY_CAST_PROMISE,
      summary: `City cast: ${CITY_CAST_PROMISE}`,
      changefreq: 'monthly',
      priority: 0.7,
      section: 'learn',
    },
  },
  prefetch: { boot: 'pattern-verse' },
});
