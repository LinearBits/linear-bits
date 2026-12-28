import { useCallback, useMemo, useState } from 'react';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  AlertTriangleIcon,
  BookOpenIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ExternalLinkIcon,
  FilePenLineIcon,
  GraduationCapIcon,
  PackageIcon,
  PencilLineIcon,
  SearchIcon,
} from 'lucide-react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { pullContentBrowse, type ApiBrowseTaxonomy } from '@linearbits/shared/api/contentApi';
import type { ApiContentCourse } from '@linearbits/shared/api/types';
import { installedPluginPacks } from '@/lib/extensions/installedPackContent';
import { countLabel } from '@/lib/utils/plural';
import { courseIcon } from '@/surfaces/learning/sync/courseIcon';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { StatCard, StatGrid } from '@admin/shell/StatCard';
import { requestCatalogCourseFocus } from '../catalogFocus';
import { invalidateAdminCatalogPull, pullAdminCatalogShared } from '../contentSelection';
import { validateCatalogHealth } from '../quality/courseHealth';
import { StructureHeader, StructureLoadGate, useStructureLoad } from '../structure/structureUi';
import {
  buildAdminCourseRows,
  courseTotals,
  groupCourseRows,
  matchesCourseFilter,
  needsAttention,
  type AdminCourseRow,
  type CourseGrouping,
  type CourseSourceFilter,
  type PackInfo,
} from './courseOverview';
import { fetchAdminCourseSources, type AdminCourseSources } from './coursesApi';

const COURSES_HEADER_INFO = {
  summary:
    'Every course learners can reach, where it comes from, how its material is split, and what still needs work.',
  points: [
    'Counts include only live topics and published lessons, problems and checkpoints; drafts are counted apart.',
    'Health runs the same checks as Learning quality → Course health on the full catalog.',
    'Edit in Catalog opens the course in the editor; Learner view opens its syllabus.',
  ],
  note: 'Courses from packs are installed at release time, not from this page. Removing a pack archives its courses and keeps learner progress.',
};

const ADD_COURSE_STEPS = [
  'Create a package in its own repository that default-exports definePluginPack({ id, apiVersion: 1, version, displayName, trackSection }).',
  'Export the course outline, lessons and checkpoints from its ./curriculum entry, typed as PackCurriculum, with IDs that start with ext-<pack-id>-.',
  'Publish the package and install it in linear-learn; zero-bridge auto-discovery wires it into the app and catalog build automatically.',
  'Deploy to development, check the course here, then deploy to production.',
] as const;

const FILTERS: { id: CourseSourceFilter; label: string }[] = [
  { id: 'all', label: 'Live' },
  { id: 'attention', label: 'Needs attention' },
  { id: 'drafts', label: 'Has drafts' },
  { id: 'built-in', label: 'Built-in' },
  { id: 'packs', label: 'From packs' },
  { id: 'archived', label: 'Archived' },
];

const GROUPINGS: { id: CourseGrouping; label: string }[] = [
  { id: 'track', label: 'By track' },
  { id: 'source', label: 'By source' },
  { id: 'none', label: 'Flat list' },
];

interface CoursesData {
  sources: AdminCourseSources;
  catalog: ApiContentCourse[] | null;
  browse: ApiBrowseTaxonomy | null;
}

/** Sources are required; the catalog and browse taxonomy only enrich them. */
async function loadCourses(runtime: AppRuntime): Promise<CoursesData> {
  const [sources, catalog, browse] = await Promise.all([
    fetchAdminCourseSources(),
    pullAdminCatalogShared(runtime, { reuseSettled: true }).catch(() => null),
    pullContentBrowse().catch(() => null),
  ]);
  return { sources, catalog, browse };
}

function formatHours(minutes: number): string {
  if (minutes <= 0) return '—';
  if (minutes < 60) return `${minutes} min`;
  const hours = minutes / 60;
  return `${hours >= 10 ? Math.round(hours) : Math.round(hours * 10) / 10} h`;
}

export function CoursesPanel({ onEditCourse }: { onEditCourse?: (courseId: string) => void } = {}) {
  const runtime = useAppRuntime();
  const loadCoursesForRuntime = useCallback(() => loadCourses(runtime), [runtime]);
  const { data, loading, error, load } = useStructureLoad(loadCoursesForRuntime);
  const [filter, setFilter] = useState<CourseSourceFilter>('all');
  const [grouping, setGrouping] = useState<CourseGrouping>('track');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());

  const packs = useMemo(
    () =>
      new Map<string, PackInfo>(
        installedPluginPacks.map((pack) => [
          pack.id,
          { version: pack.version, section: pack.trackSection ?? 'Courses' },
        ]),
      ),
    [],
  );

  const rows = useMemo(() => {
    if (!data) return [];
    const health = data.catalog ? validateCatalogHealth(data.catalog) : [];
    return buildAdminCourseRows(data.sources.courses, data.catalog, health, data.browse, packs);
  }, [data, packs]);
  const totals = useMemo(() => courseTotals(rows), [rows]);
  const filterCounts = useMemo(() => {
    const counts = {} as Record<CourseSourceFilter, number>;
    for (const option of FILTERS) {
      counts[option.id] = rows.filter((row) => matchesCourseFilter(row, option.id, '')).length;
    }
    return counts;
  }, [rows]);
  const groups = useMemo(
    () =>
      groupCourseRows(
        rows.filter((row) => matchesCourseFilter(row, filter, query)),
        grouping,
      ),
    [rows, filter, query, grouping],
  );

  const toggle = useCallback((id: string) => {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const editCourse = useCallback(
    (courseId: string) => {
      requestCatalogCourseFocus(runtime, courseId);
      onEditCourse?.(courseId);
    },
    [runtime, onEditCourse],
  );

  const enriched = Boolean(data?.catalog);

  return (
    <div className="space-y-3">
      <StructureHeader
        title="Courses"
        info={COURSES_HEADER_INFO}
        meta={
          data
            ? `${countLabel(rows.length, 'course')} · ${rows.filter((row) => row.packId).length} from packs`
            : undefined
        }
        refreshing={loading}
        onRefresh={() => {
          // Refresh means now: drop the catalog copy side panels may reuse for a minute.
          invalidateAdminCatalogPull(runtime);
          void load();
        }}
      />
      <StructureLoadGate
        loaded={data !== null}
        loading={loading}
        error={error}
        loadingLabel="Loading courses…"
        onRetry={() => void load()}
      >
        <StatGrid className="md:grid-cols-5">
          <StatCard icon={GraduationCapIcon} label="Live courses" value={totals.live} />
          <StatCard
            icon={PackageIcon}
            label="From course packs"
            value={totals.fromPacks}
            tone="info"
            {...(data?.sources.catalogDigest
              ? { sub: `catalog ${data.sources.catalogDigest.slice(0, 12)}` }
              : {})}
          />
          <StatCard
            icon={BookOpenIcon}
            label="Published items"
            value={totals.published}
            tone="neutral"
          />
          <StatCard
            icon={FilePenLineIcon}
            label="Drafts waiting"
            value={enriched ? totals.drafts : '—'}
            tone={totals.drafts ? 'warn' : 'neutral'}
          />
          <StatCard
            icon={AlertTriangleIcon}
            label="Need attention"
            value={enriched ? totals.attention : '—'}
            tone={totals.attention ? 'bad' : 'good'}
          />
        </StatGrid>

        {!enriched ? (
          <p className="rounded-md border border-edge bg-panel2 px-3 py-2 text-[11px] text-ink3">
            The full catalog did not load, so drafts, sections and health are hidden. Counts below
            come from the course list.
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[12rem] flex-1">
            <span className="sr-only">Search courses</span>
            <SearchIcon
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink3"
              aria-hidden="true"
            />
            <input
              type="search"
              className={cn(inputCls, 'pl-7')}
              placeholder="Search title, id, pack or track"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-1" role="group" aria-label="Filter courses">
            {FILTERS.map((option) => (
              <button
                tabIndex={0}
                key={option.id}
                type="button"
                aria-pressed={filter === option.id}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
                  filter === option.id
                    ? 'border-accent bg-accent/10 text-accent'
                    : 'border-edge text-ink2 hover:text-ink',
                )}
                onClick={() => setFilter(option.id)}
              >
                {option.label}
                <span className="tabular-nums text-ink3">{filterCounts[option.id]}</span>
              </button>
            ))}
          </div>
          <label className="text-[11px] text-ink3">
            <span className="sr-only">Group courses</span>
            <select
              className={cn(inputCls, 'w-auto py-1')}
              value={grouping}
              onChange={(event) => setGrouping(event.target.value as CourseGrouping)}
            >
              {GROUPINGS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        {groups.length === 0 ? (
          <p className="rounded-lg border border-dashed border-edge p-6 text-center text-xs text-ink3">
            No course matches.{' '}
            <button
              tabIndex={0}
              type="button"
              className="font-semibold text-accent hover:underline"
              onClick={() => {
                setFilter('all');
                setQuery('');
              }}
            >
              Clear filters
            </button>
          </p>
        ) : (
          groups.map((group) => (
            <section
              key={group.id}
              aria-labelledby={`courses-group-${group.id}`}
              className="space-y-1.5"
            >
              <h3
                id={`courses-group-${group.id}`}
                className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-ink3"
              >
                {group.title}
                <span className="font-normal normal-case tracking-normal">
                  {countLabel(group.courses.length, 'course')}
                </span>
              </h3>
              <ul className="divide-y divide-edge overflow-hidden rounded-lg border border-edge">
                {group.courses.map((row) => (
                  <CourseRowView
                    key={row.id}
                    row={row}
                    enriched={enriched}
                    expanded={open.has(row.id)}
                    onToggle={() => toggle(row.id)}
                    onEdit={() => editCourse(row.id)}
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </StructureLoadGate>

      <details className="rounded-lg border border-edge p-3">
        <summary className="cursor-pointer text-xs font-semibold text-ink">
          Add a course from its own repository
        </summary>
        <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-ink2">
          {ADD_COURSE_STEPS.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        <p className="mt-2 text-[11px] text-ink3">
          The full contract is in docs/EXTENDING.md, section 6.
        </p>
      </details>
    </div>
  );
}

function SourceBadge({ row }: { row: AdminCourseRow }) {
  if (!row.packId) return <span className="text-ink3">Built-in</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className="rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent">
        {row.packId}
      </span>
      {row.packVersion ? (
        <span className="text-ink3">v{row.packVersion}</span>
      ) : (
        <span className="text-warn">not in this build</span>
      )}
    </span>
  );
}

function HealthBadge({ row, enriched }: { row: AdminCourseRow; enriched: boolean }) {
  if (row.archived) return <span className="font-semibold text-ink3">Archived</span>;
  if (!enriched || row.health.status === 'unknown') return <span className="text-ink3">Live</span>;
  if (row.health.status === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-bad">
        <AlertTriangleIcon className="h-3 w-3" aria-hidden="true" />
        {countLabel(row.health.errors, 'error')}
      </span>
    );
  }
  if (needsAttention(row)) {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-warn">
        <AlertTriangleIcon className="h-3 w-3" aria-hidden="true" />
        {row.health.warnings
          ? countLabel(row.health.warnings, 'warning')
          : row.packMissing
            ? 'Pack missing'
            : countLabel(row.emptySections, 'empty section')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-good">
      <CircleCheckIcon className="h-3 w-3" aria-hidden="true" />
      Healthy
    </span>
  );
}

/** Lessons · problems · checkpoints as one proportional bar. */
function CompositionBar({ row }: { row: AdminCourseRow }) {
  const total = row.lessons + row.problems + row.checkpoints;
  const part = (value: number) => `${total ? (value / total) * 100 : 0}%`;
  return (
    <span className="block w-full" aria-hidden="true">
      <span className="flex h-1.5 overflow-hidden rounded-full bg-panel2">
        <span className="bg-accent" style={{ width: part(row.lessons) }} />
        <span className="bg-ink3" style={{ width: part(row.problems) }} />
        <span className="bg-good" style={{ width: part(row.checkpoints) }} />
      </span>
    </span>
  );
}

function CourseRowView({
  row,
  enriched,
  expanded,
  onToggle,
  onEdit,
}: {
  row: AdminCourseRow;
  enriched: boolean;
  expanded: boolean;
  onToggle: () => void;
  onEdit: () => void;
}) {
  const Icon = courseIcon(row.icon);
  const detailId = `course-detail-${row.id}`;
  return (
    <li className={cn('bg-panel text-xs', row.archived && 'opacity-70')}>
      <div className="grid grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1.4fr)_auto] items-center gap-3 px-3 py-2 max-md:grid-cols-[auto_minmax(0,1fr)_auto]">
        <button
          tabIndex={0}
          type="button"
          className="grid h-7 w-7 place-items-center rounded-md text-ink3 hover:bg-panel2 hover:text-ink disabled:opacity-40"
          aria-expanded={expanded}
          aria-controls={detailId}
          aria-label={`${expanded ? 'Hide' : 'Show'} sections of ${row.title}`}
          disabled={!enriched || row.sectionRows.length === 0}
          onClick={onToggle}
        >
          {expanded ? (
            <ChevronDownIcon className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
        <div className="flex min-w-0 items-center gap-2">
          <span className="grid h-8 w-8 flex-none place-items-center rounded-lg bg-accent/10 text-accent">
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block truncate text-[13px] font-semibold text-ink">{row.title}</span>
            <span className="flex flex-wrap items-center gap-x-2 text-[11px]">
              <span className="font-mono text-[10px] text-ink3">{row.id}</span>
              <SourceBadge row={row} />
              {row.trackTitle ? <span className="text-ink3">· {row.trackTitle}</span> : null}
            </span>
          </span>
        </div>
        <div className="grid gap-1 max-md:hidden">
          <span className="flex flex-wrap gap-x-3 tabular-nums text-[11px] text-ink2">
            <span>
              <span
                className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-accent"
                aria-hidden="true"
              />
              {countLabel(row.lessons, 'lesson')}
            </span>
            <span>
              <span
                className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-ink3"
                aria-hidden="true"
              />
              {countLabel(row.problems, 'problem')}
            </span>
            <span>
              <span
                className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-good"
                aria-hidden="true"
              />
              {countLabel(row.checkpoints, 'checkpoint')}
            </span>
          </span>
          <CompositionBar row={row} />
          <span className="flex flex-wrap gap-x-3 text-[10px] text-ink3">
            <span>{countLabel(row.sections, 'section')}</span>
            {enriched ? <span>{formatHours(row.minutes)} of material</span> : null}
            {row.drafts ? (
              <span className="font-semibold text-warn">{countLabel(row.drafts, 'draft')}</span>
            ) : null}
          </span>
        </div>
        <div className="flex items-center justify-end gap-2">
          <HealthBadge row={row} enriched={enriched} />
          {/* Archived and missing-pack courses have no learner page to open. */}
          {!row.archived && !row.packMissing ? (
            <a
              className={cn(btnCls, 'px-2')}
              href={`/learn/map/${encodeURIComponent(row.id)}`}
              target="_blank"
              rel="noreferrer"
              title="Open the learner syllabus in a new tab"
              aria-label={`Open ${row.title} as a learner`}
            >
              <ExternalLinkIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={onEdit}
            aria-label={`Edit ${row.title} in Catalog`}
          >
            <PencilLineIcon className="h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </button>
        </div>
      </div>
      {expanded ? (
        <div id={detailId} className="border-t border-edge bg-panel2/50 px-3 py-2">
          {row.summary ? <p className="mb-2 text-[11px] text-ink2">{row.summary}</p> : null}
          <table className="w-full text-left text-[11px] tabular-nums">
            <thead className="text-[10px] uppercase tracking-wider text-ink3">
              <tr>
                <th scope="col" className="py-1 font-semibold">
                  Section
                </th>
                {['Lessons', 'Problems', 'Checkpoints', 'Drafts', 'Issues'].map((label) => (
                  <th key={label} scope="col" className="py-1 text-right font-semibold">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {row.sectionRows.map((section) => {
                const empty =
                  section.lessons + section.problems + section.checkpoints + section.drafts === 0;
                return (
                  <tr key={section.id} className="border-t border-edge/60">
                    <th scope="row" className="py-1 font-normal text-ink">
                      {section.title}
                      {empty ? <span className="ml-2 text-warn">empty</span> : null}
                    </th>
                    <td className="py-1 text-right">{section.lessons}</td>
                    <td className="py-1 text-right">{section.problems}</td>
                    <td className="py-1 text-right">{section.checkpoints}</td>
                    <td className={cn('py-1 text-right', section.drafts && 'text-warn')}>
                      {section.drafts}
                    </td>
                    <td className={cn('py-1 text-right', section.issues && 'text-bad')}>
                      {section.issues}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {row.health.issues.length ? (
            <ul className="mt-2 space-y-0.5 text-[11px]">
              {row.health.issues.slice(0, 6).map((issue, index) => (
                <li
                  key={`${issue.code}-${issue.itemId ?? issue.topicId ?? ''}-${index}`}
                  className={issue.severity === 'error' ? 'text-bad' : 'text-warn'}
                >
                  {issue.message}
                </li>
              ))}
              {row.health.issues.length > 6 ? (
                <li className="text-ink3">
                  {row.health.issues.length - 6} more in Learning quality → Course health.
                </li>
              ) : null}
            </ul>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}
