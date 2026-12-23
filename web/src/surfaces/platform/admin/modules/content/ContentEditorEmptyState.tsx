import { Suspense, lazy, useMemo } from 'react';
import {
  FilePlus2Icon,
  FileTextIcon,
  FolderTreeIcon,
  ListTreeIcon,
  MousePointerClickIcon,
  PencilLineIcon,
} from 'lucide-react';
import { type ApiContentCourse } from '@linearbits/shared/api/types';
import { StatCard } from '@admin/shell/StatCard';
import { InfoButton } from '@admin/shell/InfoPopover';
import { LoadingLine } from '@admin/shell/forms/adminFormUi';

// Guided creation pulls in the block editor; a view-only operator never needs it.
const ContentCreatePanel = lazy(() =>
  import('./ContentCreatePanel').then((module) => ({ default: module.ContentCreatePanel })),
);

/** Counts across the whole catalog the tree holds (archived rows included). */
function catalogStats(courses: readonly ApiContentCourse[]) {
  let topics = 0;
  let items = 0;
  let drafts = 0;
  let archived = 0;
  const kinds = new Map<string, number>();
  for (const course of courses) {
    if (course.archived) archived += 1;
    for (const topic of course.topics ?? []) {
      topics += 1;
      for (const item of topic.items ?? []) {
        items += 1;
        if (item.published === false && !item.archived) drafts += 1;
        kinds.set(item.kind, (kinds.get(item.kind) ?? 0) + 1);
      }
    }
  }
  const byKind = [...kinds.entries()].sort((a, b) => b[1] - a[1]);
  return { courses: courses.length, archived, topics, items, drafts, byKind };
}

const CREATE_INFO = {
  title: 'Create content',
  summary:
    'A step-by-step form for a new course, topic or item, plus bulk import. Everything created here starts as a draft.',
  points: [
    'Pick where the record goes, fill the required fields, then create.',
    'A problem item creates its linked problem in the same request.',
    'Bulk import takes up to 100 rows of CSV or JSON; existing ids are rejected.',
    'The + buttons in the tree add a topic or item in place.',
  ],
  note: 'After creating a course, add a Structure → Taxonomy category whose sources name it so it appears in Browse.',
};

/**
 * The editor pane with nothing selected: catalog counts and, for operators who
 * may create, guided creation and bulk import — so the editor keeps the full
 * width once a record is open instead of sharing it with a creation column.
 */
export function ContentEditorEmptyState({
  canEdit,
  canCreate = false,
  courses = [],
  loading = false,
}: {
  canEdit: boolean;
  canCreate?: boolean;
  courses?: readonly ApiContentCourse[];
  loading?: boolean;
}) {
  const stats = useMemo(() => catalogStats(courses), [courses]);
  const kindLine = stats.byKind
    .slice(0, 3)
    .map(([kind, count]) => `${count} ${kind}`)
    .join(' · ');
  const statsLoading = loading && courses.length === 0;
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <header className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className="grid size-9 shrink-0 place-items-center rounded-lg border border-edge bg-panel2 text-ink3"
        >
          <MousePointerClickIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-ink">Catalog overview</h2>
          <p className="mt-0.5 text-xs text-ink3">
            Select a course, topic, or item in the tree to {canEdit ? 'edit' : 'view'} it.
            {canEdit ? ' Calibration and prerequisite audits live under Quality → Content QA.' : ''}
          </p>
        </div>
      </header>

      {courses.length > 0 || loading ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2 text-left">
          <StatCard
            icon={FolderTreeIcon}
            label="Courses"
            value={stats.courses}
            sub={`${stats.archived} archived`}
            loading={statsLoading}
          />
          <StatCard
            icon={ListTreeIcon}
            label="Topics"
            value={stats.topics}
            tone="info"
            loading={statsLoading}
          />
          <StatCard
            icon={FileTextIcon}
            label="Items"
            value={stats.items}
            tone="neutral"
            {...(kindLine ? { sub: kindLine } : {})}
            loading={statsLoading}
          />
          <StatCard
            icon={PencilLineIcon}
            label="Drafts"
            value={stats.drafts}
            tone={stats.drafts > 0 ? 'warn' : 'good'}
            sub="Unpublished, not archived"
            loading={statsLoading}
          />
        </div>
      ) : null}

      {canCreate ? (
        <section
          aria-labelledby="content-create-title"
          className="overflow-hidden rounded-lg border border-edge bg-panel"
        >
          <header className="flex items-center gap-2 border-b border-edge px-3 py-2">
            <FilePlus2Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
            <h2 id="content-create-title" className="text-sm font-semibold text-ink">
              Create content
            </h2>
            <InfoButton info={CREATE_INFO} label="About creating content" icon={FilePlus2Icon} />
          </header>
          {/* Guided create and bulk import sit side by side once the pane is wide enough. */}
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] items-start gap-x-6 gap-y-4 p-3">
            <Suspense fallback={<LoadingLine>Loading creation tools…</LoadingLine>}>
              <ContentCreatePanel />
            </Suspense>
          </div>
        </section>
      ) : null}
    </div>
  );
}
