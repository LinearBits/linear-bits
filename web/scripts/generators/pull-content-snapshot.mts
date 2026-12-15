/**
 * Generate the offline content snapshot used when the learning API is unreachable.
 *
 * Postgres is the runtime source of truth. This script materializes a TypeScript
 * offline fallback (catalog spine + browse taxonomy + patterns + lessons +
 * checkpoints):
 *
 *   CONTENT_API_BASE=http://localhost:8080 npm run pull-content-snapshot
 *     → pull from a live API (includes DB-authored lesson/checkpoint bodies)
 *
 *   npm run pull-content-snapshot -- --from-static
 *     → rebuild snapshot from bootstrap TypeScript (CI-safe)
 *
 *   npm run check-content-snapshot
 *     → --from-static --check
 *
 * `export-content-sql` remains bootstrap-only (empty DB → Postgres).
 */
import { writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../lib/generated.mjs';
import { assertContentSiblingsPinned } from '../../../scripts/lib/siblingPins.mjs';
import { bakePluginMetaIntoCourses } from '../../src/content/catalog';
import { getPluginMeta } from '../../src/core/pluginMetaLookup';
import { curatedCourses } from '../../src/content/courses';
import { omitPromotedReferenceProblems } from '../../src/content/foundationCourses';
import { mergeCourses } from '../../src/content/mergeCourses';
import { CATEGORIES, TRACKS } from '../../src/content/taxonomy.data';
import { ALL_PATTERN_CARDS } from '../../src/content/patterns';
import { LESSON_LIST, type LessonDef } from '../../src/content/lessons';
import { CHECKPOINT_LIST, type CheckpointDef } from '../../src/content/checkpoints';
import { checkpointFromApi } from '../../src/content/checkpoints/fromApi';
import { lessonFromBody } from '../../src/content/lessonBody';
import { publicOfflineCourses } from '../../src/content/publicOfflineCatalog';
import { FREE_PRACTICE_ITEM_IDS } from '../../src/lib/freePracticeContract';
import { IMPORTED_COURSES, PREP_COURSES } from '../../src/plugins/_generated/courses';
import type { CourseDef } from '../../src/content/types';
import type { ApiContentCheckpoint } from '@linearbits/shared';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const outPath = join(root, 'src/content/_generated/offlineSnapshot.ts');
const catalogOutPath = join(root, 'src/content/_generated/offlineCatalogSnapshot.ts');
const lessonIdsOutPath = join(root, 'src/content/_generated/offlineLessonIds.ts');

type Snapshot = {
  generatedAt: string;
  source: 'api' | 'static';
  courses: CourseDef[];
  tracks: typeof TRACKS;
  categories: typeof CATEGORIES;
  patterns: typeof ALL_PATTERN_CARDS;
  lessons: Record<string, LessonDef>;
  checkpoints: Record<string, CheckpointDef>;
};

function staticCourses(): CourseDef[] {
  // Bake plugin-derived problem fields (title/summary/difficulty/tags/source/
  // objectives) so the runtime fallback seed builds identical Items WITHOUT
  // importing the full PLUGIN_META on the cold-boot graph.
  const baked = bakePluginMetaIntoCourses(
    [
      ...mergeCourses(curatedCourses, IMPORTED_COURSES),
      ...omitPromotedReferenceProblems(PREP_COURSES),
    ],
    getPluginMeta,
  );
  // Same reason for reading/quiz items: the seed has no getLesson/getCheckpoint,
  // so without baked titles every row would render its raw slug.
  const lessons = recordFromList(LESSON_LIST);
  const checkpoints = recordFromList(CHECKPOINT_LIST);
  return baked.map((course) => ({
    ...course,
    topics: course.topics.map((topic) => ({
      ...topic,
      items: topic.items.map((item) => {
        if (item.kind === 'reading') {
          const lesson = lessons[item.lessonId ?? item.id];
          if (!lesson) return item;
          return {
            ...item,
            title: item.title ?? lesson.title,
            ...((item.summary ?? lesson.summary)
              ? { summary: item.summary ?? lesson.summary }
              : {}),
            ...((item.estimatedMinutes ?? lesson.estimatedMinutes) !== undefined
              ? { estimatedMinutes: item.estimatedMinutes ?? lesson.estimatedMinutes }
              : {}),
          };
        }
        if (item.kind === 'quiz') {
          const checkpoint = checkpoints[item.lessonId ?? item.id];
          if (!checkpoint) return item;
          return {
            ...item,
            title: item.title ?? checkpoint.title,
            ...((item.summary ?? checkpoint.summary)
              ? { summary: item.summary ?? checkpoint.summary }
              : {}),
            passPct: item.passPct ?? checkpoint.passPct,
          };
        }
        return item;
      }),
    })),
  }));
}

function recordFromList<T extends { id: string }>(list: readonly T[]): Record<string, T> {
  return Object.fromEntries(list.map((entry) => [entry.id, entry]));
}

/**
 * The browser snapshot is a public artifact. Keep only canonical Free lesson
 * bodies and never publish checkpoint questions or answer keys. Authoring and
 * SQL export continue to use the full TypeScript registries above.
 */
function publicBrowserSnapshot(snapshot: Snapshot): Snapshot {
  const publicIds = new Set<string>(FREE_PRACTICE_ITEM_IDS);
  return {
    ...snapshot,
    courses: publicOfflineCourses(snapshot.courses),
    patterns: [],
    lessons: Object.fromEntries(
      Object.entries(snapshot.lessons).filter(([lessonId]) => publicIds.has(lessonId)),
    ),
    checkpoints: {},
  };
}

async function fetchJson<T>(url: string): Promise<T | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  return (await res.json()) as T;
}

async function fromApi(base: string): Promise<Snapshot> {
  const rootUrl = base.replace(/\/$/, '');
  const [catalogRes, browseRes, patternsRes] = await Promise.all([
    fetch(`${rootUrl}/api/content/catalog`),
    fetch(`${rootUrl}/api/content/browse`),
    fetch(`${rootUrl}/api/content/patterns`),
  ]);
  if (!catalogRes.ok) throw new Error(`catalog ${catalogRes.status}`);
  if (!browseRes.ok) throw new Error(`browse ${browseRes.status}`);
  if (!patternsRes.ok) throw new Error(`patterns ${patternsRes.status}`);

  const catalog = (await catalogRes.json()) as Array<{
    id: string;
    courseGroupId?: string;
    title: string;
    summary?: string;
    icon?: string;
    topics?: Array<{
      id: string;
      title: string;
      summary?: string;
      items?: Array<Record<string, unknown>>;
    }>;
  }>;
  const browse = (await browseRes.json()) as {
    tracks: typeof TRACKS;
    categories: typeof CATEGORIES;
  };
  const patterns = (await patternsRes.json()) as typeof ALL_PATTERN_CARDS;

  const readingIds: string[] = [];
  const quizIds: string[] = [];
  const courses: CourseDef[] = catalog.map((c) => ({
    id: c.id,
    ...(c.courseGroupId ? { courseGroupId: c.courseGroupId } : {}),
    title: c.title,
    ...(c.summary ? { summary: c.summary } : {}),
    ...(c.icon ? { icon: c.icon } : {}),
    topics: (c.topics ?? []).map((t) => ({
      id: t.id,
      title: t.title,
      ...(t.summary ? { summary: t.summary } : {}),
      items: (t.items ?? []).map((it) => {
        const kind = String(it.kind ?? 'problem');
        const id = String(it.id ?? '');
        if (kind === 'reading') readingIds.push(id);
        if (kind === 'quiz') quizIds.push(id);
        const def: CourseDef['topics'][number]['items'][number] = {
          id,
          kind: kind as 'problem' | 'reading' | 'quiz',
          title: String(it.title ?? id),
        };
        if (typeof it.summary === 'string' && it.summary) def.summary = it.summary;
        if (typeof it.svg === 'string' && it.svg) def.svg = it.svg;
        if (typeof it.icon === 'string' && it.icon) def.icon = it.icon;
        if (typeof it.gist === 'string' && it.gist) def.gist = it.gist;
        if (typeof it.pluginId === 'string' && it.pluginId) def.pluginId = it.pluginId;
        else if (kind === 'problem') def.pluginId = String(it.problemId ?? id);
        if (Array.isArray(it.prereqs) && it.prereqs.length) {
          def.prereqs = it.prereqs.map(String);
        }
        return def;
      }),
    })),
  }));

  // Start from bootstrap TS so offline still has curated prose when API omit bodies.
  const lessons = recordFromList(LESSON_LIST);
  const checkpoints = recordFromList(CHECKPOINT_LIST);

  const itemResults = await Promise.all(
    readingIds.map(async (id) => {
      const item = await fetchJson<{
        id: string;
        title?: string;
        summary?: string;
        estimatedMinutes?: number;
        lessonBody?: unknown;
      }>(`${rootUrl}/api/content/items/${encodeURIComponent(id)}`);
      return { id, item };
    }),
  );
  for (const { id, item } of itemResults) {
    if (!item?.lessonBody) continue;
    const lesson = lessonFromBody(
      id,
      item.title ?? id,
      item.summary,
      item.estimatedMinutes,
      item.lessonBody,
    );
    if (lesson) lessons[id] = lesson;
  }

  const checkpointResults = await Promise.all(
    quizIds.map(async (id) => {
      const raw = await fetchJson<ApiContentCheckpoint>(
        `${rootUrl}/api/content/checkpoints/${encodeURIComponent(id)}`,
      );
      return { id, raw };
    }),
  );
  for (const { id, raw } of checkpointResults) {
    if (!raw) continue;
    checkpoints[id] = checkpointFromApi(raw);
  }

  return {
    generatedAt: new Date().toISOString(),
    source: 'api',
    courses: bakePluginMetaIntoCourses(courses, getPluginMeta),
    tracks: browse.tracks ?? TRACKS,
    categories: browse.categories ?? CATEGORIES,
    patterns: patterns?.length ? patterns : ALL_PATTERN_CARDS,
    lessons,
    checkpoints,
  };
}

function fromStatic(): Snapshot {
  return {
    generatedAt: new Date().toISOString(),
    source: 'static',
    courses: staticCourses(),
    tracks: TRACKS,
    categories: CATEGORIES,
    patterns: ALL_PATTERN_CARDS,
    lessons: recordFromList(LESSON_LIST),
    checkpoints: recordFromList(CHECKPOINT_LIST),
  };
}

function render(snapshot: Snapshot): string {
  const json = JSON.stringify(
    {
      generatedAt: snapshot.generatedAt,
      source: snapshot.source,
      courses: snapshot.courses,
      tracks: snapshot.tracks,
      categories: snapshot.categories,
      patterns: snapshot.patterns,
      lessons: snapshot.lessons,
      checkpoints: snapshot.checkpoints,
    },
    null,
    2,
  );
  return `/* AUTO-GENERATED — do not edit.
 * Regenerate:
 *   npm run pull-content-snapshot -- --from-static
 *   CONTENT_API_BASE=… npm run pull-content-snapshot
 */
import type { CourseDef } from '../types';
import type { BrowseCategory, BrowseTrack } from '../taxonomy.data';
import type { PatternCard } from '../patterns';
import type { LessonDef } from '../lessons/types';
import type { CheckpointDef } from '../checkpoints/types';

type OfflineSnapshot = {
  generatedAt: string;
  source: 'api' | 'static';
  courses: CourseDef[];
  tracks: BrowseTrack[];
  categories: BrowseCategory[];
  patterns: PatternCard[];
  lessons: Record<string, LessonDef>;
  checkpoints: Record<string, CheckpointDef>;
};

export const offlineSnapshot = ${json} as OfflineSnapshot;

export const hasOfflineSnapshot = offlineSnapshot.courses.length > 0;
`;
}

function renderCatalog(snapshot: Snapshot): string {
  const json = JSON.stringify(
    {
      generatedAt: snapshot.generatedAt,
      source: snapshot.source,
      courses: snapshot.courses,
    },
    null,
    2,
  );
  return `/* AUTO-GENERATED — do not edit.
 * Regenerate:
 *   npm run pull-content-snapshot -- --from-static
 *   CONTENT_API_BASE=… npm run pull-content-snapshot
 */
import type { CourseDef } from '../types';

type OfflineCatalogSnapshot = {
  generatedAt: string;
  source: 'api' | 'static';
  courses: CourseDef[];
};

export const offlineCatalogSnapshot = ${json} as OfflineCatalogSnapshot;

export const hasOfflineCatalogSnapshot = offlineCatalogSnapshot.courses.length > 0;
`;
}

/**
 * Tiny EAGER sidecar: which lesson ids have an authored body. Surfaces that
 * only need existence (e.g. the mobile deck's dealable check) read this
 * instead of pulling the full lessons barrel or the fat offline snapshot.
 */
function renderLessonIds(snapshot: Snapshot): string {
  const ids = Object.keys(snapshot.lessons).sort();
  return `/* AUTO-GENERATED — do not edit.
 * Regenerate:
 *   npm run pull-content-snapshot -- --from-static
 *   CONTENT_API_BASE=… npm run pull-content-snapshot
 */
/** Ids of lessons with an authored body in the offline snapshot. Eager + tiny. */
export const OFFLINE_LESSON_IDS: readonly string[] = ${JSON.stringify(ids)};
`;
}

const { check, fromStatic: forceStatic } = parseArgs(process.argv.slice(2), [
  '--check',
  '--from-static',
]);
const apiBase = process.env.CONTENT_API_BASE?.trim();

let snapshot: Snapshot;
if (forceStatic || !apiBase) {
  assertContentSiblingsPinned('pull-content-snapshot --from-static');
  if (!forceStatic && !apiBase) {
    console.warn('[pull-content-snapshot] CONTENT_API_BASE unset — using --from-static');
  }
  snapshot = fromStatic();
} else {
  snapshot = await fromApi(apiBase);
}
snapshot = publicBrowserSnapshot(snapshot);

const targets: [string, string][] = [
  [outPath, render(snapshot)],
  [catalogOutPath, renderCatalog(snapshot)],
  [lessonIdsOutPath, renderLessonIds(snapshot)],
];
mkdirSync(dirname(outPath), { recursive: true });
const norm = (s: string) => s.replace(/"generatedAt": "[^"]*"/, '"generatedAt": "<ts>"');

if (check) {
  const expectedSnapshot = publicBrowserSnapshot(fromStatic());
  const expectedBodies = [
    render(expectedSnapshot),
    renderCatalog(expectedSnapshot),
    renderLessonIds(expectedSnapshot),
  ];
  const drift = targets.some(([path], i) => {
    const current = existsSync(path) ? readFileSync(path, 'utf8') : '';
    return norm(current) !== norm(expectedBodies[i]!);
  });
  if (drift) {
    console.error(
      '✗ offline snapshots are out of date — run `npm run pull-content-snapshot -- --from-static`.',
    );
    process.exit(1);
  }
  console.log(
    `✓ offline snapshot up to date (${Object.keys(snapshot.lessons).length} lessons, ${Object.keys(snapshot.checkpoints).length} checkpoints, ${snapshot.courses.length} courses).`,
  );
} else {
  for (const [path, body] of targets) {
    // Skip timestamp-only rewrites so a regen for one sidecar does not churn
    // the two committed multi-hundred-KB snapshot files.
    const current = existsSync(path) ? readFileSync(path, 'utf8') : '';
    if (norm(current) !== norm(body)) writeFileSync(path, body);
  }
  console.log(
    `✓ wrote offline snapshots from ${snapshot.source} — ${Object.keys(snapshot.lessons).length} lessons, ${Object.keys(snapshot.checkpoints).length} checkpoints, ${snapshot.courses.length} courses.`,
  );
}
