import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * `theme-color` paints the browser's own chrome around the page, so it has to
 * track the page's background. It shipped as a single LIGHT value, which tinted
 * that chrome white for every dark-mode visitor — and the dark value added to
 * fix it was hand-picked, matching no token in the app.
 *
 * This pins both to `--bg` in the token layer (`styles/tokens.css`, split out
 * of `styles/theme.css` once that file was 98.6% component CSS). Change the
 * tokens and this fails, which is the point: the alternative is two literals
 * drifting in silence.
 *
 * NOTE: `manifest.webmanifest` declares `theme_color: #3d9a8f` (brand teal) and
 * deliberately disagrees — that is a brand decision, not this file's business.
 */
const tokensCss = readFileSync(new URL('../../styles/tokens.css', import.meta.url), 'utf8');
const indexHtml = readFileSync(new URL('../../../index.html', import.meta.url), 'utf8');

/** sRGB transfer function. */
function encode(channel: number): number {
  return channel <= 0.0031308 ? 12.92 * channel : 1.055 * channel ** (1 / 2.4) - 0.055;
}

/**
 * Both `--bg` values are achromatic — `oklch(L 0 0)` — so lightness alone fixes
 * the colour: l = m = s = L³, and the sRGB channels are all equal. This is not a
 * general oklch converter and must not be reused as one.
 */
function achromaticOklchToHex(lightness: number): string {
  const channel = Math.round(encode(lightness ** 3) * 255);
  const pair = channel.toString(16).padStart(2, '0');
  return `#${pair}${pair}${pair}`;
}

function backgroundLightnessValues(): number[] {
  return [...tokensCss.matchAll(/--bg:\s*oklch\(([0-9.]+)\s+0\s+0\)/g)].map((match) =>
    Number(match[1]),
  );
}

describe('theme-color', () => {
  it('names a colour for both schemes', () => {
    expect(indexHtml).toMatch(/name="theme-color" media="\(prefers-color-scheme: light\)"/);
    expect(indexHtml).toMatch(/name="theme-color" media="\(prefers-color-scheme: dark\)"/);
  });

  it('matches the app background in both schemes', () => {
    const lightnesses = backgroundLightnessValues();
    // Light is declared first in the token layer, dark in the override block.
    expect(lightnesses).toHaveLength(2);
    const [light, dark] = lightnesses as [number, number];
    expect(light).toBeGreaterThan(dark);

    expect(indexHtml).toContain(
      `name="theme-color" media="(prefers-color-scheme: light)" content="${achromaticOklchToHex(light)}"`,
    );
    expect(indexHtml).toContain(
      `name="theme-color" media="(prefers-color-scheme: dark)" content="${achromaticOklchToHex(dark)}"`,
    );
  });
});
