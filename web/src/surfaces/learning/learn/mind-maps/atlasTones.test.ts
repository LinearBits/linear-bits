// @vitest-environment node

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MIND_MAP_ATLAS_TAB_IDS } from './mindMapAtlasData';

const atlasCss = readFileSync(new URL('./atlasTones.css', import.meta.url), 'utf8');
const deckCss = readFileSync(new URL('./mind-maps-page.css', import.meta.url), 'utf8');
const themeCss = readFileSync(
  new URL('../../../../styles/themes/mint-saas.css', import.meta.url),
  'utf8',
);

const TONES = ['cyan', 'blue', 'violet', 'pink', 'amber', 'orange', 'mint', 'lime'] as const;

type Rgba = { r: number; g: number; b: number; a: number };

function ruleBody(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = css.match(new RegExp(`^${escaped}\\s*\\{([^}]*)\\}`, 'm'))?.[1];
  if (body == null) throw new Error(`Missing rule for \`${selector}\``);
  return body;
}

function declarations(css: string, selector: string): Record<string, string> {
  return Object.fromEntries(
    [...ruleBody(css, selector).matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((match) => [
      match[1]!,
      match[2]!.trim(),
    ]),
  );
}

/** First length in a declaration, in px — `min(360px, 70vw)` reads as 360. */
function px(body: string, property: string): number {
  const value = body.match(new RegExp(`(?:^|;)\\s*${property}\\s*:([^;]+);`))?.[1];
  if (value == null) throw new Error(`Missing \`${property}\``);
  const length = value.match(/(\d+(?:\.\d+)?)px|(?:^|\s)(0)(?:\s|$)/);
  if (!length) throw new Error(`No px length in \`${property}:${value}\``);
  return Number(length[1] ?? length[2]);
}

/** oklch() → sRGB, so the generated theme tokens can be measured as authored. */
function oklch(value: string): Rgba {
  const [lightness, chroma, hue] = value
    .slice(value.indexOf('(') + 1, value.lastIndexOf(')'))
    .split(/[\s/]+/)
    .map(Number) as [number, number, number];
  const a = chroma * Math.cos((hue * Math.PI) / 180);
  const b = chroma * Math.sin((hue * Math.PI) / 180);
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((channel) => {
    const clamped = Math.min(1, Math.max(0, channel));
    const encoded = clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055;
    return encoded * 255;
  }) as [number, number, number];
  return { r: linear[0], g: linear[1], b: linear[2], a: 1 };
}

function splitTop(value: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (char === '(') depth += 1;
    else if (char === ')') depth -= 1;
    else if (char === ',' && depth === 0) {
      parts.push(value.slice(start, index));
      start = index + 1;
    }
  }
  parts.push(value.slice(start));
  return parts.map((part) => part.trim());
}

function resolve(expression: string, vars: Record<string, string>): Rgba {
  const value = expression.trim();

  const variable = value.match(/^var\(--([\w-]+)\)$/);
  if (variable) {
    const next = vars[variable[1]!];
    if (next == null) throw new Error(`Unresolved var(--${variable[1]})`);
    return resolve(next, vars);
  }

  if (value.startsWith('color-mix(')) {
    const [space, first, second] = splitTop(value.slice('color-mix('.length, -1));
    expect(space).toBe('in srgb');
    const parse = (side: string) => {
      const percent = side.match(/\s(\d+(?:\.\d+)?)%$/);
      return {
        color: percent ? side.slice(0, percent.index).trim() : side,
        weight: percent ? Number(percent[1]) / 100 : null,
      };
    };
    const left = parse(first!);
    const right = parse(second!);
    const leftWeight = left.weight ?? (right.weight == null ? 0.5 : 1 - right.weight);
    const rightWeight = right.weight ?? 1 - leftWeight;
    const one = resolve(left.color, vars);
    const two = resolve(right.color, vars);
    const alpha = one.a * leftWeight + two.a * rightWeight;
    // color-mix mixes premultiplied channels, then un-premultiplies by the
    // result alpha — this is what makes `…, transparent)` a fade, not a darken.
    const channel = (key: 'r' | 'g' | 'b') =>
      alpha === 0 ? 0 : (one[key] * one.a * leftWeight + two[key] * two.a * rightWeight) / alpha;
    return { r: channel('r'), g: channel('g'), b: channel('b'), a: alpha };
  }

  if (value.startsWith('oklch(')) return oklch(value);
  if (value === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  if (value === 'white') return { r: 255, g: 255, b: 255, a: 1 };
  if (value === 'black') return { r: 0, g: 0, b: 0, a: 1 };

  const hex = value.match(/^#([\da-f]{6})$/i);
  if (!hex) throw new Error(`Unsupported colour \`${value}\``);
  const [r, g, b] = hex[1]!.match(/.{2}/g)!.map((pair) => Number.parseInt(pair, 16)) as [
    number,
    number,
    number,
  ];
  return { r, g, b, a: 1 };
}

function over(top: Rgba, bottom: Rgba): Rgba {
  return {
    r: top.r * top.a + bottom.r * (1 - top.a),
    g: top.g * top.a + bottom.g * (1 - top.a),
    b: top.b * top.a + bottom.b * (1 - top.a),
    a: 1,
  };
}

function relativeLuminance({ r, g, b }: Rgba): number {
  const [red, green, blue] = [r, g, b]
    .map((channel) => channel / 255)
    .map((channel) => (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
}

function contrastRatio(first: Rgba, second: Rgba): number {
  const [lighter, darker] = [relativeLuminance(first), relativeLuminance(second)].sort(
    (a, b) => b - a,
  );
  return (lighter! + 0.05) / (darker! + 0.05);
}

function diagramVars(tone: string, mode: 'light' | 'dark'): Record<string, string> {
  const theme = declarations(
    themeCss,
    mode === 'dark' ? ":root.dark[data-theme='mint-saas']" : ":root[data-theme='mint-saas']",
  );
  const prefix = mode === 'dark' ? ':root.dark ' : '';
  return {
    ...theme,
    ink: 'var(--text)',
    ...declarations(atlasCss, `${prefix}[data-atlas-tone='${tone}']`),
    ...declarations(atlasCss, `${prefix}[data-atlas-tone]`),
  };
}

describe('atlas tone contract', () => {
  it('lets the tone contract win over the deck fallback', () => {
    // `.mind-map-deck` also carries data-atlas-tone, and mind-maps-page.css is
    // imported after atlasTones.css — a same-specificity fallback there would
    // beat every `[data-atlas-tone='…']` rule and paint all 22 tabs cyan.
    const fallback = declarations(deckCss, ':where(.mind-map-deck)');
    expect(fallback['atlas-accent']).toBeDefined();
    expect(declarations(deckCss, '.mind-map-deck')['atlas-accent']).toBeUndefined();
  });

  it('keeps all deck dots on one scrubber row', () => {
    // The dots read as a scrubber only while they sit on a single row; growing
    // the hit target without shrinking the gap wrapped 22 dots onto 2-3 rows.
    const strip = ruleBody(deckCss, '.mind-map-deck__dots');
    const dot = ruleBody(deckCss, '.mind-map-deck__dot');
    const inlinePadding = Number(
      strip.match(/(?:^|;)\s*padding\s*:\s*[\d.]+px\s+([\d.]+)px\s*;/)?.[1] ?? NaN,
    );
    const count = MIND_MAP_ATLAS_TAB_IDS.length;
    const needed =
      count * px(dot, 'width') + (count - 1) * px(strip, 'gap') + 2 * inlinePadding + 2;

    expect(needed).toBeLessThanOrEqual(px(strip, 'max-width'));
    expect(px(dot, 'height')).toBeGreaterThanOrEqual(24);
  });

  it('keeps essential deck copy and controls at the 12px readability floor', () => {
    for (const selector of [
      '.mind-map-deck__identity small',
      '.mind-map-deck__summary',
      '.mind-map-deck__jump select',
      '.mind-map-deck__recall',
      '.mind-map-deck__hint',
      '.mind-map-deck__pager > span',
      '.mind-map-deck__pager button',
    ]) {
      expect(ruleBody(deckCss, selector), selector).toMatch(/font-size:\s*0\.75rem/);
    }
  });

  it('keeps assembled puzzle labels, chips, and body copy at the 12px floor', () => {
    const puzzle = ruleBody(deckCss, '.mind-map-deck__slide .mind-map-puzzle');
    expect(puzzle).toMatch(/--mm-core-body:\s*clamp\(0\.75rem,/);
    expect(puzzle).toMatch(/--mm-body:\s*clamp\(0\.75rem,/);
    expect(puzzle).toMatch(/--mm-chip:\s*0\.78rem/);
    expect(puzzle).toMatch(/--mm-label:\s*0\.76rem/);
  });
});

/**
 * MindMapBranchVisual is aria-hidden decoration, so its cell digits answer to
 * the 3:1 non-text floor (WCAG 1.4.11) rather than 4.5:1. The trap this guards
 * is a one-sided retheme: lifting the cell fill for one theme while the glyph
 * tokens stay derived from the other theme's ink dropped dark mode to ~2.2:1.
 */
describe.each(['light', 'dark'] as const)('%s-mode branch diagram legibility', (mode) => {
  it.each(TONES)('keeps %s cell digits readable', (tone) => {
    const vars = diagramVars(tone, mode);
    const cell = resolve(vars['atlas-visual-surface']!, vars);
    const digits = over(resolve(vars['atlas-visual-muted']!, vars), cell);
    expect(contrastRatio(digits, cell)).toBeGreaterThanOrEqual(3);
  });

  it.each(TONES)('keeps %s active-cell digits readable', (tone) => {
    const vars = diagramVars(tone, mode);
    const cell = resolve(vars['atlas-visual-accent-fill']!, vars);
    const digits = over(resolve(vars['atlas-on-accent']!, vars), cell);
    expect(contrastRatio(digits, cell)).toBeGreaterThanOrEqual(3);
  });
});

describe('dark-mode piece fills stay on charcoal', () => {
  it.each(TONES)('keeps %s fills within a whisper of the surface', (tone) => {
    const vars = diagramVars(tone, 'dark');
    const surface = resolve('var(--surface-2)', vars);
    const fill = resolve(vars['atlas-fill-start']!, vars);
    const core = resolve(vars['atlas-core-fill-start']!, vars);
    expect(Math.abs(relativeLuminance(fill) - relativeLuminance(surface))).toBeLessThan(0.045);
    expect(Math.abs(relativeLuminance(core) - relativeLuminance(surface))).toBeLessThan(0.06);
  });
});
