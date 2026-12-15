import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getThemeSource, DEFAULT_THEME_PRESET } from '@/styles/themes/registry';

const read = (url: URL) => readFileSync(url, 'utf8');
const tokens = read(new URL('../../styles/tokens.css', import.meta.url));
const boot = read(new URL('../../styles/themes/mint-saas.css', import.meta.url));
const html = read(new URL('../../../index.html', import.meta.url));

describe('theme-color', () => {
  it.each(['light', 'dark'] as const)(
    'matches the %s background across boot and the app',
    (mode) => {
      const background = getThemeSource(DEFAULT_THEME_PRESET)?.[mode].bg;
      expect(background).toMatch(/^#[0-9a-f]{6}$/i);
      const selector = mode === 'dark' ? ':root.dark' : ':root';
      expect(html).toContain(
        `name="theme-color" media="(prefers-color-scheme: ${mode})" content="${background}"`,
      );
      const fallback = boot.split(`${selector},`)[1]?.split('}')[0];
      const tokenBlock = tokens.split(`${selector} {`)[1]?.split('}')[0];
      for (const block of [fallback, tokenBlock]) {
        expect(block).toContain(`--bg: ${background};`);
      }
    },
  );
});
