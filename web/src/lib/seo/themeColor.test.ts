import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getThemeSource } from '@/styles/themes/registry';
import { DEFAULT_THEME, DEFAULT_THEME_PRESET } from '@/styles/themes/themePresets';

const read = (url: URL) => readFileSync(url, 'utf8');
const tokens = read(new URL('../../styles/tokens.css', import.meta.url));
const entry = read(new URL('../../main.tsx', import.meta.url));
const themeDirectory = new URL('../../styles/themes/', import.meta.url);
const boot = read(new URL(`${DEFAULT_THEME_PRESET}.css`, themeDirectory));
const html = read(new URL('../../../index.html', import.meta.url));
const manifest = JSON.parse(read(new URL('../../../public/manifest.webmanifest', import.meta.url)));

describe('theme-color', () => {
  it.each(['light', 'dark'] as const)(
    'matches the %s background across boot and the app',
    (mode) => {
      const background = getThemeSource(DEFAULT_THEME_PRESET)?.[mode].bg;
      expect(entry).toContain(`import './styles/themes/${DEFAULT_THEME_PRESET}.css'`);
      expect(background).toMatch(/^#[0-9a-f]{6}$/i);
      const selector = mode === 'dark' ? ':root.dark' : ':root';
      const media = mode === DEFAULT_THEME ? 'all' : 'not all';
      expect(html).toContain(`name="theme-color" media="${media}" content="${background}"`);
      const fallback = boot.split(`${selector},`)[1]?.split('}')[0];
      const tokenBlock = tokens.split(`${selector} {`)[1]?.split('}')[0];
      for (const block of [fallback, tokenBlock]) {
        expect(block).toContain(`--bg: ${background};`);
      }
    },
  );

  it('matches the installed app launch colors to the default background', () => {
    const background = getThemeSource(DEFAULT_THEME_PRESET)?.[DEFAULT_THEME].bg;
    expect(manifest).toMatchObject({ background_color: background, theme_color: background });
  });
});
