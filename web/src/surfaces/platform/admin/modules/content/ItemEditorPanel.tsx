import { lazy, Suspense, useMemo, useState } from 'react';
import { CopyIcon, RocketIcon, Undo2Icon } from 'lucide-react';
import { PageContainer } from '@linearbits/sdk/ui';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { consoleChrome } from '@admin/shell/console';
import type { ApiContentItem } from '@linearbits/shared/api/types';
import { cn } from '@admin/lib/cn';
import { ActionBar, Field, LoadingLine, btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { SvgPreview, ViewOnSiteLink } from './adminUi';
import { CheckpointEditor } from './CheckpointEditor';
import { MisconceptionPanel } from './MisconceptionPanel';
import { SummaryBlockEditor } from './SummaryBlockEditor';
import { normalizeLessonBodyPayload } from './lesson-editor/lessonAdapter';
import { StudentItemPreview } from './StudentItemPreview';
import { ItemRevisionHistoryPanel } from './ItemRevisionHistoryPanel';
import { LinkedProblemEditorPanel } from './LinkedProblemEditorPanel';
import { LessonBlockBodyEditor, legacyOnlyLessonBlockKinds } from './LessonBlockBodyEditor';
import { validateCheckpointBody } from './contentSelection';
import type { ContentAdminModel } from './useContentAdminModel';

// Editor.js and its tools are most of the content chunk, and only a lesson in
// visual mode renders it.
const LessonEditor = lazy(() =>
  import('./lesson-editor').then((module) => ({ default: module.LessonEditor })),
);

/**
 * Mirrors the checks `saveItem` runs before it writes. They are re-run here so a
 * body that blocks the save says so under the editor, live, instead of only as a
 * banner the operator gets after clicking Save at the bottom of a long form.
 */
function lessonBodyIssue(kind: string, body: string): string | null {
  if (!body.trim()) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(body) as unknown;
  } catch {
    return kind === 'quiz'
      ? 'Checkpoint body must be valid JSON.'
      : 'Lesson body must be valid JSON ({ "blocks": [...] } or a blocks array)';
  }
  if (kind === 'quiz') return validateCheckpointBody(parsed);
  return normalizeLessonBodyPayload(parsed)
    ? null
    : 'Lesson body has no valid blocks after normalization (check image URLs, embeds, and HTML).';
}

// A plain id: happy-dom rejects the `:r1:` form `useId` returns as a selector.
const PROBLEM_ID_LIST = 'item-editor-problem-id-options';

function splitIds(value: string): string[] {
  return value
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function unknownIdsHint(ids: string[], known: ReadonlySet<string>): string | undefined {
  const unknown = ids.filter((id) => !known.has(id));
  return unknown.length ? `unknown id: ${unknown.join(', ')}` : undefined;
}

export function ItemEditorPanel({ model }: { model: ContentAdminModel }) {
  const {
    canEditContent,
    canDeleteContent,
    canCreateContent,
    courses,
    problemOptions,
    itemDirty,
    itemBodyBlocked,
    saving,
    selection,
    lessonMode,
    setLessonMode,
    itemDraft,
    setItemDraft,
    togglePublished,
    toggleArchive,
    hardDelete,
    duplicateItem,
    saveItem,
    setLessonEditorSaveBlocked,
  } = model;

  // The visual editors parse `lessonBody` once per mount, so a revision restore
  // has to force a fresh mount — otherwise the next keystroke serializes the
  // pre-restore document straight back over the restored one.
  const [bodySeed, setBodySeed] = useState(0);
  const [lessonSaveBlocked, setLessonSaveBlocked] = useState(false);
  // Above the early return so hook order is stable; every unrelated field
  // keystroke re-renders this panel, and the check re-parses the whole body.
  const bodyIssue = useMemo(
    () => lessonBodyIssue(itemDraft.kind, itemDraft.lessonBody),
    [itemDraft.kind, itemDraft.lessonBody],
  );
  const legacyKinds = useMemo(
    () => (itemDraft.kind === 'reading' ? legacyOnlyLessonBlockKinds(itemDraft.lessonBody) : []),
    [itemDraft.kind, itemDraft.lessonBody],
  );

  const catalogIds = useMemo(() => {
    const problemIds = new Set<string>();
    const skillIds = new Set<string>();
    for (const course of courses) {
      for (const topic of course.topics ?? []) {
        for (const item of topic.items ?? []) {
          if (item.problemId) problemIds.add(item.problemId);
          for (const skill of item.skillIds ?? []) skillIds.add(skill);
        }
      }
    }
    return { problemIds, skillIds, itemIds: new Set(problemOptions.map((option) => option.id)) };
  }, [courses, problemOptions]);
  const problemIdHint = unknownIdsHint(splitIds(itemDraft.problemId), catalogIds.problemIds);
  const prereqsHint = unknownIdsHint(
    splitIds(itemDraft.prereqs).filter(
      (id) => !(selection?.kind === 'item' && id === selection.item.id),
    ),
    catalogIds.itemIds,
  );
  const skillIdsHint = unknownIdsHint(splitIds(itemDraft.skillIds), catalogIds.skillIds);

  if (selection?.kind !== 'item') return null;
  // A problem item renders from its linked problem and `saveItem` no longer sends
  // its stored body, so there is nothing here for the operator to edit.
  const bodyEditable = itemDraft.kind === 'reading' || itemDraft.kind === 'quiz';
  // The visual editor seeds once per mount, and a reading first mounts with the
  // tree's empty body: remount it when the stored body lands.
  const bodyKey = `${selection.item.id}:${bodySeed}:${itemBodyBlocked ? 'loading' : 'ready'}`;
  // Quiz items have no BlockEditor mode; coerce 'block' to CheckpointEditor so
  // switching from a reading lesson never drops an operator into raw JSON.
  const activeLessonMode =
    itemDraft.kind === 'quiz' && lessonMode === 'block' ? 'visual' : lessonMode;
  // CheckpointEditor already prints the same message on its own canvas.
  const showBodyIssue =
    bodyIssue !== null && !(itemDraft.kind === 'quiz' && activeLessonMode === 'visual');
  return (
    <>
      <PageContainer size="small" className="flex flex-col gap-3 px-0 sm:px-0">
        <div className="flex flex-wrap items-center gap-2">
          <h2
            className="min-w-0 truncate text-sm font-semibold"
            title={`Item · ${selection.item.kind} · ${selection.item.id}`}
          >
            Item · {selection.item.kind} · {selection.item.id}
          </h2>
          {selection.item.published !== false ? (
            <ViewOnSiteLink itemId={selection.item.id} />
          ) : null}
          <span
            className={cn(
              consoleChrome.badge,
              selection.item.published !== false
                ? 'border-[color:color-mix(in_srgb,var(--good)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good'
                : 'border-[color:color-mix(in_srgb,var(--warn)_30%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
            )}
          >
            {selection.item.published !== false ? 'Published' : 'Draft'}
          </span>
          {/* The unsaved pill lives on the ActionBar below, next to the Save it
              is about — not up here, duplicated in a second style. */}
          {canEditContent ? (
            <button
              tabIndex={saving ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving}
              onClick={() => void togglePublished()}
            >
              {selection.item.published !== false ? (
                <>
                  <Undo2Icon className="h-3.5 w-3.5" />
                  Unpublish
                </>
              ) : (
                <>
                  <RocketIcon className="h-3.5 w-3.5" />
                  Publish
                </>
              )}
            </button>
          ) : null}
          {canCreateContent && bodyEditable ? (
            <button
              tabIndex={saving || itemDirty || itemBodyBlocked ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={saving || itemDirty || itemBodyBlocked}
              title={itemDirty ? 'Save item changes before duplicating' : 'Copy as a new draft'}
              onClick={() => void duplicateItem()}
            >
              <CopyIcon className="h-3.5 w-3.5" />
              Duplicate
            </button>
          ) : null}
        </div>
        <fieldset disabled={!canEditContent} className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" className="sm:col-span-2">
            <input
              className={inputCls}
              value={itemDraft.title}
              onChange={(e) => setItemDraft((d) => ({ ...d, title: e.target.value }))}
            />
          </Field>
          <Field label="Topic" className="sm:col-span-2">
            <select
              className={inputCls}
              value={itemDraft.topicId}
              onChange={(e) => setItemDraft((d) => ({ ...d, topicId: e.target.value }))}
            >
              <option value="">
                {selection.item.topicId ? 'Choose a topic to repair placement' : 'No topic'}
              </option>
              {selection.course.topics?.map((topic) => (
                <option key={topic.id} value={topic.id}>
                  {topic.title}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Kind">
            <select
              className={inputCls}
              value={itemDraft.kind}
              onChange={(e) => {
                const nextKind = e.target.value;
                setItemDraft((d) => ({
                  ...d,
                  kind: nextKind,
                  difficulty: nextKind === 'problem' && !d.difficulty ? 'Medium' : d.difficulty,
                }));
              }}
            >
              <option value="problem">problem</option>
              <option value="reading">reading</option>
              <option value="quiz">quiz</option>
            </select>
          </Field>
          <Field label="Curriculum role">
            <select
              className={inputCls}
              value={itemDraft.curriculumRole}
              onChange={(e) =>
                setItemDraft((d) => ({
                  ...d,
                  curriculumRole: e.target.value as NonNullable<ApiContentItem['curriculumRole']>,
                }))
              }
            >
              <option value="core">Core</option>
              <option value="practice">Practice</option>
              <option value="reference">Reference</option>
              <option value="assessment">Assessment</option>
            </select>
          </Field>
          {/* Not a `Field`: its wrapper is a `<label>`, and a second one around the
              checkbox nests them — invalid, and the two names collide. */}
          <div className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
              Completion contract
            </span>
            <label className="flex min-h-8 items-center gap-2 rounded-lg border border-edge bg-panel2 px-2.5 text-xs font-medium">
              <input
                type="checkbox"
                checked={itemDraft.requiredForCompletion}
                onChange={(e) =>
                  setItemDraft((d) => ({
                    ...d,
                    requiredForCompletion: e.target.checked,
                  }))
                }
              />
              Required for completion
            </label>
          </div>
          <Field label="Difficulty">
            <select
              className={inputCls}
              value={itemDraft.difficulty}
              onChange={(e) => setItemDraft((d) => ({ ...d, difficulty: e.target.value }))}
            >
              {/* Readings and quizzes are created with a NULL difficulty. */}
              {itemDraft.kind === 'problem' ? null : <option value="">— none —</option>}
              <option>Easy</option>
              <option>Medium</option>
              <option>Hard</option>
            </select>
          </Field>
          <Field label="Problem ID" {...(problemIdHint ? { hint: problemIdHint } : {})}>
            <input
              className={inputCls}
              list={PROBLEM_ID_LIST}
              value={itemDraft.problemId}
              onChange={(e) => setItemDraft((d) => ({ ...d, problemId: e.target.value }))}
            />
          </Field>
          <datalist id={PROBLEM_ID_LIST}>
            {[...catalogIds.problemIds].map((id) => (
              <option key={id} value={id} />
            ))}
          </datalist>
          <Field label="Estimated minutes">
            <input
              type="number"
              className={inputCls}
              value={itemDraft.estimatedMinutes}
              onChange={(e) =>
                setItemDraft((d) => ({
                  ...d,
                  estimatedMinutes: Number(e.target.value) || 0,
                }))
              }
            />
          </Field>
          <Field label="Content version">
            <input
              className={inputCls}
              value={itemDraft.contentVersion}
              onChange={(e) => setItemDraft((d) => ({ ...d, contentVersion: e.target.value }))}
              placeholder="1"
            />
          </Field>
          {/* Read-only on purpose: the server pins `pass_pct` to 100 for quiz items
              and 400s on anything else, which used to block the whole save. */}
          {itemDraft.kind === 'quiz' ? (
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
                Passing score
              </span>
              <p className="flex min-h-8 items-center rounded-lg border border-edge bg-panel2 px-2.5 text-xs text-ink2">
                Pass at 100% — fixed for checkpoints
              </p>
            </div>
          ) : null}
          <Field label="Icon (Lucide)">
            <input
              className={inputCls}
              value={itemDraft.icon}
              onChange={(e) => setItemDraft((d) => ({ ...d, icon: e.target.value }))}
              placeholder="optional Lucide name"
            />
          </Field>
          <Field
            label="Prereqs (comma-separated item ids)"
            className="sm:col-span-2"
            {...(prereqsHint ? { hint: prereqsHint } : {})}
          >
            <input
              className={inputCls}
              value={itemDraft.prereqs}
              onChange={(e) => setItemDraft((d) => ({ ...d, prereqs: e.target.value }))}
              placeholder="item-a, item-b"
            />
          </Field>
          <Field
            label="Skill IDs (comma-separated)"
            className="sm:col-span-2"
            {...(skillIdsHint
              ? { hint: `${skillIdsHint} (not used elsewhere in the catalog)` }
              : {})}
          >
            <input
              className={inputCls}
              value={itemDraft.skillIds}
              onChange={(e) => setItemDraft((d) => ({ ...d, skillIds: e.target.value }))}
              placeholder="arrays.traversal, arrays.invariants"
            />
          </Field>
          <Field label="Learning objectives (one per line)" className="sm:col-span-2">
            <textarea
              className={cn(inputCls, 'min-h-[92px]')}
              value={itemDraft.learningObjectives}
              onChange={(e) => setItemDraft((d) => ({ ...d, learningObjectives: e.target.value }))}
              placeholder="Explain the core invariant."
            />
          </Field>
          <Field label="Sort order">
            <input
              type="number"
              className={inputCls}
              value={itemDraft.sortOrder}
              onChange={(e) =>
                setItemDraft((d) => ({ ...d, sortOrder: Number(e.target.value) || 0 }))
              }
            />
          </Field>
          <Field label="Summary" className="sm:col-span-2">
            <SummaryBlockEditor
              value={itemDraft.summary}
              disabled={!canEditContent}
              minHeightClass="min-h-[70px]"
              onChange={(summary) => setItemDraft((d) => ({ ...d, summary }))}
            />
          </Field>
          <Field label="SVG glyph (inner 48×48 markup)" className="sm:col-span-2">
            <div className="flex gap-3">
              <textarea
                className={cn(inputCls, 'min-h-[100px] flex-1 font-mono text-xs')}
                value={itemDraft.svg}
                onChange={(e) => setItemDraft((d) => ({ ...d, svg: e.target.value }))}
                placeholder='<circle cx="24" cy="24" r="8"/>…'
              />
              <SvgPreview svg={itemDraft.svg} />
            </div>
          </Field>
          {bodyEditable ? (
            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
                  {itemDraft.kind === 'quiz' ? 'Checkpoint questions' : 'Lesson body'}
                  {itemBodyBlocked ? (
                    // The catalog tree omits lesson_body, so this draft is not
                    // trustworthy yet — say so instead of letting an empty box
                    // read as "no lesson exists". See audit item 198.
                    <span className="ms-2 normal-case text-ink3">Loading stored content…</span>
                  ) : null}
                </span>
                {canEditContent ? (
                  <div className="inline-flex overflow-hidden rounded-lg border border-edge">
                    {(itemDraft.kind === 'reading'
                      ? ([
                          ['block', 'Block Editor', 'First-party BlockEditor (default)'],
                          [
                            'visual',
                            'Visual',
                            'Legacy Editor.js editor (supports table, media, embed, steps, problemRef, HTML)',
                          ],
                          ['json', 'JSON', 'Raw lesson body JSON'],
                        ] as const)
                      : ([
                          ['visual', 'Visual', 'Checkpoint editor'],
                          ['json', 'JSON', 'Raw checkpoint JSON'],
                        ] as const)
                    ).map(([mode, label, title]) => (
                      <button
                        tabIndex={0}
                        key={mode}
                        type="button"
                        title={title}
                        aria-pressed={activeLessonMode === mode}
                        onClick={() => setLessonMode(mode)}
                        className={cn(
                          'px-2.5 py-1 text-xs font-semibold transition',
                          activeLessonMode === mode
                            ? 'bg-accent text-[var(--accent-contrast)]'
                            : 'bg-panel text-ink3 hover:text-ink',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>
              {!canEditContent ? (
                <div role="region" aria-label="Lesson body JSON">
                  <CodeBlock
                    code={itemDraft.lessonBody}
                    language="json"
                    preClassName="max-h-80 min-h-32 overflow-auto whitespace-pre-wrap break-words p-2.5 text-xs"
                  />
                </div>
              ) : activeLessonMode === 'block' && itemDraft.kind === 'reading' ? (
                <div
                  aria-label="Lesson block editor"
                  className="rounded-lg border border-edge bg-panel p-2 text-ink"
                >
                  <LessonBlockBodyEditor
                    key={bodyKey}
                    value={itemDraft.lessonBody}
                    onChange={(lessonBody) => setItemDraft((d) => ({ ...d, lessonBody }))}
                  />
                  {legacyKinds.length > 0 ? (
                    <p className="mt-2 rounded border border-edge bg-panel2 px-2 py-1 text-[11px] text-ink3">
                      Preserved on save ({legacyKinds.join(', ')}). Switch to{' '}
                      <button
                        type="button"
                        tabIndex={0}
                        className="font-semibold text-accent underline underline-offset-2"
                        onClick={() => setLessonMode('visual')}
                      >
                        Visual
                      </button>{' '}
                      to edit those blocks directly.
                    </p>
                  ) : null}
                </div>
              ) : activeLessonMode === 'visual' ? (
                itemDraft.kind === 'quiz' ? (
                  <CheckpointEditor
                    key={bodyKey}
                    value={itemDraft.lessonBody}
                    onChange={(json) => setItemDraft((d) => ({ ...d, lessonBody: json }))}
                  />
                ) : (
                  <Suspense fallback={<LoadingLine>Loading visual editor…</LoadingLine>}>
                    <LessonEditor
                      key={bodyKey}
                      value={itemDraft.lessonBody}
                      onChange={(json) => setItemDraft((d) => ({ ...d, lessonBody: json }))}
                      onSaveBlockedChange={(blocked) => {
                        setLessonSaveBlocked(blocked);
                        setLessonEditorSaveBlocked(blocked);
                      }}
                      problems={problemOptions}
                    />
                  </Suspense>
                )
              ) : (
                <textarea
                  aria-label="Lesson body JSON"
                  className={cn(inputCls, 'min-h-[200px] font-mono text-xs')}
                  value={itemDraft.lessonBody}
                  onChange={(e) => setItemDraft((d) => ({ ...d, lessonBody: e.target.value }))}
                  placeholder={
                    itemDraft.kind === 'quiz'
                      ? '{"questions":[{"id":"q1","prompt":"…","explain":"…","choices":[{"label":"…","isCorrect":true},{"label":"…","isCorrect":false}]}]}'
                      : '{"blocks":[{"kind":"prose","text":"…"}]}'
                  }
                />
              )}
              {showBodyIssue ? (
                <p role="alert" className="text-[11px] text-bad">
                  {bodyIssue}
                </p>
              ) : null}
              <p className="text-[11px] text-ink3">
                {`Stored as ${itemDraft.kind === 'quiz' ? '{ questions: [...] }' : '{ blocks: [...] }'}, the shape learners see.`}
              </p>
            </div>
          ) : (
            <p className="text-[11px] text-ink3 sm:col-span-2">
              A problem item renders from its linked problem below; it has no lesson body here.
            </p>
          )}
        </fieldset>
        <details
          className="group rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_30%,transparent)] p-3"
          open
        >
          <summary className="cursor-pointer list-none text-xs font-semibold text-ink">
            Student preview
            <span className="ms-2 text-[10px] font-normal text-ink3">Unsaved editor state</span>
          </summary>
          <div className="mt-2">
            <StudentItemPreview
              item={{
                kind: itemDraft.kind,
                title: itemDraft.title,
                summary: itemDraft.summary,
                curriculumRole: itemDraft.curriculumRole,
                requiredForCompletion: itemDraft.requiredForCompletion,
                learningObjectives: itemDraft.learningObjectives
                  .split('\n')
                  .map((objective) => objective.trim())
                  .filter(Boolean),
                estimatedMinutes: itemDraft.estimatedMinutes,
                ...(itemDraft.kind === 'quiz' ? { passPct: 100 } : {}),
              }}
              body={itemDraft.lessonBody}
            />
          </div>
        </details>
        {canEditContent && itemDraft.kind === 'problem' ? (
          <MisconceptionPanel itemId={selection.item.id} />
        ) : null}
        <ActionBar
          saving={saving}
          archived={!!selection.item.archived}
          // AdminContentItems (the tree) never carries lesson_body, so an
          // unblocked draft may still be seeded from a stale/empty value until
          // the per-item read resolves. Save must wait for it. See Learn infra
          // flaw audit item 198.
          dirty={itemDirty && !itemBodyBlocked && !lessonSaveBlocked}
          {...(canEditContent
            ? { onSave: () => void saveItem(), onArchive: () => void toggleArchive() }
            : {})}
          {...(canDeleteContent ? { onDelete: () => void hardDelete() } : {})}
        />

        <ItemRevisionHistoryPanel
          model={model}
          onDraftRestored={() => setBodySeed((seed) => seed + 1)}
        />
        <LinkedProblemEditorPanel model={model} />
      </PageContainer>
    </>
  );
}
