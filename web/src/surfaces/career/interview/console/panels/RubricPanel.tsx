import { useMemo, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { BookmarkPlusIcon, LayoutTemplateIcon, PlusIcon, StarIcon, Wand2Icon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import type { Recommendation, RubricCriterion } from '@/platform/api/interviewApi';
import { StudioSection, StudioStatusChip } from '@/shell/studioPrimitives';
import {
  useStudioSaveStatus,
  useStudioSessionData,
  useStudioSessionMeta,
} from '../StudioSessionProvider';
import { SaveStatusChip, hostPanel } from '../hostPanel';
import { RECOMMENDATIONS, newId } from '../interviewDomain';
import { patchConsoleConfig, useConsoleConfig, useFeatureEnabled } from '../consoleConfig';
import { buildRubric } from '../logic/rubricTemplates';
import { findRubricTemplate, useRubricTemplate, useRubricTemplates } from '../logic/rubricLibrary';
import { scoreRubric } from '../logic/scoreRubric';
import { isImeComposing } from '@/lib/utils/keyboard';
import { ImageSelect } from '../ImageSelect';
import { templateOptions, verdictOptions } from '../studioPictures';
import { lazyTemplates } from '../../templates/lazyTemplates';
import type { TemplatesMode } from '../../templates/RowTemplates';

const RubricTemplates = lazyTemplates(() =>
  import('../RubricTemplates').then((module) => module.RubricTemplates),
);
const VERDICT_OPTIONS = verdictOptions(RECOMMENDATIONS);

export function RubricBody() {
  const runtime = useAppRuntime();
  const { hydrated, loadError, patch } = useStudioSessionMeta();
  const status = useStudioSaveStatus();
  const { rubric: sessionRubric, recommendation } = useStudioSessionData();
  const config = useConsoleConfig();
  const templatesEnabled = useFeatureEnabled('scorecardTemplates');
  const template = useRubricTemplate(config.rubricTemplateId);
  const { all: templates } = useRubricTemplates();
  const options = useMemo(() => templateOptions(templates), [templates]);
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const fallbackRubric = useMemo(() => buildRubric(template), [template]);
  // Before hydration lands, `sessionRubric` is empty for two very different
  // reasons — a genuinely blank scorecard, or a session that has not loaded (or
  // failed to). Showing the template in the second case invites the host to star
  // a criterion that does not exist yet, which then persists over the real one.
  // Hold the criteria back until we know which it is.
  const rubric = sessionRubric.length > 0 ? sessionRubric : hydrated ? fallbackRubric : [];
  const [customLabel, setCustomLabel] = useState('');

  const score = scoreRubric(rubric, templatesEnabled ? template : null);

  const save = (next: RubricCriterion[], rec = recommendation) => {
    patch({ rubric: next, recommendation: rec });
  };

  const addCriterion = () => {
    const l = customLabel.trim();
    if (!l) return;
    save([...rubric, { id: newId(), label: l, score: 0, comment: '' }]);
    setCustomLabel('');
  };

  const criterionOf = (label: string) => template.criteria.find((item) => item.label === label);

  const loadTemplate = (id: string) => {
    const next = findRubricTemplate(id);
    const apply = () => {
      patchConsoleConfig({ rubricTemplateId: next.id }, runtime);
      save(buildRubric(next));
    };
    const scored = rubric.some((c) => c.score > 0 || !!c.comment?.trim());
    if (scored) {
      void requestConfirm({
        title: 'Replace scorecard template?',
        body: `Replace this scorecard with the "${next.label}" template? Its scores and comments are cleared.`,
        confirmLabel: 'Replace scorecard',
        tone: 'danger',
      }).then((ok) => {
        if (ok) apply();
      });
      return;
    }
    apply();
  };

  return (
    <div className="interview-rubric flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className={cn('interview-rubric__hint text-muted-foreground', chromeText.xs)}>
          Private scorecard — saves automatically.
        </p>
        <StudioStatusChip
          label="SCORE"
          value={`${rubric.filter((c) => c.score > 0).length}/${rubric.length}`}
          tone="accent"
        />
      </div>
      <SaveStatusChip status={status} />

      {templatesEnabled ? (
        <div className="flex items-center gap-1.5">
          <ImageSelect
            label="Scorecard template"
            value={template.id}
            options={options}
            onChange={(value) => patchConsoleConfig({ rubricTemplateId: value }, runtime)}
            size="sm"
            showHint
            className="min-w-0 flex-1"
          />
          <Tooltip label="Replace criteria with this template">
            <button
              tabIndex={0}
              type="button"
              onClick={() => loadTemplate(template.id)}
              aria-label="Load — replace criteria with this template"
              className={cn(
                'inline-flex items-center gap-1 border border-edge bg-secondary px-2 py-1 font-medium text-ink2 hover:text-ink',
                RADIUS_CTRL,
                chromeText.sm,
              )}
            >
              <Wand2Icon className="h-3 w-3" /> Load
            </button>
          </Tooltip>
          <Tooltip label="Browse and edit templates">
            <button
              tabIndex={0}
              type="button"
              onClick={() => setBrowsing('browse')}
              aria-label="Browse scorecard templates"
              className={cn(
                'grid size-7 shrink-0 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink pointer-coarse:size-11',
                RADIUS_CTRL,
              )}
            >
              <LayoutTemplateIcon className="h-3.5 w-3.5" aria-hidden />
            </button>
          </Tooltip>
          {sessionRubric.length > 0 ? (
            <Tooltip label="Save these criteria as a template">
              <button
                tabIndex={0}
                type="button"
                onClick={() => setBrowsing('save')}
                aria-label="Save these criteria as a template"
                className={cn(
                  'grid size-7 shrink-0 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink pointer-coarse:size-11',
                  RADIUS_CTRL,
                )}
              >
                <BookmarkPlusIcon className="h-3.5 w-3.5" aria-hidden />
              </button>
            </Tooltip>
          ) : null}
        </div>
      ) : null}
      <RubricTemplates
        mode={browsing}
        activeId={template.id}
        current={{
          criteria: rubric.map((item) => ({
            weight: 1,
            ...criterionOf(item.label),
            label: item.label,
          })),
        }}
        onUse={loadTemplate}
        onClose={() => setBrowsing(null)}
      />

      {templatesEnabled ? (
        <div
          className={cn(
            'flex items-center justify-between gap-2 border border-border bg-secondary/40 px-2 py-1.5',
            RADIUS_SHELL,
          )}
        >
          <span className="min-w-0">
            <span className={cn('block font-semibold text-ink', chromeText.sm)}>
              Weighted {score.weighted.toFixed(1)}/5 · {score.percent}%
            </span>
            <span className={cn('block text-muted-foreground', chromeText.xs)}>
              {score.scoredCount}/{rubric.length} scored · suggests{' '}
              {RECOMMENDATIONS.find((r) => r.value === score.recommendation)?.label ?? '—'}
            </span>
          </span>
          {score.recommendation && score.recommendation !== recommendation ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => save(rubric, score.recommendation)}
              className={cn(
                'shrink-0 bg-primary px-2 py-1 font-medium text-primary-foreground',
                RADIUS_CTRL,
                chromeText.xs,
              )}
            >
              Apply
            </button>
          ) : null}
        </div>
      ) : null}

      <StudioSection title="Criteria" defaultOpen>
        {!hydrated ? (
          <p
            role="status"
            className={cn('interview-rubric__loading text-muted-foreground', chromeText.xs)}
          >
            {loadError ? 'Scorecard did not load — retry to edit.' : 'Loading scorecard…'}
          </p>
        ) : null}
        <div className="flex flex-col gap-1.5">
          {rubric.map((c) => (
            <div
              key={c.id}
              className={cn(
                'interview-rubric-card flex flex-col gap-1 border border-edge bg-muted px-2 py-1.5',
                RADIUS_SHELL,
              )}
            >
              <div className="interview-rubric-card__head flex h-7 items-center justify-between gap-2">
                <span
                  className={cn(
                    'interview-rubric-card__label min-w-0 truncate font-medium text-ink',
                    chromeText.sm,
                  )}
                  title={c.label}
                >
                  {c.label}
                </span>
                {/* Each star sizes to the 24px pointer-target floor; the glyph
                    stays 14px so the row still reads as five small stars. */}
                <span className="interview-rubric-card__stars flex shrink-0 items-center">
                  {[1, 2, 3, 4, 5].map((s) => (
                    <button
                      tabIndex={0}
                      key={s}
                      type="button"
                      aria-label={`${c.label}: ${s} of 5`}
                      aria-pressed={c.score >= s}
                      className={cn('grid size-6 place-items-center', RADIUS_CTRL)}
                      onClick={() =>
                        save(
                          rubric.map((it) =>
                            it.id === c.id ? { ...it, score: it.score === s ? 0 : s } : it,
                          ),
                        )
                      }
                    >
                      <StarIcon
                        className={cn(
                          'h-3.5 w-3.5',
                          'interview-rubric-card__star',
                          c.score >= s ? 'fill-warn text-warn' : 'text-muted-foreground/40',
                        )}
                      />
                    </button>
                  ))}
                </span>
              </div>
              <input
                value={c.comment}
                onChange={(e) =>
                  save(
                    rubric.map((it) => (it.id === c.id ? { ...it, comment: e.target.value } : it)),
                  )
                }
                aria-label={`Comment on ${c.label}`}
                placeholder={criterionOf(c.label)?.lookFor ?? 'What they did or said'}
                className={cn(
                  'h-[26px] border border-edge bg-secondary px-2 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
                  'interview-rubric-card__comment',
                  RADIUS_CTRL,
                  chromeText.xs,
                )}
              />
            </div>
          ))}
        </div>
      </StudioSection>
      <div className="interview-rubric__add flex items-center gap-1.5">
        <input
          value={customLabel}
          onChange={(e) => setCustomLabel(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !isImeComposing(e)) addCriterion();
          }}
          aria-label="New criterion"
          placeholder="Handles edge cases"
          className={cn(
            'min-w-0 flex-1 border border-edge bg-secondary px-2 py-1 text-ink outline-none placeholder:text-muted-foreground focus:border-[var(--focus-ring)]',
            'interview-rubric__input',
            RADIUS_CTRL,
            chromeText.sm,
          )}
        />
        <button
          tabIndex={0}
          type="button"
          onClick={addCriterion}
          disabled={!customLabel.trim()}
          className={cn(
            'grid h-7 w-7 place-items-center border border-edge bg-secondary text-ink2 hover:text-ink disabled:opacity-40',
            'interview-rubric__add-button',
            RADIUS_CTRL,
          )}
          aria-label="Add criterion"
        >
          <PlusIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="interview-rubric__recommendation flex flex-col gap-1">
        <span
          className={cn(
            'interview-rubric__recommendation-label text-muted-foreground',
            chromeText.xs,
          )}
        >
          Overall recommendation
        </span>
        <ImageSelect
          label="Overall recommendation"
          value={recommendation}
          options={VERDICT_OPTIONS}
          onChange={(value) => patch({ rubric, recommendation: value as Recommendation }, 0)}
          size="sm"
          className="interview-rubric__select w-44"
        />
      </div>
    </div>
  );
}

export const InterviewScorecardPanelBody = hostPanel('Scorecard', RubricBody);
