/** @vitest-environment happy-dom */

import type { ComponentType } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { seoRoute, type SeoRouteKey } from '@/lib/seo/routes';
import { BlindspotQuiz } from '@/surfaces/learning/tools/BlindspotQuiz';
import { CompanyPortalPage } from '@/surfaces/marketing/company/CompanyPortalPage';
import { BigOTransitAtlasPage } from '@/surfaces/marketing/atlas/BigOTransitAtlasPage';
import { DojoDuelArena } from '@/surfaces/learning/dojo/duel/DojoDuelArena';
import { StreakBadgePage } from '@/surfaces/learning/tools/StreakBadgePage';
import { WhyYouBlankPage } from '@/surfaces/marketing/editorial/WhyYouBlankPage';
import { CodeToPatternTool } from '@/surfaces/learning/tools/CodeToPatternTool';
import { DiscordIntegrationPage } from '@/surfaces/platform/integrations/DiscordIntegrationPage';
import { MemoryHouseShowcasePage } from '@/surfaces/marketing/showcase/MemoryHouseShowcasePage';
import { CompareCodingDrillsPage } from '@/surfaces/marketing/marketing/CompareCodingDrillsPage';

/**
 * These pages are sitemap rows prerendered as indexable. Their head has to say
 * so after hydration too: `useDocumentTitle` writes `noindex,nofollow`, which a
 * rendering crawler reads over the shell's tags, and a page that set nothing
 * kept the previous page's title after an in-app hop from the footer.
 */
const PAGES: readonly [SeoRouteKey, ComponentType][] = [
  ['blindspot-test', BlindspotQuiz],
  ['company-prep', CompanyPortalPage],
  ['big-o-atlas', BigOTransitAtlasPage],
  ['dojo-duel', DojoDuelArena],
  ['streak-badge', StreakBadgePage],
  ['why-you-blank', WhyYouBlankPage],
  ['code-to-pattern', CodeToPatternTool],
  ['discord-bot', DiscordIntegrationPage],
  ['showcase', MemoryHouseShowcasePage],
  ['vs-coding-drills', CompareCodingDrillsPage],
];

afterEach(cleanup);

describe('public marketing page heads', () => {
  it.each(PAGES)('%s keeps its indexable SEO row after mount', (key, Page) => {
    document.title = 'Previous page · LinearBits';
    render(<Page />);
    expect(document.title).toBe(seoRoute(key).title);
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe(
      'index,follow',
    );
  });
});
