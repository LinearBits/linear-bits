/**
 * Export the problem catalog as CSV for data-quality review.
 *
 * One row per published problem item: the public id/slug, the three title
 * sources (catalog display title, problem-content title, memory-room name),
 * the browse topic and sub-topic, difficulty against its public reference,
 * the source link, and the lint inputs (duplicate key, casing issues).
 *
 * Run: `npm run catalog:export-csv` (stdout) or
 *      `npm run catalog:export-csv -- --out problem-catalog.csv`.
 * The CSV is a review artifact, not a committed generated file.
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { authoringCatalog as catalog } from '@/plugins/authoringCatalog.testSupport';
import { categoryIdForItem } from '@/content/browse';
import { getPluginMeta } from '@/core/pluginMetaLookup';
import { PROBLEM_REFERENCE } from '@/content/problemReference';
import { duplicateTitleKey, titleCaseViolations, toTitleCase } from '@/content/problemTitleRules';
import {
  localAuthorBeastDepthRoomSummaries,
  localCourseDepthRoomSummaries,
  localDesignDepthRoomSummaries,
  localPracticeDepthRoomSummaries,
} from '@/surfaces/learning/learn/memory-room/localAuthorBeastDepthRooms';

const COLUMNS = [
  'id',
  'slug',
  'problemId',
  'displayTitle',
  'apiTitle',
  'roomTitle',
  'topic',
  'subTopic',
  'course',
  'difficulty',
  'referenceDifficulty',
  'referenceTitle',
  'sourceLink',
  'titleKey',
  'casingIssues',
  'suggestedTitle',
] as const;

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function roomTitles(): Map<string, string> {
  const titles = new Map<string, string>();
  for (const summary of [
    ...localAuthorBeastDepthRoomSummaries(),
    ...localCourseDepthRoomSummaries(),
    ...localDesignDepthRoomSummaries(),
    ...localPracticeDepthRoomSummaries(),
  ]) {
    if (summary.canonicalName && !titles.has(summary.itemId)) {
      titles.set(summary.itemId, summary.canonicalName);
    }
  }
  return titles;
}

function catalogRows(): Record<(typeof COLUMNS)[number], string>[] {
  const rooms = roomTitles();
  return catalog.items
    .filter((item) => item.kind === 'problem')
    .map((item) => {
      const problemId = item.pluginId ?? item.id;
      const meta = getPluginMeta(problemId);
      const reference = PROBLEM_REFERENCE[problemId] ?? PROBLEM_REFERENCE[item.id];
      return {
        id: item.id,
        slug: item.id,
        problemId,
        displayTitle: item.title,
        apiTitle: meta?.title ?? '',
        roomTitle: rooms.get(item.id) ?? rooms.get(problemId) ?? '',
        topic: categoryIdForItem(item.id, catalog) ?? '',
        subTopic: item.topicId,
        course: item.courseId,
        difficulty: item.difficulty ?? '',
        referenceDifficulty: reference?.difficulty ?? '',
        referenceTitle: reference ? `LC ${reference.number} ${reference.title}` : '',
        sourceLink: item.source?.url ?? '',
        titleKey: duplicateTitleKey(item.title),
        casingIssues: titleCaseViolations(item.title).join(' '),
        suggestedTitle: titleCaseViolations(item.title).length ? toTitleCase(item.title) : '',
      };
    });
}

function main(): void {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf('--out');
  const out = outIndex >= 0 ? args[outIndex + 1] : undefined;
  const rows = catalogRows();
  const csv = [
    COLUMNS.join(','),
    ...rows.map((row) => COLUMNS.map((column) => csvCell(row[column])).join(',')),
  ].join('\n');
  if (out) {
    writeFileSync(resolve(process.cwd(), out), `${csv}\n`);
    console.error(`Wrote ${rows.length} problems to ${out}`);
  } else {
    process.stdout.write(`${csv}\n`);
  }
}

main();
