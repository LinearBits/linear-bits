import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { AD_LANDING_CRAWLERS, AI_CRAWLERS, crawlersByPurpose } from './crawlers';
import {
  NON_CRAWLABLE_REDIRECT_PREFIXES,
  buildRobotsTxt,
  deriveRedirectAllowPaths,
} from './robotsTxt';
import { CRAWLABLE_NOINDEX_PATHS, DISALLOWED_PREFIXES, SEO_ROUTES } from './routes';

const publicDir = join(__dirname, '..', '..', '..', 'public');
const committedRedirectMap = JSON.parse(
  readFileSync(join(publicDir, 'seo-redirects.json'), 'utf8'),
) as Record<string, string>;
const committedRedirects = Object.keys(committedRedirectMap);
const committedRobots = readFileSync(join(publicDir, 'robots.txt'), 'utf8');

function evalRobots(rules: string[], pathname: string): 'allow' | 'disallow' {
  let bestLen = -1;
  let bestAction: 'allow' | 'disallow' = 'allow';
  for (const line of rules) {
    const match = /^(allow|disallow):\s*(\S.*)$/i.exec(line);
    if (!match) continue;
    const action = match[1]!.toLowerCase() === 'allow' ? 'allow' : 'disallow';
    const prefix = match[2]!.trim();
    if (!pathname.startsWith(prefix)) continue;
    if (prefix.length > bestLen || (prefix.length === bestLen && action === 'allow')) {
      bestLen = prefix.length;
      bestAction = action;
    }
  }
  return bestAction;
}

const ORIGIN = 'https://linearpad.linearbits.com';
const robots = buildRobotsTxt(ORIGIN);

/** Split into groups the way a parser does: a blank line ends the current group. */
function groups(text: string): string[][] {
  return text
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line && !line.startsWith('#')),
    )
    .filter((block) => block.length > 0);
}

/** The rule lines belonging to the group that declares `userAgent`. */
function rulesFor(userAgent: string): string[] {
  const block = groups(robots).find((lines) =>
    lines.some((line) => line.toLowerCase() === `user-agent: ${userAgent.toLowerCase()}`),
  );
  return block?.filter((line) => !line.toLowerCase().startsWith('user-agent:')) ?? [];
}

describe('buildRobotsTxt', () => {
  it('points at the sitemap on the given origin', () => {
    expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });

  it('advertises llms.txt for LLM fetchers', () => {
    expect(robots).toContain(`${ORIGIN}/llms.txt`);
  });

  it('advertises llms-full.txt for LLM context', () => {
    expect(robots).toContain(`${ORIGIN}/llms-full.txt`);
  });

  it('never emits a blank line inside a group — that would truncate its rules', () => {
    // Every group must still carry at least one Allow/Disallow after the split.
    for (const block of groups(robots)) {
      const hasUserAgent = block.some((line) => line.toLowerCase().startsWith('user-agent:'));
      if (!hasUserAgent) continue;
      expect(block.some((line) => /^(allow|disallow):/i.test(line))).toBe(true);
    }
  });

  it('allows every answer engine to crawl', () => {
    for (const crawler of crawlersByPurpose('answer-engine')) {
      expect(rulesFor(crawler.userAgent)).toContain('Allow: /');
    }
  });

  it('repeats the private-prefix Disallows in the answer-engine group', () => {
    // A group inherits nothing from `*`, so an answer engine reading only its own
    // group would otherwise be free to crawl /admin, /profile and /manage/<token>.
    for (const crawler of crawlersByPurpose('answer-engine')) {
      const rules = rulesFor(crawler.userAgent);
      for (const { path } of DISALLOWED_PREFIXES) expect(rules).toContain(`Disallow: ${path}`);
    }
  });

  it('allows training crawlers on public pages while excluding private paths', () => {
    for (const crawler of crawlersByPurpose('training')) {
      const rules = rulesFor(crawler.userAgent);
      expect(rules).toContain('Allow: /');
      for (const { path } of DISALLOWED_PREFIXES) expect(rules).toContain(`Disallow: ${path}`);
    }
    expect(robots).toContain('User-agent: ClaudeBot');
  });

  it('keeps search and training crawler tokens separate', () => {
    const training = crawlersByPurpose('training').map((c) => c.userAgent);
    expect(training).not.toContain('Googlebot');
    expect(training).not.toContain('Bingbot');
    expect(training).not.toContain('Applebot');
  });

  it('lists each crawler token exactly once', () => {
    const tokens = AI_CRAWLERS.map((crawler) => crawler.userAgent.toLowerCase());
    expect(new Set(tokens).size).toBe(tokens.length);
  });

  it('re-allows indexable pages nested under a disallowed prefix', () => {
    const wildcard = rulesFor('*');
    const prefixes = DISALLOWED_PREFIXES.map((entry) => entry.path);
    const nested = SEO_ROUTES.filter((route) =>
      prefixes.some((prefix) => route.path.startsWith(`${prefix}/`)),
    );
    expect(nested.length).toBeGreaterThan(0);
    for (const route of nested) {
      expect(wildcard).toContain(`Allow: ${route.path}`);
      // The Allow is longer than the Disallow it overrides, so longest-match wins.
      const covering = prefixes.filter((prefix) => route.path.startsWith(`${prefix}/`));
      for (const prefix of covering) expect(route.path.length).toBeGreaterThan(prefix.length);
    }
  });

  it('lets crawlers fetch Studio only to consume its noindex response', () => {
    const wildcard = rulesFor('*');
    expect(CRAWLABLE_NOINDEX_PATHS).toContain('/learn/studio');
    expect(wildcard).toContain('Allow: /learn/studio');
    expect(wildcard).toContain('Disallow: /learn');
    expect(SEO_ROUTES.some((route) => route.path === '/learn/studio')).toBe(false);
  });

  it('auto-derives redirect Allow rules without widening private Disallows', () => {
    const generated = buildRobotsTxt('https://linearbits.com', {
      redirectPaths: committedRedirects,
    });
    expect(generated).toBe(committedRobots);

    const committedGroups = committedRobots
      .split(/\n{2,}/)
      .map((block) =>
        block
          .split('\n')
          .map((line) => line.trim())
          .filter((line) => line && !line.startsWith('#')),
      )
      .filter((block) => block.length > 0);
    const rulesForCommitted = (agent: string) => {
      const group = committedGroups.find((lines) =>
        lines.some((line) => line.toLowerCase() === `user-agent: ${agent.toLowerCase()}`),
      );
      return group?.filter((line) => !line.toLowerCase().startsWith('user-agent:')) ?? [];
    };

    const checkedAgents = [
      '*',
      ...crawlersByPurpose('answer-engine').map((c) => c.userAgent),
      ...crawlersByPurpose('training').map((c) => c.userAgent),
    ];
    for (const agent of checkedAgents) {
      const rules = rulesForCommitted(agent);
      for (const from of committedRedirects) {
        if (NON_CRAWLABLE_REDIRECT_PREFIXES.some((prefix) => from.startsWith(prefix))) {
          expect(evalRobots(rules, from), `${agent} ${from}`).toBe('disallow');
        } else {
          expect(evalRobots(rules, from), `${agent} ${from}`).toBe('allow');
        }
      }
      // Every explicit Disallow prefix must remain blocked for non-ad crawlers.
      for (const { path } of DISALLOWED_PREFIXES) {
        expect(evalRobots(rules, path), `${agent} ${path}`).toBe('disallow');
      }
    }

    const derived = deriveRedirectAllowPaths(
      ['/learn/studio/old-id', '/erp/secret', '/learn/old/a', '/learn/old/b'],
      [],
      ['/learn', '/learn/studio', '/erp'],
    );
    expect(derived).toEqual(['/learn/old', '/learn/studio/old-id']);

    const disallowed = new Set(DISALLOWED_PREFIXES.map((entry) => entry.path));
    for (const path of [
      '/store',
      '/dojo',
      '/company-prep',
      '/why-you-forget',
      '/spaced-repetition',
      '/anki-vs-memory-room',
      '/why-you-blank',
      '/vs-coding-drills',
    ]) {
      expect(disallowed.has(path), path).toBe(false);
    }
  });

  it('never sends a crawler from a 301 onto a page it may not fetch', () => {
    const wildcard = rulesFor('*');
    for (const [from, to] of Object.entries(committedRedirectMap)) {
      expect(evalRobots(wildcard, to), `${from} -> ${to}`).toBe('allow');
    }
  });

  it('301s every retired page that used to be in the sitemap instead of disallowing it', () => {
    expect(committedRedirectMap).toMatchObject({
      '/blindspot-test': '/learn/dojo/quiz',
      '/code-to-pattern': '/learn/memory',
      '/learn/memory/code-to-pattern': '/learn/memory',
      '/dojo/duel': '/learn/dojo/duel',
      '/company-prep': '/learn/plans',
    });
  });

  it('never disallows a top-level indexable route', () => {
    const disallowed = new Set(DISALLOWED_PREFIXES.map((entry) => entry.path));
    for (const route of SEO_ROUTES) {
      if (route.path === '/') continue;
      expect(disallowed.has(route.path)).toBe(false);
    }
  });

  it('lets crawlers fetch Learn’s landing at /home', () => {
    expect(rulesFor('*')).not.toContain('Disallow: /home');
  });

  it('keeps every ad destination fetchable by AdsBot', () => {
    // The pages a paid click lands on — /start and the room pages — are
    // Disallowed for search crawlers on purpose. A Disallow that also caught
    // AdsBot would fail the landing-page quality check on ads we are paying
    // for, so this group carries no exceptions at all.
    for (const crawler of AD_LANDING_CRAWLERS) {
      expect(rulesFor(crawler.userAgent)).toEqual(['Allow: /']);
    }
  });

  it('keeps the ad crawlers out of the AI policy, which they are not', () => {
    const ai = new Set(AI_CRAWLERS.map((crawler) => crawler.userAgent.toLowerCase()));
    for (const crawler of AD_LANDING_CRAWLERS) {
      expect(ai.has(crawler.userAgent.toLowerCase())).toBe(false);
    }
  });
});
