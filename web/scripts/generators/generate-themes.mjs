#!/usr/bin/env node
/**
 * Reads neutral-named raw theme CSS from src/styles/themes/raw/ and generates
 * every downstream theme artifact for all presets:
 *
 *   - theme-presets.css    the shared design package's full preset pack
 *   - mint-saas.css        the default preset only, for first paint
 *   - sources/index.ts     the token payload behind swatches and mapTokens
 *   - catalog.generated.ts ids, labels and Google Fonts families
 *
 * catalog.generated.ts is deliberately a SECOND module rather than more exports
 * on sources/index.ts. scripts/gates/check-boot-imports.mjs forbids
 * styles/themes/sources anywhere on the HTML-splash import graph (it is ~120 kB
 * of token strings), and the id list is needed by the eager settings sync at
 * boot. One module carrying both would force the boot graph to choose between
 * the ban and the ids, so the catalog carries no swatches and imports nothing.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';

/**
 * `--check` verifies the committed artifacts match what this script would emit,
 * without writing. Three generated files (index.css, the mint boot sheet and
 * sources/index.ts — 2235 lines) had no drift gate at all: editing a raw theme
 * and forgetting to regenerate shipped a stylesheet that disagreed with its own
 * source, and nothing anywhere would say so.
 */
const CHECK_ONLY = process.argv.includes('--check');
/** Files that differed in --check mode. */
const drifted = [];

/** Write, or in --check mode compare and record drift. */
function emit(path, contents) {
  if (!CHECK_ONLY) {
    writeFileSync(path, contents);
    return;
  }
  let current = null;
  try {
    current = readFileSync(path, 'utf8');
  } catch {
    // Missing file counts as drift.
  }
  if (current !== contents) drifted.push(path);
}

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../..');
const prettierConfig = (await resolveConfig(root)) ?? {};
const rawDir = join(root, 'src/styles/themes/raw');
const outCss = join(root, '../packages/design/src/components/theme-presets.css');
const outMintBoot = join(root, 'src/styles/themes/mint-saas.css');
const outDefaultBoot = join(root, 'src/styles/themes/archival-diorama.css');
const outPlainTokens = join(root, '../packages/design/src/components/tokens.css');
const outSources = join(root, 'src/styles/themes/sources/index.ts');
const outCatalog = join(root, 'src/styles/themes/catalog.generated.ts');
const externalFontsEntry = join(root, 'src/lib/runtime/externalFonts.ts');

const BASE_IDS = [
  'archival-diorama',
  'mint-saas',
  'sunset-warm',
  'violet-tech',
  'mauve-dev',
  'clay-soft',
  'cosmic-lilac',
  'retro-fps',
  'mono-gray',
  'neo-bold',
  'pastel-air',
  'rose-future',
  'pop-play',
];

const HYBRIDS = [
  { id: 'pastel-brutal', label: 'Pastel Brutal', colors: 'pastel-air', chrome: 'neo-bold' },
  { id: 'clay-sunset', label: 'Clay Sunset', colors: 'sunset-warm', chrome: 'clay-soft' },
  { id: 'mono-tech', label: 'Mono Tech', colors: 'violet-tech', chrome: 'mono-gray' },
  { id: 'cosmic-clay', label: 'Cosmic Clay', colors: 'cosmic-lilac', chrome: 'clay-soft' },
  { id: 'rose-pop', label: 'Rose Pop', colors: 'rose-future', chrome: 'pop-play' },
  { id: 'retro-mono', label: 'Retro Mono', colors: 'retro-fps', chrome: 'mono-gray' },
  { id: 'tech-sharp', label: 'Tech Sharp', colors: 'violet-tech', chrome: 'retro-fps' },
  { id: 'mauve-dream', label: 'Mauve Dream', colors: 'mauve-dev', chrome: 'pastel-air' },
];

const LABELS = {
  'archival-diorama': 'Archival Diorama',
  'mint-saas': 'Mint SaaS',
  'sunset-warm': 'Sunset Warm',
  'violet-tech': 'Violet Tech',
  'mauve-dev': 'Mauve Dev',
  'clay-soft': 'Clay Soft',
  'cosmic-lilac': 'Cosmic Lilac',
  'retro-fps': 'Retro FPS',
  'mono-gray': 'Mono Gray',
  'neo-bold': 'Neo Bold',
  'pastel-air': 'Pastel Air',
  'rose-future': 'Rose Future',
  'pop-play': 'Pop Play',
};

function normalizeCssTokenValue(value) {
  return String(value).trim().replace(/,+$/, '');
}

/* World-class font fallback chains. Every theme names its primary family; we
   always append a rich system stack so a theme whose webfont hasn't loaded
   degrades to SF Mono / system-ui instead of the browser's bare monospace. */
const SANS_FALLBACK =
  "ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
const MONO_FALLBACK =
  "ui-monospace, 'SF Mono', SFMono-Regular, 'JetBrains Mono', 'Space Mono', Menlo, Consolas, 'Liberation Mono', monospace";

/** Keep the theme's primary family, then append a strong fallback chain without duplicates. */
function withFontFallback(value, fallbackChain) {
  const splitStack = (raw) =>
    String(raw)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  const parts = splitStack(value);
  const fallbackParts = splitStack(fallbackChain);
  const seen = new Set();
  const out = [];
  for (const part of [...parts, ...fallbackParts]) {
    const key = part.replace(/^['"]|['"]$/g, '').toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(part);
  }
  return out.join(', ');
}

/* ------------------------------------------------------------------------ *
 * Google Fonts families, derived from the COMPOSED stacks
 * ------------------------------------------------------------------------ *
 *
 * These lists used to be hand-maintained in src/styles/themes/themeFonts.ts,
 * and the hybrids had drifted: a hybrid takes its colours from one base and its
 * CHROME — radius, shadows, border width and the two font stacks — from
 * another, but the hand-written table had copied the families of the COLOUR
 * base. Four hybrids therefore never downloaded a family they actually render
 * in (silent fallback to system-ui), and twelve family requests were downloads
 * of fonts no rule on the page ever names.
 *
 * Deriving the list from the same merged token objects that index.css is
 * emitted from makes that class of mistake unrepresentable: the request list
 * and the `--sans` / `--mono` the browser resolves cannot disagree, because
 * they are read from the same value.
 */

/* Keywords a browser resolves locally. A stack that begins with one of these
   names no downloadable family at all — mint-saas asks for bare `monospace`,
   so withFontFallback leaves ui-monospace in front and there is nothing to
   fetch. Families that merely APPEAR in our fallback chains (Roboto, Menlo,
   Consolas…) are deliberately absent: Roboto is a real download when a theme
   names it first, and it can only reach the front of a stack by being the
   theme's own primary. */
const LOCALLY_RESOLVED_FAMILIES = new Set([
  'ui-sans-serif',
  'ui-serif',
  'ui-monospace',
  'system-ui',
  '-apple-system',
  'blinkmacsystemfont',
  'sans-serif',
  'serif',
  'monospace',
  'cursive',
  'fantasy',
]);

/** The family a browser actually tries to download first, or null if none. */
function primaryFontFamily(stack) {
  const first = String(stack ?? '')
    .split(',')[0]
    .trim()
    .replace(/^['"]|['"]$/g, '');
  if (!first) return null;
  return LOCALLY_RESOLVED_FAMILIES.has(first.toLowerCase()) ? null : first;
}

/* Axis query per family. Google Fonts answers 400 for a weight a family does
   not publish, which drops the whole stylesheet — Ubuntu Mono ships 400/700
   only, so asking it for 500 or 600 would break the one theme that uses it.
   Entries here are exceptions to the default; the default covers every family
   the raw sheets currently name. */
const DEFAULT_FONT_AXIS = 'wght@400;500;600';
const FONT_AXES = {
  'Ubuntu Mono': 'wght@400;700',
};

/** `Plus Jakarta Sans` -> `Plus+Jakarta+Sans:wght@400;500;600`. */
function googleFontSpec(family) {
  return `${family.replace(/ /g, '+')}:${FONT_AXES[family] ?? DEFAULT_FONT_AXIS}`;
}

/* The families index.html already loads before first paint. Parsed out of the
   runtime module that builds that request rather than restated here, because a
   restatement is exactly what went stale last time: themeFonts.ts carried
   "DM Sans + Space Mono already in index.html" as a comment beside a list that
   no longer agreed with it. */
function parseBootFontFamilies(source) {
  const families = new Set();
  for (const match of source.matchAll(/[?&]family=([^&'"`\s]+)/g)) {
    families.add(match[1].split(':')[0].replace(/\+/g, ' '));
  }
  return families;
}

const BOOT_FONT_FAMILIES = parseBootFontFamilies(readFileSync(externalFontsEntry, 'utf8'));
if (BOOT_FONT_FAMILIES.size === 0) {
  throw new Error(
    `No family= parameters found in ${externalFontsEntry}. Refusing to emit a font ` +
      'catalog that re-requests every boot family; fix the parse or the URL.',
  );
}

/**
 * Families a preset must fetch: the primary sans and mono of BOTH its composed
 * token sets (rose-future swaps its sans between light and dark), minus what
 * boot already loaded, in paint order and de-duplicated.
 */
function themeFontFamilies(lightTokens, darkTokens) {
  const specs = [];
  for (const stack of [lightTokens.sans, lightTokens.mono, darkTokens.sans, darkTokens.mono]) {
    const family = primaryFontFamily(stack);
    if (!family || BOOT_FONT_FAMILIES.has(family)) continue;
    const spec = googleFontSpec(family);
    if (!specs.includes(spec)) specs.push(spec);
  }
  return specs;
}

function parseBlock(css, selector) {
  const re = new RegExp(`${selector.replace('.', '\\.')}\\s*\\{([^}]*)\\}`, 's');
  const m = css.match(re);
  const out = {};
  if (!m) return out;
  const body = m[1].replace(/\/\*[\s\S]*?\*\//g, '');
  for (const decl of body.split(';')) {
    const lm = decl.match(/^\s*(--[\w-]+)\s*:\s*([\s\S]+?)\s*$/);
    if (lm) out[lm[1]] = normalizeCssTokenValue(lm[2].replace(/\s+/g, ' '));
  }
  return out;
}

function pick(src, key, fallback = '') {
  return src[key] != null ? normalizeCssTokenValue(src[key]) : fallback;
}

function mixBg(color, pct = 16) {
  const normalized = normalizeCssTokenValue(color);
  return normalized ? `color-mix(in srgb, ${normalized} ${pct}%, transparent)` : 'transparent';
}

function linearRgb(value) {
  const hex = value.match(/^#([\da-f]{6})$/i)?.[1];
  if (hex) {
    return [0, 2, 4]
      .map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
      .map((channel) =>
        channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4,
      );
  }
  const oklch = value.match(/^oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)$/);
  if (!oklch) return null;
  const lightness = Number(oklch[1]);
  const chroma = Number(oklch[2]);
  const hue = (Number(oklch[3]) * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const lRoot = lightness + 0.3963377774 * a + 0.2158037573 * b;
  const mRoot = lightness - 0.1055613458 * a - 0.0638541728 * b;
  const sRoot = lightness - 0.0894841775 * a - 1.291485548 * b;
  const l = lRoot ** 3;
  const m = mRoot ** 3;
  const s = sRoot ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((channel) => Math.max(0, Math.min(1, channel)));
}

function relativeLuminance(value) {
  const channels = linearRgb(value);
  return channels ? 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2] : null;
}

function contrastRatio(first, second) {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  if (firstLuminance == null || secondLuminance == null) return null;
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function accessibleForeground(background, preferred) {
  const preferredRatio = contrastRatio(background, preferred);
  if (preferredRatio == null || preferredRatio >= 4.5) return preferred;
  const blackRatio = contrastRatio(background, '#000000');
  const whiteRatio = contrastRatio(background, '#ffffff');
  return (blackRatio ?? 0) >= (whiteRatio ?? 0) ? '#000000' : '#ffffff';
}

// Keep the preset hue and move only as far toward the main ink as needed.
function readableOnSurfaces(color, ink, surfaces, minimum, steps = 20) {
  const start = linearRgb(color);
  const end = linearRgb(ink);
  if (!start || !end) throw new Error(`Cannot measure ${color} or ${ink}`);
  for (let step = 0; step <= steps; step++) {
    const candidate =
      step === 0
        ? color
        : '#' +
          start
            .map((channel, i) => {
              const mixed = channel + ((end[i] - channel) * step) / steps;
              const srgb = mixed <= 0.0031308 ? 12.92 * mixed : 1.055 * mixed ** (1 / 2.4) - 0.055;
              return Math.round(srgb * 255)
                .toString(16)
                .padStart(2, '0');
            })
            .join('');
    if (surfaces.every((surface) => contrastRatio(surface, candidate) >= minimum)) return candidate;
  }
  return ink;
}

// Tertiary text sits a visible step below secondary text. Where secondary text is
// already near its own minimum, tertiary gives up some of the 5.25:1 target for that
// step, but stays above WCAG AA there and on the sidebar. Fine steps matter: at 5% of
// linear light the last step before the ink skips the whole range between the two.
const TERTIARY_STEP = 1.3;
function tertiaryText(bg, secondary, surfaces, sidebar) {
  const secondaryRatio = Math.min(...surfaces.map((s) => contrastRatio(s, secondary)));
  const minimum = Math.max(4.6, Math.min(5.25, secondaryRatio / TERTIARY_STEP));
  const onSurfaces = readableOnSurfaces(bg, secondary, surfaces, minimum, 400);
  return readableOnSurfaces(onSurfaces, secondary, [sidebar], 4.5, 400);
}

const SEMANTIC_TONES = Object.freeze({
  light: Object.freeze({
    good: '#0e7e4e',
    'good-contrast': '#ffffff',
    warn: '#ac5800',
    'warn-contrast': '#ffffff',
    bad: '#ab413e',
    'bad-contrast': '#ffffff',
  }),
  dark: Object.freeze({
    good: '#4acd8b',
    'good-contrast': '#0a2417',
    warn: '#f2af48',
    'warn-contrast': '#1f1400',
    bad: '#ea6a64',
    'bad-contrast': '#2a0806',
  }),
});

function mapSourceToAlgo(src, mode) {
  const primary = pick(src, '--primary');
  const bg = pick(src, '--background');
  const surface = pick(src, '--card');
  const muted = pick(src, '--muted');
  const surfaces = [bg, surface, muted];
  const foreground = readableOnSurfaces(
    pick(src, '--foreground'),
    mode === 'light' ? '#000000' : '#ffffff',
    surfaces,
    7.5,
  );
  const mutedFg = readableOnSurfaces(pick(src, '--muted-foreground'), foreground, surfaces, 6.0);
  const secondary = pick(src, '--secondary', muted);
  const chart1 = pick(src, '--chart-1');
  const chart3 = pick(src, '--chart-3');
  const border = pick(src, '--border');
  const ring = readableOnSurfaces(pick(src, '--ring', primary), foreground, surfaces, 3.1);
  const semantic = SEMANTIC_TONES[mode];
  const isBrutal = border === 'oklch(0 0 0)' || border === 'oklch(1 0 0)';
  const borderStrong =
    pick(src, '--border-strong') ||
    (isBrutal ? border : `color-mix(in oklab, ${foreground} 14%, ${border})`);
  const accentContrast = accessibleForeground(
    primary,
    pick(src, '--primary-foreground', '#ffffff'),
  );
  const sidebarPrimary = pick(src, '--sidebar-primary', primary);
  const sidebarPrimaryContrast = accessibleForeground(
    sidebarPrimary,
    pick(src, '--sidebar-primary-foreground', accentContrast),
  );

  return {
    bg,
    surface,
    'surface-2': muted,
    border,
    'border-strong': borderStrong,
    text: foreground,
    'text-2': mutedFg,
    'text-3': tertiaryText(bg, mutedFg, surfaces, pick(src, '--sidebar', bg)),
    accent: primary,
    'accent-bg': mixBg(primary),
    'accent-contrast': accentContrast,
    focus: ring || primary,
    'team0-bg': muted,
    'team0-stroke': border,
    'team1-bg': mixBg(chart1, 22),
    'team1-stroke': chart1,
    'team1-text': `color-mix(in srgb, ${chart1} 28%, var(--text))`,
    'team2-bg': mixBg(chart3, 22),
    'team2-stroke': chart3,
    'team2-text': `color-mix(in srgb, ${chart3} 28%, var(--text))`,
    edge: border,
    'edge-active': ring,
    'edge-clash': semantic.bad,
    ring,
    good: semantic.good,
    'good-bg': mixBg(semantic.good, 22),
    'good-contrast': semantic['good-contrast'],
    warn: semantic.warn,
    'warn-bg': mixBg(semantic.warn, 22),
    'warn-contrast': semantic['warn-contrast'],
    bad: semantic.bad,
    'bad-bg': mixBg(semantic.bad, 22),
    'bad-contrast': semantic['bad-contrast'],
    secondary,
    'secondary-foreground': accessibleForeground(
      secondary,
      pick(src, '--secondary-foreground', foreground),
    ),
    muted,
    'muted-foreground': mutedFg,
    input: pick(src, '--input', muted),
    sidebar: pick(src, '--sidebar', pick(src, '--background')),
    'sidebar-foreground': pick(src, '--sidebar-foreground', mutedFg),
    'sidebar-primary': sidebarPrimary,
    'sidebar-primary-foreground': sidebarPrimaryContrast,
    'sidebar-border': pick(src, '--sidebar-border', border),
    radius: pick(src, '--radius', '0.5rem'),
    sans: withFontFallback(pick(src, '--font-sans', ''), SANS_FALLBACK),
    mono: withFontFallback(pick(src, '--font-mono', ''), MONO_FALLBACK),
    'shadow-sm': pick(src, '--shadow-sm', '0 1px 2px hsl(0 0% 0% / 0.1)'),
    'shadow-md': pick(src, '--shadow-md', '0 2px 4px hsl(0 0% 0% / 0.12)'),
    'shadow-lg': pick(src, '--shadow-lg', '0 4px 6px hsl(0 0% 0% / 0.15)'),
    'shadow-xl': pick(src, '--shadow-xl', '0 8px 10px hsl(0 0% 0% / 0.18)'),
    'border-width': isBrutal ? '2px' : '1px',
  };
}

const COLOR_KEYS = [
  'bg',
  'surface',
  'surface-2',
  'border',
  'border-strong',
  'text',
  'text-2',
  'text-3',
  'accent',
  'accent-bg',
  'accent-contrast',
  'focus',
  'team0-bg',
  'team0-stroke',
  'team1-bg',
  'team1-stroke',
  'team1-text',
  'team2-bg',
  'team2-stroke',
  'team2-text',
  'edge',
  'edge-active',
  'edge-clash',
  'ring',
  'good',
  'good-bg',
  'good-contrast',
  'warn',
  'warn-bg',
  'warn-contrast',
  'bad',
  'bad-bg',
  'bad-contrast',
  'secondary',
  'secondary-foreground',
  'muted',
  'muted-foreground',
  'input',
  'sidebar',
  'sidebar-foreground',
  'sidebar-primary',
  'sidebar-primary-foreground',
  'sidebar-border',
];

const CHROME_KEYS = [
  'radius',
  'sans',
  'mono',
  'shadow-sm',
  'shadow-md',
  'shadow-lg',
  'shadow-xl',
  'border-width',
];

function splitTokens(tokens) {
  const colors = {};
  const chrome = {};
  for (const k of COLOR_KEYS) colors[k] = tokens[k];
  for (const k of CHROME_KEYS) chrome[k] = tokens[k];
  return { colors, chrome };
}

function mergeTokens(colors, chrome) {
  return { ...colors, ...chrome };
}

function tokensToCssVars(tokens) {
  return Object.entries(tokens)
    .map(([k, v]) => `  --${k}: ${normalizeCssTokenValue(v)};`)
    .join('\n');
}

function emitBlock(selector, tokens) {
  return `${selector} {\n${tokensToCssVars(tokens)}\n}`;
}

const parsed = {};
for (const id of BASE_IDS) {
  const css = readFileSync(join(rawDir, `${id}.css`), 'utf8');
  const light = parseBlock(css, ':root');
  const dark = parseBlock(css, '.dark');
  const lightAlgo = mapSourceToAlgo(light, 'light');
  const darkAlgo = mapSourceToAlgo(Object.keys(dark).length ? dark : light, 'dark');
  parsed[id] = {
    light: splitTokens(lightAlgo),
    dark: splitTokens(darkAlgo),
    swatch: light['--primary'] || lightAlgo.accent,
  };
}

const cssParts = ['/* Generated by scripts/generate-themes.mjs — do not edit by hand */', ''];

const sourcesExport = {};

for (const id of BASE_IDS) {
  const { light, dark, swatch } = parsed[id];
  const lightMerged = mergeTokens(light.colors, light.chrome);
  const darkMerged = mergeTokens(dark.colors, dark.chrome);
  cssParts.push(`/* ${LABELS[id]} */`);
  cssParts.push(emitBlock(`:root[data-theme='${id}']`, lightMerged));
  cssParts.push(emitBlock(`:root.dark[data-theme='${id}']`, darkMerged));
  cssParts.push('');
  sourcesExport[id] = { light: lightMerged, dark: darkMerged, swatch };
}

for (const h of HYBRIDS) {
  const colorSrc = parsed[h.colors];
  const chromeSrc = parsed[h.chrome];
  const lightMerged = mergeTokens(colorSrc.light.colors, chromeSrc.light.chrome);
  const darkMerged = mergeTokens(colorSrc.dark.colors, chromeSrc.dark.chrome);
  cssParts.push(`/* ${h.label} */`);
  cssParts.push(emitBlock(`:root[data-theme='${h.id}']`, lightMerged));
  cssParts.push(emitBlock(`:root.dark[data-theme='${h.id}']`, darkMerged));
  cssParts.push('');
  sourcesExport[h.id] = { light: lightMerged, dark: darkMerged, swatch: colorSrc.swatch };
}

emit(
  outCss,
  await format(cssParts.join('\n'), { ...prettierConfig, filepath: outCss, parser: 'css' }),
);

// First-paint boot stylesheet: default archival-diorama only (full pack loads after mount).
const defaultPreset = parsed['archival-diorama'];
const defaultBoot = [
  '/* Generated by scripts/generate-themes.mjs — default theme for first paint */',
  '',
  emitBlock(
    `:root, :root[data-theme='archival-diorama']`,
    mergeTokens(defaultPreset.light.colors, defaultPreset.light.chrome),
  ),
  emitBlock(
    `:root.dark, :root.dark[data-theme='archival-diorama']`,
    mergeTokens(defaultPreset.dark.colors, defaultPreset.dark.chrome),
  ),
  '',
].join('\n');
emit(
  outDefaultBoot,
  await format(defaultBoot, { ...prettierConfig, filepath: outDefaultBoot, parser: 'css' }),
);

// Keep mint-saas boot sheet generated for callers that reference it directly.
const mint = parsed['mint-saas'];
const mintBoot = [
  '/* Generated by scripts/generate-themes.mjs — mint-saas preset sheet */',
  '',
  emitBlock(
    `:root, :root[data-theme='mint-saas']`,
    mergeTokens(mint.light.colors, mint.light.chrome),
  ),
  emitBlock(
    `:root.dark, :root.dark[data-theme='mint-saas']`,
    mergeTokens(mint.dark.colors, mint.dark.chrome),
  ),
  '',
].join('\n');
emit(
  outMintBoot,
  await format(mintBoot, { ...prettierConfig, filepath: outMintBoot, parser: 'css' }),
);

// The neutral palette for tools that cannot load the app's themes (extensions, local tools).
// One value per token through light-dark(), under a prefix so a tool's own names stay free.
const PLAIN_TOKENS = [
  ...['bg', 'surface', 'surface-2', 'border', 'border-strong', 'text', 'text-2', 'text-3'],
  ...['accent', 'accent-contrast', 'focus', 'good', 'good-contrast', 'warn', 'warn-contrast'],
  ...['bad', 'bad-contrast'],
];
const plainTokens = [
  '/* Generated by web/scripts/generators/generate-themes.mjs — neutral palette for tools without themes. Set color-scheme to choose a mode. */',
  '',
  ':root {',
  ...PLAIN_TOKENS.map((name) => {
    const [light, dark] = [mint.light.colors[name], mint.dark.colors[name]].map((value) =>
      normalizeCssTokenValue(value),
    );
    return `  --lb-${name}: ${light === dark ? light : `light-dark(${light}, ${dark})`};`;
  }),
  '}',
  '',
].join('\n');
emit(
  outPlainTokens,
  await format(plainTokens, { ...prettierConfig, filepath: outPlainTokens, parser: 'css' }),
);

const ts = `/** Auto-generated by scripts/generate-themes.mjs */\nimport type { AlgoTokens } from '../mapTokens';\n\nexport type ThemeSource = {\n  light: AlgoTokens;\n  dark: AlgoTokens;\n  swatch: string;\n};\n\nexport const themeSources: Record<string, ThemeSource> = ${JSON.stringify(sourcesExport, null, 2)};\n`;
emit(
  outSources,
  await format(ts, { ...prettierConfig, filepath: outSources, parser: 'typescript' }),
);

/* ---------------------------------------------------------------------- *
 * catalog.generated.ts — the boot-safe half
 * ---------------------------------------------------------------------- */

const catalogIds = [...BASE_IDS, ...HYBRIDS.map((hybrid) => hybrid.id)];
const catalogLabels = {
  ...LABELS,
  ...Object.fromEntries(HYBRIDS.map((hybrid) => [hybrid.id, hybrid.label])),
};

/** `['a', 'b']` as the body of an `as const` array literal. */
function tsIdList(ids) {
  return ids.map((id) => `  '${id}',`).join('\n');
}

/** `'key': value,` lines for a record literal, in catalog order. */
function tsRecordBody(ids, valueFor) {
  return ids.map((id) => `  '${id}': ${valueFor(id)},`).join('\n');
}

const catalogTs = `/**
 * Auto-generated by scripts/generate-themes.mjs — do not edit by hand.
 *
 * The boot-safe half of the theme catalog: preset ids, their display names and
 * the Google Fonts families each one needs beyond the set index.html already
 * requests. No swatches and no './sources' import — scripts/check-boot-imports.mjs
 * bans styles/themes/sources from the HTML-splash graph, and the eager settings
 * sync needs the ids there. registry.ts derives swatches from ./sources instead.
 *
 * The font lists are read off the SAME composed token objects that index.css is
 * emitted from, so a preset can never request a family its own '--sans' /
 * '--mono' do not name (which is what the hand-maintained table got wrong for
 * every hybrid: a hybrid's fonts come from its chrome base, not its colour base).
 */

export const BASE_THEME_IDS = [
${tsIdList(BASE_IDS)}
] as const;

export const HYBRID_THEME_IDS = [
${tsIdList(HYBRIDS.map((hybrid) => hybrid.id))}
] as const;

export type BaseThemeId = (typeof BASE_THEME_IDS)[number];
export type HybridThemeId = (typeof HYBRID_THEME_IDS)[number];
export type ThemeCatalogId = BaseThemeId | HybridThemeId;

/** Human label for every preset, in picker order. */
export const THEME_LABELS: Readonly<Record<ThemeCatalogId, string>> = {
${tsRecordBody(catalogIds, (id) => `'${catalogLabels[id]}'`)}
};

/**
 * Google Fonts \`family=\` specs a preset must fetch when it is applied, in
 * paint order: light sans, light mono, dark sans, dark mono, de-duplicated,
 * minus the families index.html already loaded. An empty list means the preset
 * renders entirely in boot or locally-resolved families.
 */
export const THEME_FONT_FAMILIES: Readonly<Record<ThemeCatalogId, readonly string[]>> = {
${tsRecordBody(catalogIds, (id) =>
  JSON.stringify(themeFontFamilies(sourcesExport[id].light, sourcesExport[id].dark)),
)}
};
`;

emit(
  outCatalog,
  await format(catalogTs, { ...prettierConfig, filepath: outCatalog, parser: 'typescript' }),
);

if (CHECK_ONLY) {
  if (drifted.length > 0) {
    console.error('\u2717 generated theme files are stale:');
    for (const file of drifted) console.error(`  ${file}`);
    console.error('  Run `npm --prefix web run generate-themes` and commit the result.');
    process.exit(1);
  }
  console.log('\u2713 generated theme files match their sources');
} else {
  console.log(`Wrote ${outCss}`);
  console.log(`Wrote ${outDefaultBoot}`);
  console.log(`Wrote ${outMintBoot}`);
  console.log(`Wrote ${outPlainTokens}`);
  console.log(`Wrote ${outSources}`);
  console.log(`Wrote ${outCatalog}`);
  console.log(
    `Themes: ${BASE_IDS.length} base + ${HYBRIDS.length} hybrids = ${BASE_IDS.length + HYBRIDS.length}`,
  );
}
