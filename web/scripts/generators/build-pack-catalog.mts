import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { installedPluginPacks, packCourseNavigation } from '@/lib/extensions/installedPackContent';
import { languageCourseId } from '@/lib/extensions/languageCoursePacks';
import { packCourseMoves, packItemAliases } from '@/lib/content/courseContinuity';
import { DISCOVERED_PACK_CURRICULA } from '@/plugins/_generated/discoveredCurricula';
import type { PackCurriculum } from '@linearbits/sdk/plugin';
import {
  checkCheckpointVersions,
  checkPackCatalogEntry,
  checkPackIdsDisjoint,
} from '../lib/packCatalogChecks.mjs';
import { checkPackLessonBooks } from '../lib/packLessonBookChecks.mts';
import { checkPackProblemStudy } from '../lib/packProblemStudyChecks.mts';
import { assertContentSiblingsPinned } from '../../../scripts/lib/siblingPins.mjs';
import { releasedIdLedger, releasedIdProblems } from './packReleasedIds.mjs';

assertContentSiblingsPinned('build-pack-catalog');

const byId = new Map<string, PackCurriculum>();
for (const { source, curriculum: entry } of DISCOVERED_PACK_CURRICULA) {
  if (!entry?.packId || byId.has(entry.packId))
    throw new Error(`Invalid or duplicate curriculum export: ${source}`);
  byId.set(entry.packId, entry);
}

const packs = installedPluginPacks.flatMap((pack) => {
  const courseData = byId.get(pack.id);
  if (!courseData) {
    if (pack.problems?.length) throw new Error(`Pack ${pack.id} needs a curriculum bridge`);
    return [];
  }
  if (courseData.version !== pack.version)
    throw new Error(`Pack ${pack.id} curriculum version does not match ${pack.version}`);
  const rawCourses: unknown = courseData.courses;
  if (!Array.isArray(rawCourses) || !rawCourses.length) {
    throw new Error(`Pack ${pack.id} curriculum needs a nonempty courses array`);
  }
  byId.delete(pack.id);
  const legacyId = languageCourseId(pack.id);
  const navigation =
    courseData.courses.length === 1
      ? packCourseNavigation.get(courseData.courses[0]!.id)
      : undefined;
  const chapters = new Map(navigation?.chapters.map(({ id, ...chapter }) => [id, chapter]));
  if (legacyId || navigation) {
    const readingTopics = courseData.courses.flatMap(({ topics }) =>
      topics.filter((topic) => topic.lessons?.length).map((topic) => topic.id),
    );
    if (
      !navigation ||
      chapters.size !== readingTopics.length ||
      readingTopics.some((id) => !chapters.has(id))
    ) {
      throw new Error(`Pack ${pack.id} navigation does not match its published chapters`);
    }
  }
  const animations = new Map(pack.problems?.map((problem) => [problem.meta.id, problem]));
  const problemIds = new Set(
    courseData.courses.flatMap(({ topics }) =>
      topics.flatMap(({ problems }) => problems.map(({ id }) => id)),
    ),
  );
  const placed = new Set<string>();
  const courses = courseData.courses.map((course) => ({
    ...course,
    topics: course.topics.map((topic) => ({
      ...topic,
      lessons: (topic.lessons ?? []).map((lesson) => {
        const {
          notebookContent: _notebookContent,
          notebookComic: _notebookComic,
          ...canonicalLesson
        } = lesson as typeof lesson & {
          notebookContent?: unknown;
          notebookComic?: unknown;
        };
        return canonicalLesson;
      }),
      ...(legacyId && chapters.has(topic.id) ? { browse: chapters.get(topic.id) } : {}),
      problems: topic.problems.map((problem) => {
        const animation = animations.get(problem.id);
        if (!animation || placed.has(problem.id))
          throw new Error(`Unknown or repeated pack problem ${problem.id}`);
        placed.add(problem.id);
        checkPackProblemStudy(problem, animation, problemIds);
        const group = pack.variants?.find((variant) => variant.problemId === problem.id);
        return {
          ...problem,
          ...animation.meta,
          animations: (group?.animations ?? [problem.id]).map((id) => ({
            id,
            label: group?.labels?.[id] ?? animations.get(id)?.meta.title ?? id,
            default: id === (group?.default ?? problem.id),
          })),
        };
      }),
    })),
  }));
  checkPackCatalogEntry({ id: pack.id, courses }, legacyId);
  checkPackLessonBooks({ id: pack.id, courses });
  for (const id of animations.keys()) {
    const variantOnly = pack.variants?.some(
      (variant) => variant.problemId !== id && variant.animations.includes(id),
    );
    if (!placed.has(id) && !variantOnly)
      throw new Error(`Pack animation ${id} has no curriculum placement`);
  }
  return [
    {
      id: pack.id,
      version: pack.version,
      title: pack.displayName ?? navigation?.title ?? pack.id,
      ...(pack.trackSection ? { trackSection: pack.trackSection } : {}),
      ...(navigation ? { trackSummary: navigation.summary, trackIcon: navigation.icon } : {}),
      ...(courseData.migrations ? { migrations: courseData.migrations } : {}),
      courses,
    },
  ];
});
if (byId.size)
  throw new Error(`Curriculum without an installed pack: ${[...byId.keys()].join(', ')}`);
checkPackIdsDisjoint(packs.map((pack) => pack.id));

const args = process.argv.slice(2).filter((arg) => arg !== '--');
const check = args.includes('--check');
const output = args.find((arg) => arg !== '--check');
if (!output) throw new Error('Provide an output path for the private pack catalog JSON');
const target = resolve(output);
const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
// Every ID a committed catalog published, kept beside it (see packReleasedIds.mjs).
const ledgerTarget = join(dirname(target), 'released-ids.json');
const currentLedger = existsSync(ledgerTarget) ? readFileSync(ledgerTarget, 'utf8') : '';
const courseMoves = packs.flatMap((pack) =>
  (pack.migrations ?? []).filter(({ kind }) => kind === 'move-course-progress'),
);
if (JSON.stringify(courseMoves) !== JSON.stringify(packCourseMoves)) {
  throw new Error('Course legacy routes must match the installed course migrations');
}
const sortedEntries = (aliases: Record<string, string>) => Object.entries(aliases).sort();
const migratedItems = Object.fromEntries(
  packs.flatMap((pack) =>
    (pack.migrations ?? []).flatMap((migration) =>
      migration.kind === 'move-course-progress' || migration.kind === 'rename-items'
        ? [...migration.items, ...(migration.drafts ?? [])].map(({ from, to }) => [from, to])
        : [],
    ),
  ),
);
if (
  JSON.stringify(sortedEntries(migratedItems)) !== JSON.stringify(sortedEntries(packItemAliases))
) {
  throw new Error(
    "Export every move-course-progress and rename-items migration from the pack's ./continuity entry",
  );
}
const before = current ? JSON.parse(current).catalog?.packs : undefined;
const ledger = releasedIdLedger(currentLedger ? JSON.parse(currentLedger) : undefined, before);
const unreleased = releasedIdProblems(ledger, packs);
if (unreleased.length) {
  throw new Error(
    `Released pack IDs left the catalog without a migration:\n  ${unreleased.join('\n  ')}`,
  );
}
const ledgerContents = `${JSON.stringify(releasedIdLedger(ledger, packs), null, 2)}\n`;
if (current) {
  checkCheckpointVersions(before, packs);
  for (const pack of packs) {
    const previous = before?.find((previous: { id: string }) => previous.id === pack.id);
    for (const migration of previous?.migrations ?? []) {
      const next = pack.migrations?.find(({ id }) => id === migration.id);
      if (JSON.stringify(next) !== JSON.stringify(migration)) {
        throw new Error(
          `Keep released migration ${pack.id}/${migration.id} and add a new migration for changes`,
        );
      }
    }
  }
}
const payload = JSON.stringify({ schema: 1, packs });
const digest = createHash('sha256').update(payload).digest('hex');
const contents = `{"digest":${JSON.stringify(digest)},"catalog":${payload}}\n`;
if (check) {
  if (current !== contents || currentLedger !== ledgerContents) {
    console.error(
      `${current !== contents ? output : ledgerTarget} does not match the installed course packs. Run: npm --prefix web run build-pack-catalog`,
    );
    process.exit(1);
  }
  console.log(`Pack catalog up to date: ${packs.length} content pack(s), SHA-256 ${digest}`);
  process.exit(0);
}
mkdirSync(dirname(target), { recursive: true });
const temporary = `${target}.${process.pid}.tmp`;
writeFileSync(temporary, contents, {
  mode: 0o600,
  flag: 'wx',
});
renameSync(temporary, target);
writeFileSync(`${ledgerTarget}.${process.pid}.tmp`, ledgerContents, { flag: 'wx' });
renameSync(`${ledgerTarget}.${process.pid}.tmp`, ledgerTarget);
console.log(`Pack catalog: ${packs.length} content pack(s), SHA-256 ${digest}`);
