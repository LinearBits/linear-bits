import { consoleChrome } from '@admin/shell/console';
import { HistoryIcon, Undo2Icon } from 'lucide-react';
import type { ApiContentItem } from '@linearbits/shared/api/types';
import { cn } from '@admin/lib/cn';
import { btnCls } from '@admin/shell/forms/adminFormUi';
import type { ContentAdminModel } from './useContentAdminModel';
import { formatDateTime } from '@admin/lib/format';
import { countLabel } from '@/lib/utils/plural';

type ItemDraft = ContentAdminModel['itemDraft'];

const CURRICULUM_ROLES = ['core', 'practice', 'reference', 'assessment'] as const;

const FIELD_LABELS: Partial<Record<keyof ItemDraft, string>> = {
  title: 'Title',
  summary: 'Summary',
  kind: 'Kind',
  difficulty: 'Difficulty',
  problemId: 'Problem ID',
  icon: 'Icon',
  svg: 'SVG glyph',
  prereqs: 'Prereqs',
  curriculumRole: 'Curriculum role',
  requiredForCompletion: 'Required for completion',
  skillIds: 'Skill IDs',
  learningObjectives: 'Learning objectives',
  contentVersion: 'Content version',
  estimatedMinutes: 'Estimated minutes',
  sortOrder: 'Sort order',
  lessonBody: 'Lesson body',
};

function text(value: unknown): string {
  if (value == null) return '';
  return typeof value === 'string' ? value : String(value);
}

function joined(value: unknown, separator: string): string {
  return Array.isArray(value) ? value.map((entry) => String(entry)).join(separator) : '';
}

// Snapshots are immutable server data and the panel re-renders on every editor
// keystroke, so each jsonb body is pretty-printed once per snapshot, not per render.
const snapshotBodyText = new WeakMap<Record<string, unknown>, string>();

function snapshotLessonBody(snapshot: Record<string, unknown>): string {
  let body = snapshotBodyText.get(snapshot);
  if (body === undefined) {
    body =
      snapshot.lesson_body == null
        ? ''
        : typeof snapshot.lesson_body === 'string'
          ? snapshot.lesson_body
          : JSON.stringify(snapshot.lesson_body, null, 2);
    snapshotBodyText.set(snapshot, body);
  }
  return body;
}

/**
 * Maps a revision snapshot onto the item draft. The snapshot is `to_jsonb(new)`
 * — the snake_case *after*-state of the row — so every key is translated here,
 * and anything the editor does not own falls back to the current draft.
 */
function revisionDraftPatch(
  snapshot: Record<string, unknown>,
  current: ItemDraft,
): Partial<ItemDraft> {
  const num = (key: string, fallback: number) =>
    typeof snapshot[key] === 'number' ? (snapshot[key] as number) : fallback;
  const role: NonNullable<ApiContentItem['curriculumRole']> =
    CURRICULUM_ROLES.find((candidate) => candidate === snapshot.curriculum_role) ??
    current.curriculumRole;
  return {
    title: text(snapshot.title),
    summary: text(snapshot.summary),
    kind: text(snapshot.kind) || current.kind,
    difficulty: text(snapshot.difficulty) || current.difficulty,
    problemId: text(snapshot.problem_id),
    icon: text(snapshot.icon),
    svg: text(snapshot.svg),
    prereqs: joined(snapshot.prereqs, ', '),
    curriculumRole: role,
    requiredForCompletion:
      typeof snapshot.required_for_completion === 'boolean'
        ? snapshot.required_for_completion
        : current.requiredForCompletion,
    skillIds: joined(snapshot.skill_ids, ', '),
    learningObjectives: joined(snapshot.learning_objectives, '\n'),
    // Restoring old content is a new edit, not a rollback of the version
    // learner caches and progress are keyed on.
    contentVersion: current.contentVersion,
    estimatedMinutes: num('estimated_minutes', current.estimatedMinutes),
    sortOrder: num('sort_order', current.sortOrder),
    lessonBody: snapshotLessonBody(snapshot),
  };
}

/** The server hard-codes this page size, so a busy item silently loses its tail. */
const REVISION_LIMIT = 50;

export function ItemRevisionHistoryPanel({
  model,
  onDraftRestored,
}: {
  model: ContentAdminModel;
  onDraftRestored: () => void;
}) {
  const { canEditContent, guardDiscard, itemDraft, setItemDraft, itemRevisions, toast } = model;
  return (
    <section className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3">
      <div className="flex items-center gap-2">
        <HistoryIcon className="h-4 w-4 text-accent" />
        <h3 className="text-sm font-semibold text-ink">Version history</h3>
        <span className="ms-auto text-[10px] text-ink3">
          Current v{itemDraft.contentVersion || '1'}
          {itemRevisions.length > 0 ? ` · ${itemRevisions.length} recorded` : ''}
        </span>
      </div>
      <div className="mt-2 space-y-1.5">
        {itemRevisions.length === 0 ? (
          <p className="text-xs text-ink3">No revision history is available yet.</p>
        ) : null}
        {itemRevisions.map((revision) => {
          const patch = revisionDraftPatch(revision.snapshot ?? {}, itemDraft);
          const changed = (Object.keys(patch) as Array<keyof ItemDraft>).filter(
            (key) => FIELD_LABELS[key] && String(patch[key]) !== String(itemDraft[key]),
          );
          return (
            <details
              key={revision.id}
              className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_50%,transparent)] text-xs"
            >
              <summary className="flex cursor-pointer list-none flex-wrap items-center gap-2 px-2.5 py-1.5">
                <span
                  className={cn(
                    consoleChrome.badge,
                    revision.action === 'published'
                      ? 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] text-good'
                      : revision.action === 'unpublished'
                        ? 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] text-warn'
                        : 'border-edge text-ink3',
                  )}
                >
                  {revision.action}
                </span>
                <span className="font-medium text-ink">v{revision.contentVersion}</span>
                <span className="text-[10px] text-ink3">
                  {changed.length === 0
                    ? 'matches draft'
                    : `${countLabel(changed.length, 'field')} differ`}
                </span>
                <time className="ms-auto text-[10px] text-ink3">
                  {formatDateTime(revision.createdAt)}
                </time>
              </summary>
              <div className="space-y-2 border-t border-edge px-2.5 py-2">
                {changed.length === 0 ? (
                  <p className="text-ink3">Every editable field matches the current draft.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {changed.map((key) => (
                      <li key={key} className="grid gap-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-ink3">
                          {FIELD_LABELS[key]}
                        </span>
                        <span className="max-h-20 overflow-auto whitespace-pre-wrap break-words font-mono text-[10px] text-ink3">
                          draft: {String(itemDraft[key]) || '—'}
                        </span>
                        <span className="max-h-20 overflow-auto whitespace-pre-wrap break-words font-mono text-[10px] text-ink">
                          v{revision.contentVersion}: {String(patch[key]) || '—'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {canEditContent ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className={btnCls}
                    onClick={() =>
                      // The patch replaces every editable field, so it is as
                      // destructive to unsaved work as switching records is — and
                      // it goes through the same dialog the rest of the console uses.
                      guardDiscard(() => {
                        setItemDraft((draft) => ({ ...draft, ...patch }));
                        onDraftRestored();
                        toast('Revision loaded into the editor — save to apply it', 'good');
                      })
                    }
                  >
                    <Undo2Icon className="h-3 w-3" /> Load this version into the editor
                  </button>
                ) : null}
              </div>
            </details>
          );
        })}
        {itemRevisions.length >= REVISION_LIMIT ? (
          <p className="text-[10px] text-ink3">
            Showing the latest {REVISION_LIMIT} revisions — older ones are not retrievable from the
            console.
          </p>
        ) : null}
      </div>
    </section>
  );
}
