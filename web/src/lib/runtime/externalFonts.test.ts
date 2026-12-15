import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';

import {
  BASE_FONT_STYLESHEET,
  ensureBaseFontsLoaded,
  fontStylesheetHref,
  scheduleBaseFontsLoaded,
} from './externalFonts';
import { THEME_FONT_FAMILIES } from '@/styles/themes/catalog.generated';

function isolatedDocument() {
  const links = new Map<string, HTMLLinkElement>();
  const doc = {
    getElementById: (id: string) => links.get(id) ?? null,
    createElement: () => ({}) as HTMLLinkElement,
    head: {
      appendChild: (link: HTMLLinkElement) => {
        links.set(link.id, link);
        return link;
      },
    },
  } as unknown as Document;
  return { doc, links };
}

describe('self-hosted fonts', () => {
  it('loads the base faces once, from this origin', () => {
    const { doc, links } = isolatedDocument();
    ensureBaseFontsLoaded(doc);
    ensureBaseFontsLoaded(doc);
    expect(links).toHaveLength(1);
    expect(links.get('linear-fonts-base')?.href).toBe(BASE_FONT_STYLESHEET);
  });

  it('maps every theme family spec to a same-origin stylesheet', () => {
    expect(fontStylesheetHref('Plus+Jakarta+Sans:wght@400;500;600')).toBe(
      '/fonts/plus-jakarta-sans.css',
    );
    expect(fontStylesheetHref('Fraunces:ital,opsz,wght@0,9..144,500')).toBe('/fonts/fraunces.css');
    for (const spec of Object.values(THEME_FONT_FAMILIES).flat()) {
      expect(fontStylesheetHref(spec)).toMatch(/^\/fonts\/[a-z0-9-]+\.css$/);
    }
  });

  it('has a committed stylesheet, woff2 files and a licence behind every face it can request', () => {
    const publicDir = join(dirname(fileURLToPath(import.meta.url)), '../../../public');
    const requested = new Set([
      BASE_FONT_STYLESHEET,
      fontStylesheetHref('Fraunces'),
      ...Object.values(THEME_FONT_FAMILIES)
        .flat()
        .map((spec) => fontStylesheetHref(spec)),
    ]);
    for (const href of requested) {
      const css = readFileSync(join(publicDir, href), 'utf8');
      const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map((match) => match[1]!);
      expect(urls.length, href).toBeGreaterThan(0);
      for (const url of urls) {
        expect(url, `${href} → ${url}`).toMatch(/^\/fonts\/files\/[a-z0-9-]+\.woff2$/);
        expect(existsSync(join(publicDir, url)), `${href} → ${url}`).toBe(true);
      }
      expect(css, href).toMatch(/font-display:\s*swap/);
    }
    const manifest = JSON.parse(
      readFileSync(join(publicDir, 'fonts/manifest.json'), 'utf8'),
    ) as Record<string, { files: string[] }>;
    for (const [slug, entry] of Object.entries(manifest)) {
      expect(existsSync(join(publicDir, 'fonts/licenses', `${slug}.txt`)), slug).toBe(true);
      for (const file of entry.files) {
        expect(existsSync(join(publicDir, 'fonts/files', file)), file).toBe(true);
      }
    }
  });

  it('defers the stylesheet until idle so first paint is not gated on fonts', () => {
    const idle = vi.fn();
    vi.stubGlobal('requestIdleCallback', idle);
    try {
      scheduleBaseFontsLoaded();
      expect(idle).toHaveBeenCalledOnce();
      expect(idle.mock.calls[0]?.[1]).toEqual({ timeout: 2500 });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
