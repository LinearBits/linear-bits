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
import { FIRST_ROOM_PLATE } from '@/surfaces/account/onboarding/rooms/firstRoomPreview';
import { HERO_COPY } from './heroCopy';
import { PRIMARY_CTA } from '@/lib/chrome/landingCta';

const indexHtml = readFileSync(new URL('../../../../index.html', import.meta.url), 'utf8');
const viteConfig = readFileSync(new URL('../../../../vite.config.ts', import.meta.url), 'utf8');
const routeShells = JSON.parse(
  readFileSync(new URL('../../../../public/seo-route-shells.json', import.meta.url), 'utf8'),
) as Record<string, { title: string; description: string; canonical: string; html: string }>;
// The company landing renders '/' for signed-out visitors; its hero is the
// source the boot section mirrors (JSX tags dropped, the site name filled in).
const platformHeroSource = readFileSync(
  new URL('../company-site/sections/Hero.tsx', import.meta.url),
  'utf8',
)
  .replace(/\{' '\}/g, ' ')
  .replace(/\{name\}/g, SITE_NAME)
  .replace(/<[^>]+>/g, '')
  .replace(/\s+/g, ' ');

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
  it('describes the site root as the company platform', () => {
    // Read from the same constant the runtime head writer uses. Pinning the
    // literal here let index.html drift away from `OG_IMAGE_ALT` unnoticed.
    const imageAlt = OG_IMAGE_ALT;
    const normalizedHtml = indexHtml.replace(/\s+/g, ' ');
    // <title>, og:title and twitter:title; description, og and twitter metas.
    expect(indexHtml.split(PLATFORM_TITLE)).toHaveLength(4);
    expect(indexHtml.split(PLATFORM_DESCRIPTION)).toHaveLength(4);
    // Learn's head belongs to /home now; index.html keeps only its boot summary.
    expect(indexHtml).not.toContain(DEFAULT_TITLE);
    expect(normalizedHtml.split(DEFAULT_DESCRIPTION)).toHaveLength(2);
    expect(normalizedHtml).toContain(`property="og:image:alt" content="${imageAlt}"`);
    expect(normalizedHtml).toContain(`name="twitter:image:alt" content="${imageAlt}"`);
    expect(manifest.description).toBe(DEFAULT_DESCRIPTION);
  });

  it('gives Learn’s landing at /home Learn’s head and the boot hero as its crawler shell', () => {
    const shell = routeShells[LEARN_LANDING_PATH];
    expect(shell).toBeDefined();
    expect(shell!.title).toBe(DEFAULT_TITLE);
    expect(shell!.description).toBe(DEFAULT_DESCRIPTION);
    expect(new URL(shell!.canonical).pathname).toBe(LEARN_LANDING_PATH);
    // The shell lifts index.html's Learn section verbatim, so the cold /home
    // HTML and the SPA's own first paint at /home are the same hero.
    // The generator's own normalisation: the page defers the plate's sources
    // to /home, and the /home shell carries them inline.
    const hero = bootSection('home')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<script>[\s\S]*?<\/script>/g, '')
      .replace(/\sdata-srcset="/g, ' srcset="')
      .replace(/\sdata-src="/g, ' src="')
      .replace(/\s+/g, ' ')
      .replace(/> </g, '><');
    expect(shell!.html.startsWith(hero)).toBe(true);
    expect(shell!.html).toContain(`src="${FIRST_ROOM_PLATE.mobileSrc}"`);
    expect(shell!.html).not.toContain('data-src');
    const heroCopy = HERO_COPY['problem-first'];
    expect(heroCopy.subcopy).toBe(DEFAULT_DESCRIPTION);
    expect(text(bootSection('home'))).toContain(
      `${heroCopy.eyebrow} ${heroCopy.headlinePrefix} ${heroCopy.headlineEmphasis} ${heroCopy.subcopy}`,
    );
    // '/' has no generated shell: index.html is its head and body.
    expect(routeShells['/']).toBeUndefined();
  });

  it('paints the company hero before the bundle arrives on /', () => {
    // A first paint that rewords itself on hydration reads as a different page
    // loading, so every string here must be the React hero's (company Hero).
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
      ['boot-route__link', '/#curriculum', 'Explore curriculum'],
    ]);
    for (const [, , label] of anchors) {
      expect(platformHeroSource).toContain(label!.replace(' →', ''));
    }
    // No room plate on the company hero: the boot script preloads it on /home only.
    expect(section).not.toContain('<img');
  });

  it('preloads the first room\u2019s local painting at desktop and mobile widths', () => {
    const heroHref = FIRST_ROOM_PLATE.src;
    expect(heroHref).toMatch(/^\/assets\/landing\/two-sum-sorted-room-1536\.webp$/);
    expect(indexHtml).toContain(`pre.as = 'image'`);
    expect(indexHtml).toContain(`pre.type = useMobileHero ? 'image/avif' : 'image/webp'`);
    expect(indexHtml).toContain(`var heroHref = '${heroHref}'`);
    expect(indexHtml).toContain(`var heroMobileHref = '${FIRST_ROOM_PLATE.mobileAvifSrc}'`);
    expect(indexHtml).toContain("var useMobileHero = matchMedia('(max-width: 900px)').matches");
    expect(indexHtml).toContain('pre.href = selectedHeroHref');
    // The <img> default is the mobile file, so the precache (seeded from
    // index.html's asset URLs) holds the small one; desktops pick the full plate
    // through the <source>. The section is hidden on '/', so its sources wait
    // in data-* attributes and only /home promotes them.
    expect(indexHtml).toContain(
      `<source media="(min-width: 901px)" data-srcset="${heroHref}" type="image/webp" />`,
    );
    expect(indexHtml).toContain(
      `<source media="(max-width: 900px)" data-srcset="${FIRST_ROOM_PLATE.mobileAvifSrc}" type="image/avif" />`,
    );
    expect(indexHtml).toContain(
      `<img class="boot-room-preview" data-src="${FIRST_ROOM_PLATE.mobileSrc}" width="${FIRST_ROOM_PLATE.width}" height="${FIRST_ROOM_PLATE.height}"`,
    );
    expect(bootSection('home')).toContain(
      "if (location.pathname.replace(/\\/+$/, '') === '/home')",
    );
    expect(bootSection('home')).not.toMatch(/\s(?:src|srcset)="\/assets\/landing/);
    expect(indexHtml).toContain('data-boot-preload');
    expect(indexHtml).toContain('.boot-room-preview');
    for (const file of [
      FIRST_ROOM_PLATE.src,
      FIRST_ROOM_PLATE.mobileSrc,
      FIRST_ROOM_PLATE.mobileAvifSrc,
    ]) {
      expect(existsSync(new URL(`../../../../public${file}`, import.meta.url)), file).toBe(true);
    }
    expect(
      statSync(new URL(`../../../../public${FIRST_ROOM_PLATE.mobileAvifSrc}`, import.meta.url))
        .size,
    ).toBeLessThan(45_000);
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
    // An ad click pays for the first paint, not the hydrated one. The boot
    // shell therefore carries a real anchor, and it has to say what the hero
    // will say a moment later — a CTA that changes wording under the cursor
    // reads as a different page having loaded.
    const normalizedHtml = bootSection('home');
    const anchor = normalizedHtml.match(/<a class="boot-route__cta"[^>]*>(.*?)<\/a\s*>/);
    expect(anchor).not.toBeNull();
    // Room-first entry: the boot shell's button lands on the room, like the hero's.
    expect(normalizedHtml).toContain(
      `<a class="boot-route__cta" href="${pagePath('onboarding')}#room"`,
    );
    // The arrow is decorative and aria-hidden in both renderings; the words a
    // screen reader announces are what has to match.
    expect(anchor?.[1]?.replace(/<[^>]*>/g, '').trim()).toBe(`${PRIMARY_CTA} →`);
  });

  it('does not flash the retired dashboard slogan before /learn hydrates', () => {
    expect(indexHtml).not.toContain('Practice with purpose');
    expect(indexHtml).not.toContain('without the noise');
    expect(indexHtml).toContain(`<h1>My Learning</h1>`);
    expect(indexHtml).toContain(SITE_TAGLINE);
  });
});
