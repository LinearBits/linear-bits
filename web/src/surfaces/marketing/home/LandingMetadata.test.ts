import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
  LEARN_LANDING_PATH,
  OG_IMAGE_ALT,
  PLATFORM_DESCRIPTION,
  PLATFORM_TITLE,
  SITE_NAME,
  SITE_TAGLINE,
} from '@/lib/seo/site';
import { pagePath } from '@/lib/navigation/appRoute';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';

const HERO_CHARACTER_IMAGE = '/assets/landing/hero-dex.webp';
const HERO_CHARACTER_ALT =
  'Dex, Big O City’s Memory Language visualizer, leaning over the live binary search console';

const indexHtml = readFileSync(new URL('../../../../index.html', import.meta.url), 'utf8');
const viteConfig = readFileSync(new URL('../../../../vite.config.ts', import.meta.url), 'utf8');
const routeShells = JSON.parse(
  readFileSync(new URL('../../../../public/seo-route-shells.json', import.meta.url), 'utf8'),
) as Record<string, { title: string; description: string; canonical: string; html: string }>;
const platformHeroSource = readFileSync(
  new URL('../company-site/sections/Hero.tsx', import.meta.url),
  'utf8',
)
  .replace(/\{' '\}/g, ' ')
  .replace(/\{name\}/g, SITE_NAME)
  .replace(/<[^>]+>/g, '')
  .replace(/\s+/g, ' ');
const heroConsoleSource = readFileSync(
  new URL('../company-site/showcase/HeroLiveCode.tsx', import.meta.url),
  'utf8',
);

/** One boot section of index.html, whitespace-collapsed. */
function bootSection(route: string): string {
  const section = new RegExp(
    `<section class="boot-route boot-route--${route}">[\\s\\S]*?</section>`,
  ).exec(indexHtml)?.[0];
  if (!section) throw new Error(`index.html has no .boot-route--${route} section`);
  return section.replace(/\s+/g, ' ');
}

/** Visible text of an HTML fragment. */
function text(html: string): string {
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

const manifest = JSON.parse(
  readFileSync(new URL('../../../../public/manifest.webmanifest', import.meta.url), 'utf8'),
) as {
  description: string;
  icons: Array<{ src: string }>;
  shortcuts?: Array<{ icons?: Array<{ src: string }> }>;
};

describe('landing metadata', () => {
  it('publishes Learn’s head before the bundle arrives', () => {
    const imageAlt = OG_IMAGE_ALT;
    const normalizedHtml = indexHtml.replace(/\s+/g, ' ');
    expect(indexHtml.split(DEFAULT_TITLE)).toHaveLength(4);
    const head = normalizedHtml.split('</head>')[0]!;
    expect(head.split(DEFAULT_DESCRIPTION)).toHaveLength(4);
    expect(head).not.toContain(PLATFORM_TITLE);
    expect(head).not.toContain(PLATFORM_DESCRIPTION);
    expect(normalizedHtml).toContain(`property="og:image:alt" content="${imageAlt}"`);
    expect(normalizedHtml).toContain(`name="twitter:image:alt" content="${imageAlt}"`);
    expect(manifest.description).toBe(DEFAULT_DESCRIPTION);
  });

  it('uses the Learn boot hero in the root crawler shell', () => {
    const shell = routeShells[LEARN_LANDING_PATH];
    expect(shell).toBeDefined();
    expect(shell!.title).toBe(DEFAULT_TITLE);
    expect(shell!.description).toBe(DEFAULT_DESCRIPTION);
    expect(new URL(shell!.canonical).pathname).toBe(LEARN_LANDING_PATH);
    const hero = bootSection('home')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script>[\s\S]*?<\/script>/g, '')
      .replace(/\sdata-srcset="/g, ' srcset="')
      .replace(/\sdata-src="/g, ' src="')
      .replace(/\s+/g, ' ')
      .replace(/> </g, '><');
    expect(shell!.html.startsWith(hero)).toBe(true);
    expect(shell!.html).toContain(`src="${HERO_CHARACTER_IMAGE}"`);
    expect(shell!.html).not.toContain('data-src');
    expect(text(bootSection('home'))).toContain(
      `Memory-First Interview Studio · SWE to Staff Never forget an algorithm. Recall in seconds. ${DEFAULT_DESCRIPTION}`,
    );
    expect(LEARN_LANDING_PATH).toBe('/');
    expect(routeShells['/home']).toBeUndefined();
  });

  it('paints the company hero before the bundle arrives on /company', () => {
    const section = bootSection('platform');
    const eyebrow = /<p class="boot-route__eyebrow">(.*?)<\/p>/.exec(section)?.[1] ?? '';
    const heading = /<h1>(.*?)<\/h1>/.exec(section)?.[1] ?? '';
    const summary = /<p class="boot-route__summary">(.*?)<\/p>/.exec(section)?.[1] ?? '';
    for (const copy of [eyebrow, heading, summary]) {
      expect(text(copy).length).toBeGreaterThan(10);
      expect(platformHeroSource).toContain(text(copy));
    }
    const actions = /<p class="boot-route__actions">([\s\S]*?)<\/p>/.exec(section)?.[1] ?? section;
    const anchors = [...actions.matchAll(/<a class="([^"]+)" href="([^"]+)">(.*?)<\/a>/g)].map(
      ([, className, href, label]) => [className, href, text(label ?? '')],
    );
    expect(anchors).toEqual([
      ['boot-route__cta', '/learn/studio?item=two-sum-sorted', 'Start learning free →'],
      ['boot-route__link', '/company#curriculum', 'Explore curriculum'],
    ]);
    for (const [, , label] of anchors) {
      expect(platformHeroSource).toContain(label!.replace(' →', ''));
    }
    expect(routeShells['/company']?.title).toBe(PLATFORM_TITLE);
    expect(section).not.toContain('<img');
  });

  it('preloads the canonical Dex hero artwork under the 45 KB first-paint budget', () => {
    expect(heroConsoleSource).toContain(HERO_CHARACTER_IMAGE);
    expect(indexHtml).toContain(`pre.href = '${HERO_CHARACTER_IMAGE}'`);
    expect(indexHtml).toContain("pre.type = 'image/webp'");
    const home = bootSection('home');
    expect(home).toContain(`data-src="${HERO_CHARACTER_IMAGE}"`);
    expect(home).toContain(`alt="${HERO_CHARACTER_ALT}"`);
    expect(home).toContain("document.documentElement.getAttribute('data-boot-route') === 'home'");
    expect(home).not.toMatch(/\s(?:src|srcset)="\/assets\/landing/);
    expect(home).toContain('data-boot-preload');
    const plate = new URL(`../../../../public${HERO_CHARACTER_IMAGE}`, import.meta.url);
    expect(statSync(plate).size).toBeLessThan(45_000);
  });

  it('keeps every first-paint and manifest image on disk', () => {
    const manifestImages = [
      ...manifest.icons.map((icon) => icon.src),
      ...(manifest.shortcuts ?? []).flatMap((shortcut) =>
        (shortcut.icons ?? []).map((icon) => icon.src),
      ),
    ];
    const paths = ['/og-image.png', '/favicon.ico', ...manifestImages];

    for (const path of paths) {
      expect(existsSync(new URL(`../../../../public${path}`, import.meta.url)), path).toBe(true);
    }
  });

  it('skips duplicate responsive image hints while preloading route fetches', () => {
    expect(viteConfig).toContain("if(a&&!Array.isArray(v))l('preload',a,'image')");
    expect(viteConfig).toContain(
      "e.fetchPriority=r==='modulepreload'&&document.documentElement.hasAttribute('data-lcp-image-shell')?'low':'high'",
    );
    expect(viteConfig).toContain("i.className='boot-preload-img'");
    expect(viteConfig).toContain("i.setAttribute('data-boot-preload','')");
    expect(viteConfig).toContain('JSON.stringify(REFERENCE_LEARN_PROXY_HOSTS)');
    expect(viteConfig).toContain("env.VITE_API_SERVER_URL?.trim() === '/'");
    expect(viteConfig).toMatch(/apiBaseUrl = useSameOriginApi\s*\? 'o\.origin'/);
    expect(viteConfig).toContain(
      "if(a==='fetch'){const q=fetch(h,{credentials:'include',signal:AbortSignal.timeout(15e3)})",
    );
    expect(viteConfig).toContain('globalThis.__linearBitsConfigFetch__=q');
    expect(viteConfig).toContain('globalThis.__linearBitsConfigData__=d');
  });

  it('paints the same primary CTA before the bundle arrives', () => {
    const normalizedHtml = bootSection('home');
    const anchor = normalizedHtml.match(/<a class="boot-route__cta"[^>]*>(.*?)<\/a\s*>/);
    expect(anchor).not.toBeNull();
    expect(normalizedHtml).toContain(
      `<a class="boot-route__cta" href="${pagePath('onboarding')}#room"`,
    );
    expect(anchor?.[1]?.replace(/<[^>]*>/g, '').trim()).toBe(`${PRIMARY_CTA} →`);
  });

  it('does not flash the retired dashboard slogan before /learn hydrates', () => {
    expect(indexHtml).not.toContain('Practice with purpose');
    expect(indexHtml).not.toContain('without the noise');
    expect(indexHtml).toContain(`<h1>My Learning</h1>`);
    expect(indexHtml).toContain(SITE_TAGLINE);
  });
});
