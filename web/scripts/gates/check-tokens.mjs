#!/usr/bin/env node
/** Grep-based guard for banned layout/typography literals outside token files. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkFiles } from '@linearbits/arch-tools/walkFiles';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const src = join(root, 'src');
const generatedThemesPath = join(src, '../../packages/design/src/components/theme-presets.css');
const mintBootPath = join(src, 'styles/themes/mint-saas.css');
const tokenLayerPath = join(src, 'styles/tokens.css');
const colorBlindLayerPath = join(src, 'styles/theme-cb-layer.css');

/**
 * Files that DEFINE a token layer, and so are exempt from every rule below.
 *
 * `src/styles/theme.css` was on this list until the token layer moved out into
 * `src/styles/tokens.css`. It was an 18,244-line file of which the first 263
 * were tokens, so the exemption covered 17,980 lines of ordinary component CSS
 * — by a wide margin the least policed stylesheet in the repo, and the one
 * place `color: #fff` on a themeable surface could sit unseen. theme.css is
 * now scanned like every other sheet and carries its measured count in
 * COLOR_LITERAL_BASELINE below. Keep this list to sheets and modules whose
 * literals are the token definitions themselves.
 */
const TOKEN_FILES = new Set([
  'src/core/nodeTokens.ts',
  'src/surfaces/collaboration/canvas/ui/canvasTokens.ts',
  'src/styles/tokens.css',
  'src/index.css',
]);

const BANNED = [
  { re: /\bSIDEBAR_WIDE_W\s*=\s*400\b/g, label: 'SIDEBAR_WIDE_W = 400' },
  { re: /\bSIDE_DOCK_WIDTH\s*=\s*400\b/g, label: 'SIDE_DOCK_WIDTH = 400' },
  { re: /minWidth:\s*320\b/g, label: 'minWidth: 320' },
  { re: /minHeight:\s*280\b/g, label: 'minHeight: 280' },
];

function relativePath(file) {
  return relative(root, file).replace(/\\/g, '/');
}

const hits = [];
for (const file of walkFiles(src, (_p, name) => /\.(tsx?|css)$/.test(name))) {
  const rel = relativePath(file);
  if (TOKEN_FILES.has(rel)) continue;
  const content = readFileSync(file, 'utf8');
  for (const { re, label } of BANNED) {
    re.lastIndex = 0;
    const matches = content.match(re);
    if (matches) hits.push({ file: rel, label, count: matches.length });
  }
}

/**
 * Raw colour literals in a property value on a themed surface.
 *
 * The gate had no colour rule at all, which is why prod surfaces accumulated
 * `color: #fff` against a themeable background — unreadable on a light accent,
 * and invisible to both the theme switcher and the colourblind layer.
 *
 * Deliberately narrow, because most hex in these files is legitimate:
 *   - `--book-paper: #f7f0df` and friends DEFINE a local token layer, which is
 *     the intended pattern rather than a bypass;
 *   - `var(--warn, #d97706)` is a fallback for a token that may be absent;
 *   - the files below are fixed brand palettes by design.
 * So this matches only a raw literal sitting directly in a property value.
 */
const COLOR_LITERAL_EXEMPT_FILES = new Set([
  // Generated theme definitions — literals are the whole point.
  'src/styles/themes/index.css',
  'src/styles/themes/mint-saas.css',
  'src/styles/theme-cb-layer.css',
  // Local paper-palette token layer for the book surfaces.
  'src/surfaces/learning/book/book-chrome.css',
  // Memory House studio: a fixed paper palette. Its root paints its own light
  // background and every surface inside is hardcoded to match, so these text
  // colours sit on known backgrounds in every theme — the same reason the book
  // surfaces are exempt, not colour left unthemed by mistake.
  'src/surfaces/learning/learn/memory-alphabet/memory-alphabet-house.css',
  // SVG props in the authored story scenes: illustration fills, not UI colour.
  'src/surfaces/learning/learn/memory-alphabet/memory-alphabet-scene-stories.css',
  // Tailwind v3's preflight colours (gray-200 borders, gray-400 placeholders),
  // restored verbatim under v4 so markup written against them looks the same.
  'src/styles/tailwind-preflight-compat.css',
]);

/**
 * A bare literal as the ENTIRE value of a colour-bearing property.
 *
 * Narrow on purpose. `color-mix(…, #fff)` and gradient stops are shading
 * operations on a token, not substitutes for one, and flagging them buries the
 * real defect in ~80 lines of noise. What actually breaks a theme is
 * `color: #fff` sitting on a themeable background — foreground and background
 * drift apart, and neither the theme switcher nor the colourblind layer can
 * reach it.
 */
const COLOR_PROPS = 'color|background-color|border-color|outline-color|fill|stroke|caret-color';
const COLOR_LITERAL = new RegExp(
  String.raw`^\s*(?:${COLOR_PROPS})\s*:\s*(#[0-9a-fA-F]{3,8})\s*(?:!important\s*)?;`,
  'gm',
);

/**
 * Known debt, tracked and shrinking — the same shape `check:boundaries` and
 * `check:circular` use. New violations fail this gate immediately; the existing
 * ones are recorded per file so a count can only go down. Lower a number when
 * you fix one; the gate fails if a file drifts above its entry OR if an entry is
 * now higher than reality (so the baseline cannot rot).
 */
/**
 * Experiments Lab sheets that genuinely never reach a production build, named
 * one by one instead of by directory prefix.
 *
 * This was `rel.startsWith('src/surfaces/labs/experiments/')` — a blanket pass on the
 * strength of the directory's name. The name was not true: roughly 11,900 lines
 * under `src/surfaces/labs/experiments` were imported by shipped learner surfaces, two
 * of the sheets the prefix waved through (the DP memory scene and the Data
 * Structures Cabin gallery) painted the Problem Studio aside and the
 * locked-problem wall in production, and nothing would have said so. Those
 * modules now live in `src/surfaces/learning/learn/memory-scenes` and are scanned like any
 * other sheet.
 *
 * A prefix cannot express "dev-only" — only a route gate can, and only a list
 * can be checked. Every entry here is asserted against disk below, so a deleted
 * sheet fails the gate rather than silently exempting nothing, and a NEW lab
 * sheet is scanned by default: exempting it means adding it here and answering
 * "does this ship?" out loud. The list may only shrink.
 */
const DEV_ONLY_LAB_FILES = new Set([
  'src/surfaces/labs/experiments/ExperimentProjectSidebar.css',
  'src/surfaces/labs/experiments/ExperimentsPage.css',
  'src/surfaces/labs/experiments/algorithms/AlgorithmMotionPage.css',
  'src/surfaces/labs/experiments/chess-puzzle/ChessPuzzlePage.css',
  'src/surfaces/labs/experiments/data-structure-memory/DataStructureMemoryHubPage.css',
  'src/surfaces/labs/experiments/data-structure-memory/MemoryGuideRail.css',
  'src/surfaces/labs/experiments/data-structure-memory/PencilRing.css',
  'src/surfaces/labs/experiments/design/DesignProblemsPage.css',
  'src/surfaces/labs/experiments/dp-mind-map/DpMindMapPage.css',
  'src/surfaces/labs/experiments/experiments-chrome.css',
  'src/surfaces/labs/experiments/memorize-array/MemorizeArrayPage.css',
  'src/surfaces/labs/experiments/memorize-dp/MemorizeDpPage.css',
  'src/surfaces/labs/experiments/memory-hub/MemoryHubPage.css',
  'src/surfaces/labs/experiments/pattern-previews/PatternPreviewScene.css',
  'src/surfaces/labs/experiments/pattern-previews/PatternPreviewsPage.css',
  'src/surfaces/labs/experiments/tokenizers/tokenizer-lab.css',
  'src/surfaces/labs/experiments/topological-sort/TopologicalSortPage.css',
  'src/surfaces/labs/experiments/topology/TopologyAnatomyPage.css',
]);

const COLOR_LITERAL_BASELINE = {};

/**
 * Every path this gate names by hand, asserted against disk.
 *
 * A rotted path is invisible: the file it meant to exempt silently rejoins the
 * scan, and a baseline entry for a deleted file silently permits nothing. Both
 * `TOKEN_FILES` entries for the canvas token modules had rotted this way when
 * the files moved into `nodes/` and `ui/`. Same failure shape as the manifest
 * assertion in check-boundaries.mjs, so the list can only describe reality.
 */
const declaredPaths = [
  ...[...TOKEN_FILES].map((rel) => ['TOKEN_FILES', rel]),
  ...[...COLOR_LITERAL_EXEMPT_FILES].map((rel) => ['COLOR_LITERAL_EXEMPT_FILES', rel]),
  ...Object.keys(COLOR_LITERAL_BASELINE).map((rel) => ['COLOR_LITERAL_BASELINE', rel]),
  ...[...DEV_ONLY_LAB_FILES].map((rel) => ['DEV_ONLY_LAB_FILES', rel]),
];
const rotted = declaredPaths.filter(([, rel]) => !existsSync(join(root, rel)));
if (rotted.length) {
  console.error('check-tokens: declared path(s) missing from disk — fix or remove the entry:\n');
  for (const [list, rel] of rotted) console.error(`  ${list}: ${rel}`);
  process.exit(1);
}

const colorLiteralCounts = new Map();
for (const file of walkFiles(src, (_p, name) => /\.css$/.test(name))) {
  const rel = relativePath(file);
  if (TOKEN_FILES.has(rel) || COLOR_LITERAL_EXEMPT_FILES.has(rel)) continue;
  // Dev-only lab sheets never ship; they are not worth churning. Named, not
  // prefixed — see DEV_ONLY_LAB_FILES for why the prefix was a false claim.
  if (DEV_ONLY_LAB_FILES.has(rel)) continue;
  const content = readFileSync(file, 'utf8');
  COLOR_LITERAL.lastIndex = 0;
  let match;
  while ((match = COLOR_LITERAL.exec(content)) != null) {
    const line = content.slice(0, match.index).split('\n').length;
    const found = colorLiteralCounts.get(rel) ?? [];
    found.push({ line, value: match[1] });
    colorLiteralCounts.set(rel, found);
  }
}

for (const [rel, found] of colorLiteralCounts) {
  const allowed = COLOR_LITERAL_BASELINE[rel] ?? 0;
  if (found.length <= allowed) continue;
  for (const { line, value } of found.slice(allowed)) {
    hits.push({
      file: `${rel}:${line}`,
      label: `raw colour literal \`${value}\` — use a semantic token so the theme and colourblind layer can reach it`,
      count: 1,
    });
  }
}

for (const [rel, allowed] of Object.entries(COLOR_LITERAL_BASELINE)) {
  const actual = colorLiteralCounts.get(rel)?.length ?? 0;
  if (actual < allowed) {
    hits.push({
      file: rel,
      label: `colour-literal baseline is stale: allows ${allowed}, found ${actual} — lower it in scripts/gates/check-tokens.mjs`,
      count: 1,
    });
  }
}

if (hits.length) {
  console.error('check-tokens: banned literals outside token files:\n');
  for (const h of hits) {
    console.error(`  ${h.file}: ${h.label}${h.count > 1 ? ` (${h.count} matches)` : ''}`);
  }
  process.exit(1);
}

const REQUIRED_SEMANTIC_TOKENS = [
  'accent-contrast',
  'focus',
  'good',
  'good-bg',
  'good-contrast',
  'warn',
  'warn-bg',
  'warn-contrast',
  'bad',
  'bad-bg',
  'bad-contrast',
];

const EXPECTED_SEMANTICS = Object.freeze({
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

function parseVars(block) {
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1], match[2].trim()]),
  );
}

function assertToken(condition, message) {
  if (!condition) {
    console.error(`check-tokens: ${message}`);
    process.exit(1);
  }
}

function assertRequired(vars, label) {
  for (const token of REQUIRED_SEMANTIC_TOKENS) {
    assertToken(Boolean(vars[token]), `${label} is missing --${token}`);
  }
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
  if (!channels) return null;
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** `color-mix(in oklab, first share%, second)` as linear RGB. */
function mixOklab(first, second, share) {
  const lab = (value) => {
    const [r, g, b] = linearRgb(value);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  };
  const [from, to] = [lab(first), lab(second)];
  const [L, a, b] = from.map((channel, i) => channel * share + to[i] * (1 - share));
  const hue = ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
  return `oklch(${[L, Math.hypot(a, b), hue].map((part) => part.toFixed(6)).join(' ')})`;
}

function contrastRatio(first, second) {
  const firstLuminance = relativeLuminance(first);
  const secondLuminance = relativeLuminance(second);
  if (firstLuminance == null || secondLuminance == null) return null;
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

function assertForegroundContrast(vars, background, foreground, label) {
  const ratio = contrastRatio(vars[background], vars[foreground]);
  assertToken(ratio != null, `${label} must use measurable ${background}/${foreground} colors`);
  assertToken(ratio >= 4.5, `${label} --${foreground} must meet 4.5:1 on --${background}`);
}

function assertStatusContrast(vars, label) {
  for (const status of ['good', 'warn', 'bad']) {
    const fill = vars[status];
    const foreground = vars[`${status}-contrast`];
    if (!/^#[\da-f]{6}$/i.test(fill) || !/^#[\da-f]{6}$/i.test(foreground)) continue;
    assertToken(
      contrastRatio(fill, foreground) >= 4.5,
      `${label} --${status}-contrast must meet 4.5:1 on --${status}`,
    );
  }
}

const appearanceLayer = readFileSync(colorBlindLayerPath, 'utf8');
const moreContrast = Object.fromEntries(
  [
    ...(appearanceLayer.match(/\[data-contrast='more'\][^{]*\{([^}]*)\}/s)?.[1] ?? '').matchAll(
      /--([\w-]+):\s*color-mix\(in oklab, var\(--text\) (\d+)%, var\(--bg\)\)/g,
    ),
  ].map((match) => [match[1], Number(match[2]) / 100]),
);
for (const [token, source] of [
  ['edge', 'border'],
  ['input', 'border-control'],
  ['muted-foreground', 'text-3'],
]) {
  assertToken(
    new RegExp(
      `\\[data-contrast='more'\\][^{]*\\{[^}]*--${token}: var\\(--${source}\\);`,
      's',
    ).test(appearanceLayer),
    `more contrast must point --${token} at --${source}`,
  );
}
const MORE_CONTRAST_FLOOR = { 'text-2': 6.5, 'text-3': 5.8, 'border-control': 3 };
for (const token of Object.keys(MORE_CONTRAST_FLOOR)) {
  assertToken(
    Boolean(moreContrast[token]),
    `more contrast must mix --${token} from --text and --bg`,
  );
}

assertToken(
  moreContrast['border-control-hover'] > moreContrast['border-control'],
  'more contrast must keep --border-control-hover stronger than --border-control',
);

const moreContrastBrand =
  Number(
    appearanceLayer.match(
      /--border-brand:\s*color-mix\(in oklab, var\(--accent\) (\d+)%, var\(--text\)\)/,
    )?.[1],
  ) / 100;
assertToken(
  moreContrastBrand > 0,
  'more contrast must mix --border-brand from --accent and --text',
);

const generatedThemes = readFileSync(generatedThemesPath, 'utf8');
const themeBlocks = [
  ...generatedThemes.matchAll(/:root(\.dark)?\[data-theme='([^']+)'\]\s*\{([^}]*)\}/gs),
];
const modesByTheme = new Map();

for (const block of themeBlocks) {
  const mode = block[1] ? 'dark' : 'light';
  const id = block[2];
  const vars = parseVars(block[3]);
  const label = `${id} ${mode}`;
  const expected = EXPECTED_SEMANTICS[mode];
  assertRequired(vars, label);
  assertStatusContrast(vars, label);
  assertForegroundContrast(vars, 'accent', 'accent-contrast', label);
  assertForegroundContrast(vars, 'sidebar-primary', 'sidebar-primary-foreground', label);
  assertForegroundContrast(vars, 'secondary', 'secondary-foreground', label);
  assertForegroundContrast(vars, 'sidebar', 'sidebar-foreground', label);
  assertForegroundContrast(vars, 'muted', 'muted-foreground', label);
  assertForegroundContrast(vars, 'sidebar', 'text-3', label);
  assertToken(
    contrastRatio(vars['text-2'], vars['text-3']) >= 1.08,
    `${label} --text-3 must be a visible step from --text-2`,
  );
  const chosenEdge = mixOklab(vars.accent, vars.text, moreContrastBrand);
  for (const surface of ['bg', 'surface', 'surface-2']) {
    const ratio = contrastRatio(chosenEdge, vars[surface]);
    assertToken(
      ratio >= 3,
      `${label} more-contrast --border-brand is ${ratio?.toFixed(2)}:1 on --${surface}, below 3:1`,
    );
  }
  for (const [token, floor] of Object.entries(MORE_CONTRAST_FLOOR)) {
    const mixed = mixOklab(vars.text, vars.bg, moreContrast[token]);
    for (const surface of ['bg', 'surface', 'surface-2']) {
      const ratio = contrastRatio(mixed, vars[surface]);
      assertToken(
        ratio >= floor,
        `${label} more-contrast --${token} is ${ratio?.toFixed(2)}:1 on --${surface}, below ${floor}:1`,
      );
    }
  }
  for (const surface of ['bg', 'surface', 'surface-2']) {
    for (const text of ['text', 'text-2', 'text-3']) {
      assertForegroundContrast(vars, surface, text, label);
    }
    assertToken(
      contrastRatio(vars[surface], vars.focus) >= 3,
      `${label} --focus must meet 3:1 on --${surface}`,
    );
  }
  for (const [token, value] of Object.entries(expected)) {
    assertToken(vars[token] === value, `${label} --${token} must be ${value}`);
  }
  assertToken(vars.focus === vars.ring, `${label} --focus must follow --ring`);
  assertToken(vars['edge-clash'] === vars.bad, `${label} --edge-clash must follow --bad`);
  assertToken(
    vars['team1-text']?.includes(vars['team1-stroke']),
    `${label} team 1 text must share its stroke hue`,
  );
  assertToken(
    vars['team2-text']?.includes(vars['team2-stroke']),
    `${label} team 2 text must share its stroke hue`,
  );
  assertToken(
    !vars['text-3']?.includes('transparent'),
    `${label} tertiary text must stay opaque across nested surfaces`,
  );
  const modes = modesByTheme.get(id) ?? new Set();
  modes.add(mode);
  modesByTheme.set(id, modes);
}

assertToken(modesByTheme.size > 0, 'generated theme pack has no preset blocks');
for (const [id, modes] of modesByTheme) {
  assertToken(modes.has('light') && modes.has('dark'), `${id} must provide light and dark tokens`);
}

const mintBoot = readFileSync(mintBootPath, 'utf8');
const mintBlocks = [
  ...mintBoot.matchAll(/:root(\.dark)?\[data-theme='mint-saas'\]\s*\{([^}]*)\}/gs),
];
assertToken(mintBlocks.length === 2, 'first-paint mint theme must provide light and dark blocks');
for (const block of mintBlocks) {
  const mode = block[1] ? 'dark' : 'light';
  const bootVars = parseVars(block[2]);
  const fullBlock = themeBlocks.find(
    (candidate) => candidate[2] === 'mint-saas' && (candidate[1] ? 'dark' : 'light') === mode,
  );
  assertToken(Boolean(fullBlock), `full theme pack is missing mint-saas ${mode}`);
  assertToken(
    JSON.stringify(bootVars) === JSON.stringify(parseVars(fullBlock[3])),
    `first-paint mint-saas ${mode} tokens differ from the full pack`,
  );
}

/**
 * The base token layer — the values in force before any `[data-theme]` preset
 * or the colour-blind layer overrides them, and therefore what a surface sees
 * during the window before theme hydration.
 *
 * Read from `styles/tokens.css`, which this used to read from `styles/theme.css`
 * while the token blocks and 17,980 lines of component CSS shared one file. The
 * two root-block matches below are the reason the move has to be made here as
 * well: `[^}]*` stops at the first closing brace, so pointed at the component
 * half they would silently capture the first component rule's declarations
 * instead — and `parseVars` of a rule with no custom properties returns `{}`,
 * which reads as "the light tokens are missing" rather than "the gate is
 * looking in the wrong file". Hence the explicit presence assertions: a future
 * move of these blocks fails by name instead of by symptom.
 */
const tokenLayer = readFileSync(tokenLayerPath, 'utf8');
const lightBlock = tokenLayer.match(/:root\s*\{([^}]*)\}/s)?.[1];
const darkBlock = tokenLayer.match(/:root\.dark\s*\{([^}]*)\}/s)?.[1];
assertToken(Boolean(lightBlock), 'styles/tokens.css has no light root token block');
assertToken(Boolean(darkBlock), 'styles/tokens.css has no dark root token block');
for (const [mode, vars] of [
  ['light', parseVars(lightBlock ?? '')],
  ['dark', parseVars(darkBlock ?? '')],
]) {
  assertRequired(vars, `token layer ${mode}`);
  assertForegroundContrast(vars, 'accent', 'accent-contrast', `token layer ${mode}`);
  assertToken(vars.focus === 'var(--ring)', `token layer ${mode} --focus must alias --ring`);
  assertToken(
    vars['edge-clash'] === 'var(--bad)',
    `token layer ${mode} --edge-clash must alias --bad`,
  );
}

const colorBlindLayer = appearanceLayer;
const cbLight = parseVars(
  colorBlindLayer.match(/:root\.cb\[data-theme\]\s*\{([^}]*)\}/s)?.[1] ?? '',
);
const cbDark = parseVars(
  colorBlindLayer.match(/:root\.cb\.dark\[data-theme\]\s*\{([^}]*)\}/s)?.[1] ?? '',
);
for (const [mode, vars] of [
  ['light', cbLight],
  ['dark', cbDark],
]) {
  assertRequired(vars, `color-blind ${mode}`);
  assertStatusContrast(vars, `color-blind ${mode}`);
  assertForegroundContrast(vars, 'accent', 'accent-contrast', `color-blind ${mode}`);
  assertToken(vars.focus === vars.ring, `color-blind ${mode} --focus must follow --ring`);
  assertToken(
    new Set([vars.good, vars.warn, vars.bad]).size === 3,
    `color-blind ${mode} statuses must remain distinguishable`,
  );
}

console.log('check-tokens: ok');
