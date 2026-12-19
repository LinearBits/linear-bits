import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { BILLING_INTERVALS, type BillingInterval } from '@linearbits/shared/billing/types';
import { replayCmsPages } from '@/lib/seo/cmsPagesFromMigrations';
import { ROUTE_LIST } from '@/lib/seo/routes';
import { pageTitle } from '@/lib/seo/site';
import { contentSecurityPolicy } from '../../../../scripts/productionServer.mjs';

/**
 * Legal parity: what the policies promise against what the product does.
 *
 * The policy bodies live in SQL (backend/db/migrations), the plans in the billing
 * catalog, and the third parties in the production CSP — three places with no
 * type system between them. The 2026-11 audit found a Refund Policy for a
 * lifetime plan nobody sold and a Sub-processors page missing the analytics
 * vendor the CSP loads. These checks read each page's latest full text and
 * fail when a plan cycle or a CSP host has no matching policy wording.
 */

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(HERE, '../../../../..');
const MIGRATIONS_DIR = join(REPO_ROOT, 'backend/db/migrations');

type SeededPage = {
  file: string;
  slug: string;
  title: string;
  summary: string;
  plugins: string[];
  text: string;
};

/**
 * Each page as the migrations leave it — inserts, `do update` overwrites and
 * in-place UPDATEs alike, through the same replay that builds the crawler
 * shells, so a later UPDATE cannot change a policy without this test seeing it.
 */
function latestPages(): Map<string, SeededPage> {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS_DIR, name), 'utf8') }));
  const pages = new Map<string, SeededPage>();
  for (const [slug, row] of replayCmsPages(files)) {
    pages.set(slug, {
      file: row.source,
      slug,
      title: row.title,
      summary: row.summary,
      plugins: row.root.map((block) => block.pluginId),
      text: row.root
        .map((block) => block.data.body)
        .filter((body): body is string => typeof body === 'string')
        .join('\n\n'),
    });
  }
  return pages;
}

const PAGES = latestPages();

function page(slug: string): SeededPage {
  const found = PAGES.get(slug);
  if (!found) throw new Error(`no migration seeds the '${slug}' page`);
  return found;
}

/** How the policies name each cycle; a new cycle fails to compile until it has one. */
const CYCLE_WORD: Record<BillingInterval, string> = {
  week: 'weekly',
  month: 'monthly',
  year: 'yearly',
};

/**
 * Every third-party host the production CSP may load, mapped to the name the
 * Sub-processors page uses for its provider. A host missing here fails the
 * test: add the provider to the page (migration) and then to this map.
 */
const CSP_PROVIDERS: Record<string, string> = {
  'stripe.com': 'Stripe',
  'stripe.network': 'Stripe',
  'up.railway.app': 'Railway',
  'cloudflareinsights.com': 'Cloudflare',
  'sentry.io': 'Sentry',
  'posthog.com': 'PostHog',
  'googletagmanager.com': 'Google',
  'google-analytics.com': 'Google',
  'google.com': 'Google',
  'doubleclick.net': 'Google',
  'googleadservices.com': 'Google',
  'googlesyndication.com': 'Google',
  'googleapis.com': 'Google',
  'gstatic.com': 'Google',
  'youtube.com': 'YouTube',
  'youtube-nocookie.com': 'YouTube',
  'vimeo.com': 'Vimeo',
  'twitch.tv': 'Twitch',
  'codepen.io': 'CodePen',
  'imgur.com': 'Imgur',
  'gfycat.com': 'Gfycat',
  'coub.com': 'Coub',
  'vine.co': 'Vine',
  'instagram.com': 'Instagram',
  'twitter.com': 'X (Twitter)',
  'x.com': 'X (Twitter)',
  'pinterest.com': 'Pinterest',
  'facebook.com': 'Facebook',
  'aparat.com': 'Aparat',
  'api.github.com': 'GitHub',
};

/** The deployed hub's origins, as .railway/VARIABLES.md and DEPLOYMENT.md describe them. */
const PRODUCTION_ENV = {
  NODE_ENV: 'production',
  VITE_API_SERVER_URL: 'https://linearbits.com',
  VITE_CLIENT_ERROR_ENDPOINT: 'https://linearbits.com/api/client-errors',
  VITE_HOCUSPOCUS_URL: 'wss://linear-pad-hocuspocus-production.up.railway.app',
  VITE_SENTRY_DSN: 'https://public@o0.ingest.us.sentry.io/1',
  VITE_POSTHOG_HOST: 'https://us.i.posthog.com',
  VITE_POSTHOG_ASSET_HOST: 'https://us-assets.i.posthog.com',
  VITE_BIG_O_CITY_ORIGIN: 'https://city.linearbits.com',
};

function cspHosts(policy: string): string[] {
  const hosts = new Set<string>();
  for (const token of policy.split(/[;\s]+/)) {
    const host = /^[a-z]+:\/\/(?:\*\.)?([^/:]+)/i.exec(token)?.[1]?.toLowerCase();
    if (host) hosts.add(host);
  }
  return [...hosts].sort();
}

function isFirstParty(host: string): boolean {
  return host === 'linearbits.com' || host.endsWith('.linearbits.com');
}

function providerFor(host: string): string | undefined {
  const suffix = Object.keys(CSP_PROVIDERS)
    .filter((domain) => host === domain || host.endsWith(`.${domain}`))
    .sort((a, b) => b.length - a.length)[0];
  return suffix ? CSP_PROVIDERS[suffix] : undefined;
}

/** Named in both Privacy (section 3) and Sub-processors. */
const PROCESSORS = [
  'Stripe',
  'Railway',
  'Linode',
  'Cloudflare',
  'Resend',
  'Sentry',
  'PostHog',
  'Google',
  'GitHub',
  'Twilio',
  'OpenAI',
];

describe('legal parity', () => {
  it('reads the latest full text of every policy page', () => {
    for (const slug of ['terms', 'privacy', 'refunds', 'cookies', 'help', 'subprocessors']) {
      expect(page(slug).text.length, slug).toBeGreaterThan(200);
    }
  });

  it('sells exactly the cycles the backend accepts', () => {
    const goSource = readFileSync(
      join(REPO_ROOT, 'backend/internal/domains/commerce/billing/stripe_pricing.go'),
      'utf8',
    );
    const goIntervals = [...goSource.matchAll(/^\s*Interval[A-Z]\w*\s*=\s*"([a-z]+)"/gm)].map(
      (m) => m[1],
    );
    expect([...goIntervals].sort()).toEqual([...BILLING_INTERVALS].sort());
  });

  it.each(['refunds', 'terms'])('the %s page covers every billing cycle sold', (slug) => {
    const text = page(slug).text.toLowerCase();
    for (const interval of BILLING_INTERVALS) {
      expect(text, `${slug} never mentions the ${CYCLE_WORD[interval]} plan`).toMatch(
        new RegExp(`\\b${CYCLE_WORD[interval]}\\b`),
      );
    }
  });

  it.each(['refunds', 'terms', 'help'])('the %s page offers no lifetime plan', (slug) => {
    expect(page(slug).text).not.toMatch(/lifetime/i);
  });

  it('sets Illinois law for disputes and keeps mandatory consumer protections', () => {
    const terms = page('terms').text;
    expect(terms).toMatch(/Governing law and disputes/);
    expect(terms).toMatch(/laws of the State of Illinois/);
    expect(terms).toMatch(/mandatory consumer laws/);
  });

  it('names a provider on the Sub-processors page for every third-party CSP host', () => {
    const subprocessors = page('subprocessors').text;
    const thirdParty = cspHosts(contentSecurityPolicy(PRODUCTION_ENV)).filter(
      (host) => !isFirstParty(host),
    );
    expect(thirdParty.length).toBeGreaterThan(10);
    const unmapped = thirdParty.filter((host) => !providerFor(host));
    expect(unmapped, 'CSP hosts with no provider in CSP_PROVIDERS').toEqual([]);
    const unnamed = thirdParty.filter((host) => !subprocessors.includes(providerFor(host)!));
    expect(unnamed, 'CSP hosts whose provider the Sub-processors page omits').toEqual([]);
  });

  it('lists the same processors in Privacy and Sub-processors', () => {
    const privacy = page('privacy').text;
    const subprocessors = page('subprocessors').text;
    for (const name of PROCESSORS) {
      expect(privacy, `Privacy omits ${name}`).toContain(name);
      expect(subprocessors, `Sub-processors omits ${name}`).toContain(name);
    }
    expect(privacy).not.toMatch(/our AI provider/i);
    // The app self-hosts its typefaces; Google Fonts receives no learner request.
    expect(privacy).not.toContain('Google Fonts');
    expect(subprocessors).not.toContain('Google Fonts');
  });

  it('names the product and the entity, never the retired brand', () => {
    for (const seeded of PAGES.values()) {
      if (
        !['terms', 'privacy', 'refunds', 'cookies', 'help', 'subprocessors'].includes(seeded.slug)
      )
        continue;
      expect(seeded.text, seeded.slug).not.toContain('Linear Learn');
      expect(seeded.text, seeded.slug).not.toMatch(/Linear Bits(?! LLC)/);
    }
    expect(page('subprocessors').text).toContain('LinearBits');
  });

  it('discloses the Google Ads conversion linker the consent bootstrap allows', () => {
    const cookies = page('cookies').text;
    expect(cookies).toContain('_gcl_ls');
    expect(cookies).toMatch(/Google Ads/);
    expect(cookies).not.toMatch(/do not run advertising/i);
    expect(cookies).not.toMatch(/container is not loaded at all/i);
  });

  it('describes the trials checkout can start, promo codes included', () => {
    // Operator promo codes (billing.promo_codes, admin/growth_promo.go) can
    // carry a trial on any cycle, weekly included, and for returning customers.
    const promoIntervals = readFileSync(
      join(REPO_ROOT, 'backend/internal/domains/admin/admin/growth_promo.go'),
      'utf8',
    );
    expect(promoIntervals).toMatch(/promoIntervals\s*=\s*\[\]string\{[^}]*"week"/);
    const terms = page('terms').text;
    expect(terms).toMatch(/promotional code can also start a free trial/i);
    expect(terms).not.toMatch(/weekly plan has no free trial\./i);
  });

  it('says Tag Manager loads on most pages, as index.html does', () => {
    const indexHtml = readFileSync(join(HERE, '../../../../index.html'), 'utf8');
    expect(indexHtml).toMatch(/function mayLoadGtm\(\)/);
    for (const slug of ['privacy', 'cookies']) {
      expect(page(slug).text, slug).not.toMatch(/on selected pages/i);
    }
  });

  it('says which inbox handles support, privacy, refunds, and security', () => {
    const help = page('help').text;
    expect(help).toMatch(
      /hello@linearbits\.com handles support, billing and refund requests, and privacy/,
    );
    expect(help).toContain('security@linearbits.com');
  });

  it('gives each page one heading whose title matches the server-rendered one', () => {
    for (const seeded of PAGES.values()) {
      const route = ROUTE_LIST.find((candidate) => String(candidate.key) === seeded.slug);
      if (['terms', 'privacy', 'refunds', 'cookies', 'help'].includes(seeded.slug)) {
        expect(route, `${seeded.slug} has no SEO route`).toBeDefined();
      }
      if (!route) continue;
      expect(pageTitle(seeded.title), `${seeded.slug} title (${seeded.file})`).toBe(route.title);
      // PageView renders the record title as the H1; a hero block repeats it.
      expect(seeded.plugins, `${seeded.slug} still opens with a hero`).not.toContain('hero');
    }
  });
});
