// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const chromeCss = readFileSync(new URL('./book-chrome.css', import.meta.url), 'utf8');

type BookTheme = 'paper' | 'white' | 'gray' | 'night';

function themeVars(theme: BookTheme): Record<string, string> {
  const block = chromeCss.match(
    new RegExp(
      `\\.overview-book-shell \\.overview-book-spread\\[data-book-theme='${theme}'\\] \\{([^}]*)\\}`,
    ),
  )?.[1];
  if (!block) throw new Error(`Missing ${theme} book theme`);
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2]!.trim()]),
  );
}

function relativeLuminance(hex: string): number {
  const channels = hex
    .slice(1)
    .match(/.{2}/g)!
    .map((channel) => Number.parseInt(channel, 16) / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrastRatio(first: string, second: string): number {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort(
    (a, b) => b - a,
  );
  return (lighter! + 0.05) / (darker! + 0.05);
}

describe('book chrome theme tokens', () => {
  it.each(['paper', 'white', 'gray', 'night'] as const)(
    'keeps aliases aligned and inline code readable in %s mode',
    (theme) => {
      const vars = themeVars(theme);
      expect(vars.surface).toBe(vars.panel);
      expect(vars['surface-2']).toBe(vars.panel2);
      expect(vars.border).toBe(vars.edge);
      expect(vars['book-paper']).toMatch(/^#[\da-f]{6}$/i);
      expect(contrastRatio(vars.accent!, vars['surface-2']!)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('keeps Type-along syntax matched to fixed light and night papers', () => {
    expect(themeVars('paper')['tal-fg']).toBe('#000000');
    expect(themeVars('white')['tal-fg']).toBe('#000000');
    expect(themeVars('gray')['tal-fg']).toBe('#000000');
    expect(themeVars('night')['tal-fg']).toBe('#f2f2f7');
  });
});
