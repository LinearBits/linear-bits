import { ArchiveIcon, ArchiveRestoreIcon, SaveIcon, Trash2Icon } from 'lucide-react';
import { CodeBlock } from '@linearbits/design/ui/CodeBlock';
import { pullAdminContentProblem } from '@linearbits/shared/api/contentApi';
import { cn } from '@linearbits/shared/ui/cn';
import {
  Field,
  UnsavedPill,
  btnCls,
  dangerCls,
  inputCls,
  primaryBtnCls,
} from '@admin/shell/forms/adminFormUi';
import { appendToTagList } from '@/lib/content/autotag';
import { appOrigin } from '@/lib/env';
import { MlTagSuggestions } from '@admin/modules/ml/MlTagSuggestions';
import { SvgPreview, ViewOnSiteLink } from './adminUi';
import { ExtraEditor } from './ExtraEditor';
import { QuizEditor } from './QuizEditor';
import { SolutionEditor } from './SolutionEditor';
import { AnimationsEditor, animationsError } from './AnimationsEditor';
import { SOURCE_URL_HINT, sourceUrlError } from './contentSelection';
import type { ContentAdminModel } from './useContentAdminModel';

export function LinkedProblemEditorPanel({ model }: { model: ContentAdminModel }) {
  const {
    canEditContent,
    canDeleteContent,
    saving,
    selection,
    problemDetail,
    setProblemDetail,
    problemDirty,
    problemDraft,
    setProblemDraft,
    extraError,
    setExtraError,
    toggleProblemArchive,
    hardDeleteProblem,
    saveProblem,
    registerDirtySource,
    toast,
  } = model;

  if (selection?.kind !== 'item' || !problemDetail) return null;

  // Affordance only — `saveProblem` runs the same checks, because the keyboard
  // shortcut never touches this button.
  const sourceIssue = sourceUrlError(problemDraft.sourceUrl);
  const blockingIssue = sourceIssue ?? animationsError(problemDraft.animations);

  return (
    <div className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface)_50%,transparent)] p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-sm font-semibold">Linked problem · {problemDetail.id}</h3>
          {/* Same rule as the item header: a draft has no learner page to open. */}
          {selection.item.published !== false ? (
            <ViewOnSiteLink itemId={selection.item.id} />
          ) : null}
          {problemDirty ? <UnsavedPill /> : null}
        </div>
        {canEditContent ? (
          <button
            tabIndex={saving ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={saving}
            onClick={() => void toggleProblemArchive()}
          >
            {problemDetail.archived ? (
              <>
                <ArchiveRestoreIcon className="h-3.5 w-3.5" /> Unarchive problem
              </>
            ) : (
              <>
                <ArchiveIcon className="h-3.5 w-3.5" /> Archive problem
              </>
            )}
          </button>
        ) : null}
      </div>
      <fieldset disabled={!canEditContent} className="grid gap-3 sm:grid-cols-2">
        <Field label="Title" className="sm:col-span-2">
          <input
            className={inputCls}
            value={problemDraft.title}
            onChange={(e) => setProblemDraft((d) => ({ ...d, title: e.target.value }))}
          />
        </Field>
        <Field label="Difficulty">
          <select
            className={inputCls}
            value={problemDraft.difficulty}
            onChange={(e) => setProblemDraft((d) => ({ ...d, difficulty: e.target.value }))}
          >
            <option>Easy</option>
            <option>Medium</option>
            <option>Hard</option>
          </select>
        </Field>
        <Field label="Plugin ID">
          <input
            className={inputCls}
            value={problemDraft.pluginId}
            onChange={(e) => setProblemDraft((d) => ({ ...d, pluginId: e.target.value }))}
          />
        </Field>
        <Field label="Icon (Lucide)">
          <input
            className={inputCls}
            value={problemDraft.icon}
            onChange={(e) => setProblemDraft((d) => ({ ...d, icon: e.target.value }))}
            placeholder="optional Lucide name"
          />
        </Field>
        <Field label="Pattern">
          <input
            className={inputCls}
            value={problemDraft.pattern}
            onChange={(e) => setProblemDraft((d) => ({ ...d, pattern: e.target.value }))}
          />
        </Field>
        <Field label="Visual">
          <input
            className={inputCls}
            value={problemDraft.visual}
            onChange={(e) => setProblemDraft((d) => ({ ...d, visual: e.target.value }))}
          />
        </Field>
        <Field label="Time complexity">
          <input
            className={inputCls}
            value={problemDraft.timeComplexity}
            onChange={(e) => setProblemDraft((d) => ({ ...d, timeComplexity: e.target.value }))}
            placeholder="O(n)"
          />
        </Field>
        <Field label="Space complexity">
          <input
            className={inputCls}
            value={problemDraft.spaceComplexity}
            onChange={(e) => setProblemDraft((d) => ({ ...d, spaceComplexity: e.target.value }))}
            placeholder="O(1)"
          />
        </Field>
        <Field
          label="Product source URL"
          hint={SOURCE_URL_HINT}
          {...(sourceIssue ? { error: sourceIssue } : {})}
        >
          <input
            className={inputCls}
            value={problemDraft.sourceUrl}
            onChange={(e) => setProblemDraft((d) => ({ ...d, sourceUrl: e.target.value }))}
            placeholder={`${appOrigin()}/sources/example`}
          />
        </Field>
        <Field label="Tags (comma-separated)" className="sm:col-span-2">
          <input
            className={inputCls}
            value={problemDraft.tags}
            onChange={(e) => setProblemDraft((d) => ({ ...d, tags: e.target.value }))}
          />
        </Field>
        <MlTagSuggestions
          title={problemDraft.title}
          body={[problemDraft.summary, problemDraft.narrative, problemDraft.gist]}
          tags={problemDraft.tags}
          disabled={!canEditContent}
          onAdd={(tag) => setProblemDraft((d) => ({ ...d, tags: appendToTagList(d.tags, tag) }))}
        />
        <Field label="Summary" className="sm:col-span-2">
          <textarea
            className={cn(inputCls, 'min-h-[70px]')}
            value={problemDraft.summary}
            onChange={(e) => setProblemDraft((d) => ({ ...d, summary: e.target.value }))}
          />
        </Field>
        <Field label="Narrative" className="sm:col-span-2">
          <textarea
            className={cn(inputCls, 'min-h-[70px]')}
            value={problemDraft.narrative}
            onChange={(e) => setProblemDraft((d) => ({ ...d, narrative: e.target.value }))}
          />
        </Field>
        <Field label="Mobile gist (one-line ask)" className="sm:col-span-2">
          <input
            className={inputCls}
            value={problemDraft.gist}
            onChange={(e) => setProblemDraft((d) => ({ ...d, gist: e.target.value }))}
            placeholder="List every possible subset of the given numbers."
          />
        </Field>
        <Field label="Problem SVG glyph" className="sm:col-span-2">
          <div className="flex gap-3">
            <textarea
              className={cn(inputCls, 'min-h-[100px] flex-1 font-mono text-xs')}
              value={problemDraft.svg}
              onChange={(e) => setProblemDraft((d) => ({ ...d, svg: e.target.value }))}
            />
            <SvgPreview svg={problemDraft.svg} />
          </div>
        </Field>
      </fieldset>
      {blockingIssue ? (
        <p role="alert" className="mt-3 text-xs text-bad">
          {blockingIssue}
        </p>
      ) : null}
      <fieldset disabled={!canEditContent} className="mt-3 space-y-3">
        <SolutionEditor
          solutions={problemDraft.solutions}
          onChange={(solutions) => setProblemDraft((d) => ({ ...d, solutions }))}
        />
        <AnimationsEditor
          problemId={problemDetail.id}
          animations={problemDraft.animations}
          onChange={(animations) => setProblemDraft((d) => ({ ...d, animations }))}
        />
      </fieldset>
      {/* Outside the disabled fieldset: its Fields/JSON switch is how a view-only
          operator reads keys the Fields tab does not render. */}
      <div className="mt-3">
        <ExtraEditor
          value={problemDraft.extra}
          error={extraError}
          readOnly={!canEditContent}
          onChange={(extra) => {
            setExtraError(null);
            setProblemDraft((d) => ({ ...d, extra }));
          }}
        />
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-edge pt-2.5">
        {canEditContent ? (
          <button
            tabIndex={0}
            type="button"
            className={primaryBtnCls}
            disabled={saving || !problemDirty || Boolean(blockingIssue)}
            onClick={() => void saveProblem()}
          >
            <SaveIcon className="h-3.5 w-3.5" /> Save problem
          </button>
        ) : null}
        {canDeleteContent ? (
          <button
            tabIndex={saving ? -1 : 0}
            type="button"
            className={dangerCls}
            disabled={saving}
            onClick={() => void hardDeleteProblem()}
          >
            <Trash2Icon className="h-3.5 w-3.5" /> Delete problem
          </button>
        ) : null}
        <p className="text-[11px] text-ink3">Quiz questions below save on their own.</p>
      </div>
      <fieldset disabled={!canEditContent} className="mt-3 space-y-3">
        {canEditContent ? (
          <QuizEditor
            problemId={problemDetail.id}
            questions={problemDetail.quiz ?? []}
            canDelete={canDeleteContent}
            registerDirty={registerDirtySource}
            onChanged={async () => {
              // Only the problem is refetched: question rows are not part of the
              // catalog tree, and a full `afterMutate()` rebuilds every draft on
              // this panel — silently discarding whatever is unsaved above.
              const p = await pullAdminContentProblem(problemDetail.id);
              if (p) setProblemDetail(p);
              else toast('Could not reload the problem — the quiz list may be stale', 'bad');
            }}
          />
        ) : (
          <section className="space-y-2">
            <h4 className="text-xs font-semibold text-ink">Quiz questions</h4>
            {(problemDetail.quiz ?? []).length === 0 ? (
              <p className="text-xs text-ink3">No quiz questions.</p>
            ) : (
              (problemDetail.quiz ?? []).map((question) => (
                <div
                  key={question.id}
                  className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-2.5 text-xs"
                >
                  <p className="font-semibold text-ink">{question.prompt}</p>
                  {question.promptCode ? (
                    <CodeBlock
                      code={question.promptCode}
                      className="mt-1.5"
                      preClassName="p-2 text-[11px]"
                    />
                  ) : null}
                  <ul className="mt-1.5 list-inside list-disc text-ink2">
                    {question.choices.map((choice) => (
                      <li key={choice.id ?? choice.label}>
                        {choice.label}
                        {choice.isCorrect ? ' (correct)' : ''}
                      </li>
                    ))}
                  </ul>
                  {question.explain ? <p className="mt-1.5 text-ink3">{question.explain}</p> : null}
                </div>
              ))
            )}
          </section>
        )}
      </fieldset>
    </div>
  );
}
