import type { ApiBrowseTaxonomy } from '@linearbits/shared/api/contentApi';
import type {
  ContentValidationIssue,
  ContentValidationResult,
} from '@linearbits/shared/api/learningContracts';
import type { ApiContentCourse, ApiContentItem } from '@linearbits/shared/api/types';
import { assignHomeTracks } from '@/surfaces/learning/learn/courses/coursesDashboardModel';
import type { AdminCourseSource } from './coursesApi';

type CourseHealthStatus = ContentValidationResult['status'] | 'unknown';

interface AdminCourseSectionRow {
  id: string;
  title: string;
  lessons: number;
  problems: number;
  checkpoints: number;
  drafts: number;
  issues: number;
}

export interface AdminCourseRow {
  id: string;
  title: string;
  summary: string;
  icon?: string;
  packId?: string;
  packVersion?: string;
  /** A pack course whose pack is not part of this build. */
  packMissing: boolean;
  packSection?: string;
  archived: boolean;
  sections: number;
  lessons: number;
  problems: number;
  checkpoints: number;
  /** Unpublished, unarchived items authored in this course. */
  drafts: number;
  /** Authored minutes across published items; 0 when nothing is estimated. */
  minutes: number;
  emptySections: number;
  health: {
    status: CourseHealthStatus;
    errors: number;
    warnings: number;
    issues: ContentValidationIssue[];
  };
  trackId?: string;
  trackTitle?: string;
  sectionRows: AdminCourseSectionRow[];
}

export interface AdminCourseGroup {
  id: string;
  title: string;
  courses: AdminCourseRow[];
}

export type PackInfo = { version: string; section: string };

/** Pseudo-section for items whose topic is missing, so the table still adds up. */
const UNPLACED_ID = '__unplaced';

const KIND_FIELD = { reading: 'lessons', problem: 'problems', quiz: 'checkpoints' } as const;

function liveItems(items: readonly ApiContentItem[] | undefined): ApiContentItem[] {
  return (items ?? []).filter((item) => !item.archived);
}

function isPublished(item: ApiContentItem): boolean {
  return item.published !== false;
}

/**
 * One row per course the API reports, enriched with whatever the full admin
 * catalog, the health validator and the browse taxonomy add. Every enrichment
 * is optional: the source list alone still renders a complete table.
 */
export function buildAdminCourseRows(
  sources: readonly AdminCourseSource[],
  catalog: readonly ApiContentCourse[] | null,
  health: readonly ContentValidationResult[],
  browse: ApiBrowseTaxonomy | null,
  packs: ReadonlyMap<string, PackInfo>,
): AdminCourseRow[] {
  const catalogById = new Map((catalog ?? []).map((course) => [course.id, course]));
  const healthById = new Map(health.map((result) => [result.courseId, result]));
  const tracks = (browse?.tracks ?? []).filter((track) => track.id !== 'interview-prep');
  const home = assignHomeTracks(sources, tracks, browse?.categories ?? []);
  const trackTitle = new Map(tracks.map((track) => [track.id, track.title]));

  return sources.map((source) => {
    const course = catalogById.get(source.id);
    const result = healthById.get(source.id);
    const issues = result?.issues ?? [];
    const topics = (course?.topics ?? []).filter((topic) => !topic.archived);
    const sectionRow = (id: string, title: string, items: ApiContentItem[]) => {
      const ids = new Set(items.map((item) => item.id));
      // The health check tags most issues with an item, not a topic.
      const row: AdminCourseSectionRow = {
        id,
        title,
        lessons: 0,
        problems: 0,
        checkpoints: 0,
        drafts: 0,
        issues: issues.filter(
          (issue) => issue.topicId === id || (issue.itemId !== undefined && ids.has(issue.itemId)),
        ).length,
      };
      for (const item of items) {
        if (!isPublished(item)) {
          row.drafts += 1;
          continue;
        }
        const field = KIND_FIELD[item.kind as keyof typeof KIND_FIELD];
        if (field) row[field] += 1;
      }
      return row;
    };
    const unplaced = liveItems(course?.unplacedItems);
    const sectionRows: AdminCourseSectionRow[] = [
      ...topics.map((topic) => sectionRow(topic.id, topic.title, liveItems(topic.items))),
      ...(unplaced.length ? [sectionRow(UNPLACED_ID, 'Not in a section', unplaced)] : []),
    ];
    const allItems = [...topics.flatMap((topic) => liveItems(topic.items)), ...unplaced];
    // With the full catalog loaded, count from it so a row always equals its section table.
    const sum = (field: 'lessons' | 'problems' | 'checkpoints') =>
      course ? sectionRows.reduce((total, row) => total + row[field], 0) : source[field];
    const pack = source.packId ? packs.get(source.packId) : undefined;
    const trackId = home.get(source.id);
    return {
      id: source.id,
      title: source.title,
      summary: course?.summary?.trim() ?? '',
      ...(course?.icon ? { icon: course.icon } : {}),
      ...(source.packId ? { packId: source.packId } : {}),
      ...(pack ? { packVersion: pack.version, packSection: pack.section } : {}),
      packMissing: Boolean(source.packId && !pack),
      archived: source.archived,
      sections: source.topics,
      lessons: sum('lessons'),
      problems: sum('problems'),
      checkpoints: sum('checkpoints'),
      drafts: allItems.filter((item) => !isPublished(item)).length,
      minutes: allItems
        .filter(isPublished)
        .reduce((sum, item) => sum + (item.estimatedMinutes ?? 0), 0),
      emptySections: sectionRows.filter(
        (row) =>
          row.id !== UNPLACED_ID && row.lessons + row.problems + row.checkpoints + row.drafts === 0,
      ).length,
      health: {
        status: source.archived ? 'unknown' : (result?.status ?? 'unknown'),
        errors: issues.filter((issue) => issue.severity === 'error').length,
        warnings: issues.filter((issue) => issue.severity === 'warning').length,
        issues,
      },
      ...(trackId ? { trackId, trackTitle: trackTitle.get(trackId) ?? trackId } : {}),
      sectionRows,
    };
  });
}

export type CourseSourceFilter = 'all' | 'built-in' | 'packs' | 'attention' | 'drafts' | 'archived';
export type CourseGrouping = 'track' | 'source' | 'none';

export function needsAttention(row: AdminCourseRow): boolean {
  return (
    !row.archived &&
    (row.packMissing ||
      row.health.status === 'blocked' ||
      row.health.status === 'needs_attention' ||
      row.emptySections > 0)
  );
}

export function matchesCourseFilter(
  row: AdminCourseRow,
  filter: CourseSourceFilter,
  text: string,
): boolean {
  if (filter === 'built-in' && row.packId) return false;
  if (filter === 'packs' && !row.packId) return false;
  if (filter === 'attention' && !needsAttention(row)) return false;
  if (filter === 'drafts' && row.drafts === 0) return false;
  // Archived courses show only under their own filter; every other view is live courses.
  if (filter === 'archived' ? !row.archived : row.archived) return false;
  const needle = text.trim().toLowerCase();
  if (!needle) return true;
  return [row.title, row.id, row.packId ?? '', row.trackTitle ?? '']
    .join(' ')
    .toLowerCase()
    .includes(needle);
}

export function groupCourseRows(
  rows: readonly AdminCourseRow[],
  grouping: CourseGrouping,
): AdminCourseGroup[] {
  if (grouping === 'none')
    return rows.length ? [{ id: 'all', title: 'All courses', courses: [...rows] }] : [];
  const groups = new Map<string, AdminCourseGroup>();
  for (const row of rows) {
    const id =
      grouping === 'source'
        ? row.packId
          ? `pack:${row.packId}`
          : 'built-in'
        : (row.trackId ?? 'no-track');
    const title =
      grouping === 'source'
        ? row.packId
          ? `Pack · ${row.packId}`
          : 'Built into LinearBits'
        : (row.trackTitle ?? 'Not in a track');
    const group = groups.get(id) ?? { id, title, courses: [] };
    group.courses.push(row);
    groups.set(id, group);
  }
  const list = [...groups.values()];
  // Courses outside every track are the ones to look at; keep them last but visible.
  return list.sort((a, b) => Number(a.id === 'no-track') - Number(b.id === 'no-track'));
}

export interface CourseTotals {
  live: number;
  fromPacks: number;
  published: number;
  drafts: number;
  attention: number;
}

export function courseTotals(rows: readonly AdminCourseRow[]): CourseTotals {
  const live = rows.filter((row) => !row.archived);
  return {
    live: live.length,
    fromPacks: live.filter((row) => row.packId).length,
    published: live.reduce((sum, row) => sum + row.lessons + row.problems + row.checkpoints, 0),
    drafts: live.reduce((sum, row) => sum + row.drafts, 0),
    attention: rows.filter(needsAttention).length,
  };
}
