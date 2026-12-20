/**
 * Generates plugin META + course defs.
 *
 * Primary source: `packages/anim-animations/manifest.json` for PLUGIN_META.
 * Course defs still built by importing group modules from @linear-anim/animations
 * (via thin shims under src/plugins/*).
 *
 * Run: `npm run build-plugin-meta`  (check: `--check`).
 */
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { emit, parseArgs } from '../lib/generated.mjs';
import type { ProblemPlugin } from '@/core/types';
import type { CourseDef } from '@/content/types';
import {
  builtInCourseSources,
  builtInFoundationAliases,
  courseLessonLeafCategories,
} from '@/content/builtInCourseSources';
import {
  getPackAnimationMeta,
  getPackProblemStudy,
  packAnimations,
  packVariants,
} from '@/core/packAnimations';
import { DISCOVERED_NPM_PACKS } from '@/lib/_generated/discoveredPacks';
// Not `installedPacks`: that module reads `packActivation`, which is written here.
import {
  installedPluginPacks,
  isRegisteredPackActive,
  packCourseNavigation,
} from '@/lib/extensions/installedPackContent';
import { inTreePlatformModules } from '@/lib/extensions/inTreeModules';
import { installedTrackId } from '@/lib/extensions/languageCoursePacks';
import { moduleActivationFlags } from '../lib/moduleActivation.mts';
// `@linear-anim/animations` ships its own copy of the content types, in which a
// course's nested `ItemDef.kind` is `string` where the app's is the `ItemKind`
// union. The objects are the same objects; only the two declarations differ.
// The emitted `courses.ts` re-declares them as the app's `CourseDef[]` and the
// `src` program checks that assertion for real, so this adapter accepts either
// spelling rather than asserting a compatibility that does not hold.
import type { CourseDef as AnimationsCourseDef } from '@linear-anim/animations/src/content/types';
import type { PluginGroup } from '@/plugins';
import { curatedPlugins } from '@/plugins';
import { importedPlugins, importedCourses } from '@linear-anim/animations/src/imported';
import { IMPORTED_DATA } from '@linear-anim/animations/src/imported/manifest';
import { prepPlugins, prepCourses } from '@linear-anim/animations/src/imported/prep';
import { PREP_DATA } from '@linear-anim/animations/src/imported/prepManifest';

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, '..', '..', 'src', 'plugins', '_generated');
const ANIM_MANIFEST = resolve(here, '../../../packages/anim-animations/manifest.json');

export interface PluginGroupAdapter {
  group: PluginGroup;
  plugins: ProblemPlugin<any, any>[];
  courses?: CourseDef[] | AnimationsCourseDef[];
  courseId?: string;
  browseCategories?: unknown[];
}

const GROUP_ADAPTERS: PluginGroupAdapter[] = [
  { group: 'curated', plugins: curatedPlugins },
  { group: 'imported', plugins: importedPlugins, courses: importedCourses },
  { group: 'prep', plugins: prepPlugins, courses: prepCourses },
];

interface MetaEntry {
  id: string;
  title: string;
  number?: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  tags: string[];
  summary: string;
  pattern?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
  group: PluginGroup;
}

function cleanText(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

const sourcePatternById = new Map<string, string>(
  [...IMPORTED_DATA, ...PREP_DATA]
    .map((entry) => [cleanText(entry.id), cleanText(entry.pattern)] as const)
    .filter(([id, pattern]) => id && pattern),
);

function normalizeDifficulty(value: unknown): MetaEntry['difficulty'] {
  return value === 'Easy' || value === 'Hard' ? value : 'Medium';
}

function normalizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of tags) {
    const next = cleanText(tag).toLowerCase();
    if (!next || seen.has(next)) continue;
    seen.add(next);
    out.push(next);
  }
  return out;
}

function metasFromManifest(): MetaEntry[] | null {
  if (!existsSync(ANIM_MANIFEST)) return null;
  const raw = JSON.parse(readFileSync(ANIM_MANIFEST, 'utf8')) as {
    animations: Array<{
      id: string;
      title: string;
      number?: string;
      difficulty?: string;
      tags?: string[];
      summary?: string;
      pattern?: string;
      timeComplexity?: string;
      spaceComplexity?: string;
      group?: string;
      tier?: string;
    }>;
  };
  const seen = new Set<string>();
  const metas: MetaEntry[] = [];
  for (const a of raw.animations) {
    const id = cleanText(a.id);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const group = (a.group || a.tier || 'curated') as PluginGroup;
    metas.push({
      id,
      title: cleanText(a.title) || id,
      ...(cleanText(a.number) ? { number: cleanText(a.number) } : {}),
      difficulty: normalizeDifficulty(a.difficulty),
      tags: normalizeTags(a.tags),
      summary: cleanText(a.summary),
      ...(cleanText(a.pattern) ? { pattern: cleanText(a.pattern) } : {}),
      ...(cleanText(a.timeComplexity) ? { timeComplexity: cleanText(a.timeComplexity) } : {}),
      ...(cleanText(a.spaceComplexity) ? { spaceComplexity: cleanText(a.spaceComplexity) } : {}),
      group,
    });
  }
  return metas;
}

function metasFromAdapters(): MetaEntry[] {
  const metas: MetaEntry[] = [];
  const seen = new Set<string>();
  for (const { group, plugins } of GROUP_ADAPTERS) {
    for (const p of plugins) {
      const m = p.meta;
      const id = cleanText(m.id);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      metas.push({
        id,
        title: cleanText(m.title) || id,
        ...(cleanText(m.number) ? { number: cleanText(m.number) } : {}),
        difficulty: normalizeDifficulty(m.difficulty),
        tags: normalizeTags(m.tags),
        summary: cleanText(m.summary),
        ...(sourcePatternById.get(id) ? { pattern: sourcePatternById.get(id) } : {}),
        ...(cleanText(m.timeComplexity) ? { timeComplexity: cleanText(m.timeComplexity) } : {}),
        ...(cleanText(m.spaceComplexity) ? { spaceComplexity: cleanText(m.spaceComplexity) } : {}),
        group,
      });
    }
  }
  return metas;
}

function preferRicherSummary(a: string, b: string): string {
  const left = cleanText(a);
  const right = cleanText(b);
  if (!left) return right;
  if (!right) return left;
  // Keep the more descriptive blurb when the catalog row only has a short pattern label.
  return right.length > left.length ? right : left;
}

const fromManifest = metasFromManifest();
const metas = metasFromAdapters();
if (fromManifest) {
  const indexById = new Map(metas.map((meta, index) => [meta.id, index]));
  for (const manifestMeta of fromManifest) {
    const index = indexById.get(manifestMeta.id);
    if (index === undefined) {
      indexById.set(manifestMeta.id, metas.length);
      metas.push(manifestMeta);
    } else {
      const prev = metas[index]!;
      metas[index] = {
        ...prev,
        ...manifestMeta,
        summary: preferRicherSummary(prev.summary, manifestMeta.summary),
        // Prefer existing pattern when manifest omits it.
        ...(prev.pattern && !manifestMeta.pattern ? { pattern: prev.pattern } : {}),
      };
    }
  }
}

const importedAdapter = GROUP_ADAPTERS.find((a) => a.group === 'imported')!;
const prepAdapter = GROUP_ADAPTERS.find((a) => a.group === 'prep')!;

const BANNER =
  '// AUTO-GENERATED by scripts/build-plugin-meta.mts — do not edit by hand.\n// Run `npm run build-plugin-meta` after changing any plugin metadata or catalog.\n// Meta sourced from packages/anim-animations/manifest.json when present.\n';

// An alternate solution's replay (`<problemId>--<approachId>`) is a tab on its
// problem, not a problem of its own: search, similar problems, dojo seeds and the
// other problem-level readers of PLUGIN_META must not list it. The replay dialog
// finds its title through the summary.
const problemMetas = metas.filter((meta) => !meta.id.includes('--'));

// Installed pack problems keep their full meta in a small lazy module of their
// own, apart from PLUGIN_META so its problem-level readers do not list them.
// Boot reads only PACK_PROBLEM_SUMMARY in catalogBoot; the live API catalog
// loads this module beside its content pulls for the pack problems' tags and
// summaries, without the built-in table.
const packProblemMeta = Object.fromEntries(
  [...packAnimations.keys()].map((id) => [id, getPackAnimationMeta(id)]),
);
const packProblemMetaFile =
  BANNER +
  "import type { PluginMetaEntry } from '@/core/pluginMetaLookup';\n\n" +
  `export const PACK_PROBLEM_META: Readonly<Record<string, PluginMetaEntry>> = ${JSON.stringify(packProblemMeta, null, 2)};\n`;

const metaFile =
  BANNER +
  // Inline PluginGroup so eager catalog boot does not resolve plugins/index
  // (and @linear-anim/animations) via a type-only import path.
  `// Keep PluginGroup inline (no import from plugins/index) so eager catalog boot\n` +
  `// does not resolve @linear-anim/animations via a type-only path.\n\n` +
  `export type PluginGroup = 'curated' | 'imported' | 'prep';\n\n` +
  `export interface PluginMetaEntry {\n` +
  `  id: string;\n  title: string;\n  number?: string;\n  difficulty: 'Easy' | 'Medium' | 'Hard';\n` +
  `  tags: string[];\n  summary: string;\n  pattern?: string;\n  timeComplexity?: string;\n  spaceComplexity?: string;\n  group: PluginGroup;\n}\n\n` +
  `export const PLUGIN_META: PluginMetaEntry[] = ${JSON.stringify(problemMetas, null, 2)};\n`;

const coursesFile =
  BANNER +
  `import type { CourseDef } from '@/content/types';\n\n` +
  `export const IMPORTED_COURSES: CourseDef[] = ${JSON.stringify(importedAdapter.courses ?? [], null, 2)};\n\n` +
  `export const PREP_COURSES: CourseDef[] = ${JSON.stringify(prepAdapter.courses ?? [], null, 2)};\n`;

// The landing page and catalog use this summary. Boot only needs the IDs and
// manifest numbers below, including IDs without a number.
// Keep replay summaries beside their parent so gzip reuses their titles and ID
// prefixes without changing the problem order used by the landing fallback.
const problemIds = new Set(problemMetas.map((meta) => meta.id));
const alternativesByParent = new Map<string, typeof metas>();
for (const meta of metas) {
  const separator = meta.id.indexOf('--');
  if (separator < 0) continue;
  const parent = meta.id.slice(0, separator);
  const alternatives = alternativesByParent.get(parent) ?? [];
  alternatives.push(meta);
  alternativesByParent.set(parent, alternatives);
}
const summaryMetas = [
  ...problemMetas.flatMap((meta) => [meta, ...(alternativesByParent.get(meta.id) ?? [])]),
  ...metas.filter((meta) => {
    const separator = meta.id.indexOf('--');
    return separator >= 0 && !problemIds.has(meta.id.slice(0, separator));
  }),
];
const summaryEntries = Object.fromEntries(
  summaryMetas.map((m) => [
    m.id,
    {
      t: m.title,
      d: m.difficulty,
      ...(m.number ? { n: m.number } : {}),
      ...(m.pattern ? { p: m.pattern } : {}),
    },
  ]),
);
const problemCount = problemMetas.length;
const summaryFile =
  BANNER +
  `/**\n` +
  ` * Summary of PLUGIN_META for catalog and landing surfaces.\n` +
  ` */\n\n` +
  `export interface PluginMetaSummaryEntry {\n` +
  `  /** Title */ t: string;\n` +
  `  /** Difficulty */ d: 'Easy' | 'Medium' | 'Hard';\n` +
  `  /** Manifest number, e.g. "1.6" */ n?: string;\n` +
  `  /** Pattern label */ p?: string;\n` +
  `}\n\n` +
  `export const PROBLEM_COUNT = ${problemCount};\n\n` +
  `export const PLUGIN_META_SUMMARY: Readonly<Record<string, PluginMetaSummaryEntry>> = ${JSON.stringify(summaryEntries, null, 2)};\n`;

const targets: [string, string][] = [
  [join(outDir, 'pluginMeta.ts'), metaFile],
  [join(outDir, 'pluginMetaSummary.ts'), summaryFile],
  [join(outDir, 'courses.ts'), coursesFile],
];

const bootCatalog = [
  BANNER,
  "import type { ModuleFeatureFlag } from '@linearbits/sdk';",
  "import type { CoursePackNavigation, ProblemVariantSpec } from '@linearbits/sdk/plugin';",
  "import type { BrowseCategory, BrowseTrack } from '@/content/taxonomy.data';",
  "import type { PluginMetaSummaryEntry } from '@/core/pluginMetaSummary';",
  'type BrowseSource = { track: BrowseTrack; categories: BrowseCategory[] };',
  '',
  `export const BUILT_IN_BROWSE_SOURCES: [BrowseSource, BrowseSource, BrowseSource] = ${JSON.stringify(
    builtInCourseSources.map(({ track, categories }) => ({ track, categories })),
    null,
    2,
  )};`,
  `export const COURSE_LESSON_LEAF_IDS: readonly string[] = ${JSON.stringify([...courseLessonLeafCategories])};`,
  `export const BROWSE_TRACK_ALIASES: Readonly<Record<string, string>> = ${JSON.stringify(
    Object.assign({}, ...builtInCourseSources.map(({ trackAliases }) => trackAliases)),
    null,
    2,
  )};`,
  `export const FOUNDATION_ITEM_ALIASES: Readonly<Record<string, string>> = ${JSON.stringify(builtInFoundationAliases, null, 2)};`,
  `export const PLUGIN_MANIFEST_NUMBERS: Readonly<Record<string, string | null>> = ${JSON.stringify(
    Object.fromEntries(summaryMetas.map((meta) => [meta.id, meta.number || null])),
    null,
    2,
  )};`,
  `export const PACK_BROWSE_NAVIGATION: readonly CoursePackNavigation[] = ${JSON.stringify([...packCourseNavigation.values()], null, 2)};`,
  `export const PACK_PROBLEM_SUMMARY: Readonly<Record<string, PluginMetaSummaryEntry>> = ${JSON.stringify(
    Object.fromEntries(
      [...packAnimations].map(([id, { meta }]) => [id, { t: meta.title, d: meta.difficulty }]),
    ),
    null,
    2,
  )};`,
  `export const PACK_VARIANTS: readonly ProblemVariantSpec[] = ${JSON.stringify([...packVariants.values()], null, 2)};`,
  `export const PACK_TRACK_SECTIONS: readonly (readonly [string, string])[] = ${JSON.stringify(
    installedPluginPacks.flatMap((pack) =>
      pack.trackSection ? [[installedTrackId(pack.id), pack.trackSection]] : [],
    ),
    null,
    2,
  )};`,
  `export const PACK_FEATURE_FLAGS: readonly ModuleFeatureFlag[] = ${JSON.stringify(
    inTreePlatformModules.flatMap(({ featureFlags }) => featureFlags ?? []),
    null,
    2,
  )};`,
  '',
].join('\n');
targets.push([join(outDir, '../../lib/_generated/catalogBoot.ts'), bootCatalog]);
targets.push([join(outDir, '../../lib/_generated/packProblemMeta.ts'), packProblemMetaFile]);

// Editor languages without the packs that declare none: only a pack that
// contributes languages is imported here, so routes that read the language
// catalog do not load every course pack's practice content with it.
const languagePacks = [...DISCOVERED_NPM_PACKS]
  .sort((a, b) => a.source.localeCompare(b.source, 'en'))
  .filter(({ pack }) => pack.languages?.length);
const packLanguages = [
  BANNER,
  "import type { LanguageAdapterSpec } from '@linearbits/sdk/plugin';",
  ...languagePacks.map(
    ({ source }, index) => `import language_pack_${index} from ${JSON.stringify(source)};`,
  ),
  '',
  'export interface PackLanguages {',
  '  readonly packId: string;',
  '  /** Flags that must all be on for the pack to be active; null when it never is. */',
  '  readonly activation: readonly string[] | null;',
  '  readonly languages: readonly LanguageAdapterSpec[];',
  '}',
  '',
  'export const PACK_LANGUAGES: readonly PackLanguages[] = [',
  ...languagePacks.map(
    ({ pack }, index) =>
      `  { packId: ${JSON.stringify(pack.id)}, activation: ${JSON.stringify(
        moduleActivationFlags(pack.id, isRegisteredPackActive),
      )}, languages: language_pack_${index}.languages ?? [] },`,
  ),
  '];',
  '',
].join('\n');
targets.push([join(outDir, '../../lib/_generated/packLanguages.ts'), packLanguages]);

// What the shells and every problem page ask about a pack, so that answering
// does not import the packs themselves.
const packActivation = [
  BANNER,
  '/** Per course pack: flags that must all be on for it to be active; null when it never is. */',
  `export const PACK_ACTIVATION: Readonly<Record<string, readonly string[] | null>> = ${JSON.stringify(
    Object.fromEntries(
      installedPluginPacks.map(({ id }) => [id, moduleActivationFlags(id, isRegisteredPackActive)]),
    ),
    null,
    2,
  )};`,
  '',
].join('\n');
targets.push([join(outDir, '../../lib/_generated/packActivation.ts'), packActivation]);

const packProblemLinks = [
  BANNER,
  'export interface PackProblemLinks {',
  '  readonly doodles?: boolean;',
  '  readonly similar?: readonly string[];',
  '}',
  '',
  `export const PACK_PROBLEM_LINKS: Readonly<Record<string, PackProblemLinks>> = ${JSON.stringify(
    Object.fromEntries(
      [...packAnimations.keys()].flatMap((id) => {
        const { doodles, similar } = getPackProblemStudy(id) ?? {};
        return doodles === undefined && similar === undefined ? [] : [[id, { doodles, similar }]];
      }),
    ),
    null,
    2,
  )};`,
  '',
].join('\n');
targets.push([join(outDir, '../../lib/_generated/packProblemLinks.ts'), packProblemLinks]);

const { check } = parseArgs(process.argv.slice(2), ['--check']);

emit(targets, {
  check,
  runCommand: 'build-plugin-meta',
  logWrites: true,
  summary: check
    ? `✓ plugin meta up to date (${metas.length} plugins).`
    : `✓ generated meta for ${metas.length} plugins` +
      (fromManifest ? ` (${fromManifest.length} enriched from in-repo animations manifest)` : '') +
      `.`,
});
