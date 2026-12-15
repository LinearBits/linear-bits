/**
 * index.html states the site root's title and description literally, because
 * they have to be in the first byte the browser parses — before any JS resolves.
 * The root is the company platform, so they are a second copy of the
 * `PLATFORM_*` constants in `site.ts`, which this test pins together (Learn's
 * `DEFAULT_*` head is the `/home` route shell's). Nothing else guards it: the app renders correctly either way,
 * and the drift only shows up as a wrong snippet in a search result.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { deploymentSeoAssets, renderDeploymentHead } from '../../../scripts/webDeployment.mts';
import { PLATFORM_DESCRIPTION, PLATFORM_TITLE, SITE_AUTHOR, SITE_NAME } from './site';

const appRoot = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const html = readFileSync(join(appRoot, 'index.html'), 'utf8');

/** Collapse the newlines Prettier introduces inside a long `content="…"`. */
function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

const normalized = normalize(html);

describe('index.html static metadata', () => {
  it('publishes the configured Google Search Console token in <head> once', () => {
    const configured = renderDeploymentHead(html, 'https://learn.example.test', {
      VITE_GOOGLE_SITE_VERIFICATION: 'fork-verification',
    });
    const head = configured.match(/<head>([\s\S]*?)<\/head>/)?.[1];
    const tag = '<meta name="google-site-verification" content="fork-verification" />';
    expect(head).toContain(tag);
    expect(configured.split(tag)).toHaveLength(2);
  });

  it('leaves Google integrations unset for a fork with no settings', () => {
    const rendered = renderDeploymentHead(html, 'https://learn.example.test', {});
    expect(rendered).not.toContain('name="google-site-verification"');
    expect(rendered).not.toContain('name="author"');
    expect(rendered).toContain("var GTM_ID = '';");
    expect(rendered).toContain('rel="canonical" href="https://learn.example.test/"');
  });

  it('escapes the configured product name and author in pre-hydration metadata', () => {
    const rendered = renderDeploymentHead(html, 'https://learn.example.test', {
      VITE_PUBLIC_OPERATOR: JSON.stringify({
        name: 'Example Education',
        productName: 'Recall & <Practice>',
        authorName: 'Dev "Example"',
      }),
    });
    expect(rendered).toContain('property="og:site_name" content="Recall &amp; &lt;Practice&gt;"');
    expect(rendered).toContain('<h1>Recall &amp; &lt;Practice&gt;</h1>');
    expect(rendered).toContain('name="author" content="Dev &quot;Example&quot;"');
  });

  it('publishes configured default marketing metadata and same-origin brand images', () => {
    const rendered = renderDeploymentHead(html, 'https://learn.example.test', {
      VITE_PUBLIC_OPERATOR: JSON.stringify({
        name: 'Example Education',
        productName: 'Example Learn',
        tagline: 'Recall & Practice',
        description: 'Review what you learned & solve it again.',
        icon192Path: '/brand/icon-192.png',
        icon512Path: '/brand/icon-512.png',
        shareImagePath: '/brand/share.webp',
      }),
    });
    expect(rendered).toContain('<title>Example Learn — Recall &amp; Practice</title>');
    expect(rendered).toContain('content="Review what you learned &amp; solve it again."');
    expect(rendered).toContain(
      '<p class="boot-route__summary">\n          Review what you learned &amp; solve it again.',
    );
    expect(rendered).toContain('content="https://learn.example.test/brand/share.webp"');
    expect(rendered).toContain('content="Example Learn — Recall &amp; Practice"');
    expect(rendered).toContain('sizes="192x192" href="/brand/icon-192.png"');
    expect(rendered).toContain('sizes="512x512" href="/brand/icon-512.png"');
    expect(rendered).not.toContain('href="/favicon.svg"');
  });

  it('carries the defaults into the PWA manifest and generated crawler graphs', async () => {
    const origin = 'https://learn.example.test';
    const plugin = deploymentSeoAssets(
      join(appRoot, 'public'),
      origin,
      JSON.stringify({
        name: 'Example Education',
        productName: 'Example Learn',
        description: 'Review what you learned.',
        logoPath: '/favicon.svg',
        icon192Path: '/assets/favicon.png',
        icon512Path: '/assets/apple-touch-icon.png',
        shareImagePath: '/apple-touch-icon.png',
      }),
    );
    const assets = new Map<string, string>();
    const generateBundle = plugin.generateBundle;
    if (typeof generateBundle !== 'function') throw new Error('Expected a generateBundle hook');
    const context = {
      emitFile({ fileName, source }: { fileName: string; source: string }) {
        assets.set(fileName, source);
        return fileName;
      },
    } as ThisParameterType<typeof generateBundle>;
    await generateBundle.call(context, {} as Parameters<typeof generateBundle>[0], {}, false);
    const manifest = JSON.parse(assets.get('manifest.webmanifest')!);
    expect(manifest.name).toBe('Example Learn');
    expect(manifest.description).toBe('Review what you learned.');
    expect(manifest.icons[0].src).toBe('/assets/favicon.png');
    expect(manifest.shortcuts[0].icons[0].src).toBe('/assets/favicon.png');

    const shells = JSON.parse(assets.get('seo-route-shells.json')!);
    const graph = JSON.parse(shells['/pricing'].jsonLd)['@graph'];
    expect(graph).toContainEqual(
      expect.objectContaining({
        '@type': 'Organization',
        logo: `${origin}/favicon.svg`,
        name: 'Example Education',
      }),
    );
    expect(graph).toContainEqual(
      expect.objectContaining({
        '@type': 'WebPage',
        primaryImageOfPage: expect.objectContaining({ url: `${origin}/apple-touch-icon.png` }),
      }),
    );
  });

  it.each([
    'https://example.test/logo.svg',
    '//example.test/logo.svg',
    '/brand/../logo.svg',
    '/logo.svg?one=two',
  ])('rejects an invalid logo path %s', (logoPath) => {
    expect(() =>
      renderDeploymentHead(html, 'https://learn.example.test', {
        VITE_PUBLIC_OPERATOR: JSON.stringify({ name: 'Example Education', logoPath }),
      }),
    ).toThrow('VITE_PUBLIC_OPERATOR');
  });

  it('rejects unsafe values before interpolating them into the head', () => {
    expect(() =>
      renderDeploymentHead(html, 'https://learn.example.test', {
        VITE_GOOGLE_SITE_VERIFICATION: 'x"><script>',
      }),
    ).toThrow('VITE_GOOGLE_SITE_VERIFICATION');
  });

  it('uses the same <title> as PLATFORM_TITLE', () => {
    expect(normalized).toContain(`<title>${PLATFORM_TITLE}</title>`);
  });

  it('uses the same description as PLATFORM_DESCRIPTION', () => {
    expect(normalized).toContain(`name="description" content="${PLATFORM_DESCRIPTION}"`);
  });

  it('mirrors the title into og:title and twitter:title', () => {
    expect(normalized).toContain(`property="og:title" content="${PLATFORM_TITLE}"`);
    expect(normalized).toContain(`name="twitter:title" content="${PLATFORM_TITLE}"`);
  });

  it('mirrors the description into og:description and twitter:description', () => {
    expect(normalized).toContain(`property="og:description" content="${PLATFORM_DESCRIPTION}"`);
    expect(normalized).toContain(`name="twitter:description" content="${PLATFORM_DESCRIPTION}"`);
  });

  it('brands the platform head for a deployment with only a product name', () => {
    const rendered = renderDeploymentHead(html, 'https://learn.example.test', {
      VITE_PUBLIC_OPERATOR: JSON.stringify({ name: 'Example Education', productName: 'Example' }),
    });
    expect(rendered).toContain(`<title>Example${PLATFORM_TITLE.slice(SITE_NAME.length)}</title>`);
    expect(normalize(rendered)).toContain(`name="description" content="${PLATFORM_DESCRIPTION}"`);
  });

  it('names the site consistently', () => {
    expect(normalized).toContain(`property="og:site_name" content="${SITE_NAME}"`);
  });

  it('credits the same author as SITE_AUTHOR', () => {
    expect(normalized).toContain(`name="author" content="${SITE_AUTHOR}"`);
  });

  it('leaves the JSON-LD placeholder for the build plugin to fill', () => {
    // If this literal ever ships unreplaced, the page emits invalid JSON-LD.
    expect(html).toContain('__LINEAR_LEARN_SITE_JSONLD__');
    expect(html).not.toContain('"@type": "Organization"');
  });

  it('declares og:type so a route that sets `article` has something to restore to', () => {
    expect(normalized).toContain('property="og:type" content="website"');
  });
});
