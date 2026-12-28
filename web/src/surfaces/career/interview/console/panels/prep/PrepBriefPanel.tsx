/**
 * Prep · Setup — one card for who is interviewed for what (the brief) and how
 * the loop runs (duration, evidence, derived scorecard). Sections sit side by
 * side once the card is wide enough.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  AlertTriangleIcon,
  CheckIcon,
  GaugeIcon,
  LayoutTemplateIcon,
  UsersRoundIcon,
} from 'lucide-react';
import { useToast } from '@linearbits/shared/ui/toast';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { TextArea, TextInput } from '@linearbits/shared/ui/formControls';
import { countLabel } from '@/lib/utils/plural';
import {
  confirmPrepAutofill,
  updatePrepDraft,
  usePrepConfig,
  usePrepDraft,
  usePrepUnconfirmed,
} from '@/store/interview/prepDraftStore';
import { ImageCombobox } from '../../ImageSelect';
import {
  COMPANY_FALLBACK_ART,
  COMPANY_OPTIONS,
  ROLE_FALLBACK_ART,
  ROLE_OPTIONS,
} from '../../studioPictures';
import { PrepLoopFields } from './PrepLoopPanel';
import { PrepFieldLabel, PrepPanelShell, PrepSection, focusPrepSectionWithRetry } from './prepUi';
import { hasOwn } from '@/lib/runtime/hasOwn';
import { defaultInterviewPrepDraft } from '@/lib/interview/interviewLaunch';
import { lazyTemplates } from '../../../templates/lazyTemplates';
import type { TemplatesMode } from '../../../templates/RowTemplates';

const ObjectiveTemplateDialog = lazyTemplates(() =>
  import('./PrepTemplateDialogs').then((module) => module.ObjectiveTemplateDialog),
);

const TEXT_BTN = cn(
  'inline-flex min-h-6 items-center gap-1 rounded-md px-1 text-ink2 transition-colors hover:text-ink pointer-coarse:min-h-11',
  chromeText.xs,
);

const UNCONFIRMED_LABEL: Record<string, string> = {
  role: 'role',
  company: 'company',
  objective: 'objective',
  focus: 'focus',
};

export function PrepBriefBody() {
  const runtime = useAppRuntime();
  const draft = usePrepDraft();
  const config = usePrepConfig();
  const unconfirmed = usePrepUnconfirmed();
  const objectiveId = useId();
  const autofocused = useRef(false);
  const [autofillWarning, setAutofillWarning] = useState<string | null>(null);

  useEffect(() => {
    const onWarn = (event: Event) => {
      const reason = (event as CustomEvent<{ reason?: string }>).detail?.reason;
      if (reason) setAutofillWarning(reason);
    };
    window.addEventListener('studio-prep-autofill-warning', onWarn);
    return () => window.removeEventListener('studio-prep-autofill-warning', onWarn);
  }, []);

  // Form muscle memory: land in the first empty required field exactly once.
  // Retries past the seed retile so the focus survives the initial commits.
  useEffect(() => {
    if (autofocused.current || draft.candidate.trim()) return;
    autofocused.current = true;
    const t = window.setTimeout(() => focusPrepSectionWithRetry('prep-brief'), 150);
    return () => window.clearTimeout(t);
  }, [draft.candidate]);

  const missing = !draft.role.trim()
    ? 'Add the role being evaluated'
    : !draft.objective.trim()
      ? 'Define the decision objective'
      : '';
  const { push } = useToast();
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const { candidate, role, company } = draft;
  const context = useMemo(() => ({ candidate, role, company }), [candidate, role, company]);
  const pickObjective = (next: string) => {
    const before = draft.objective;
    updatePrepDraft('objective', next, runtime);
    if (before.trim() && before !== defaultInterviewPrepDraft().objective && before !== next) {
      push('Replaced your objective', 'info', {
        label: 'Undo',
        onClick: () => updatePrepDraft('objective', before, runtime),
      });
    }
  };
  const briefUnconfirmed = unconfirmed.filter((field) => hasOwn(UNCONFIRMED_LABEL, field));

  return (
    <PrepPanelShell
      kind="prep-brief"
      lamp={{
        done: !missing,
        hint:
          missing ||
          `${draft.candidate.trim() || 'Candidate TBD'} · ${draft.role.trim()} · ${config.durationMinutes}m`,
      }}
      badge={
        briefUnconfirmed.length > 0 ? (
          <Tooltip
            label={`Auto-filled from the job post: ${briefUnconfirmed
              .map((field) => UNCONFIRMED_LABEL[field])
              .join(', ')}. Click to confirm.`}
            className="shrink-0"
          >
            <button
              tabIndex={0}
              type="button"
              onClick={() => confirmPrepAutofill(runtime)}
              aria-label={`Review autofill — auto-filled from the job post: ${briefUnconfirmed
                .map((field) => UNCONFIRMED_LABEL[field])
                .join(', ')}. Click to confirm.`}
              className={cn(
                'flex shrink-0 items-center gap-1 rounded-full border border-warn bg-warnbg px-1.5 py-0.5 font-semibold text-warn transition-colors hover:border-good hover:bg-goodbg hover:text-good',
                chromeText['2xs'],
              )}
            >
              <CheckIcon className="h-2.5 w-2.5" />
              Review autofill
            </button>
          </Tooltip>
        ) : null
      }
    >
      <div className="prep-merged">
        <div className="prep-merged__grid">
          <PrepSection kind="prep-brief" icon={UsersRoundIcon} title="Brief" meta="Who and why">
            <div className="prep-brief-form flex min-h-0 flex-col gap-2">
              {autofillWarning ? (
                <div
                  role="status"
                  className={cn(
                    'flex items-start gap-2 rounded-lg border border-warn bg-warnbg px-2.5 py-2 text-warn',
                    chromeText.xs,
                  )}
                >
                  <AlertTriangleIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                  <span className="min-w-0 flex-1">{autofillWarning}</span>
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => setAutofillWarning(null)}
                    className="shrink-0 font-semibold underline-offset-2 hover:underline"
                  >
                    Dismiss
                  </button>
                </div>
              ) : null}

              <div className="prep-brief-form__grid grid gap-2">
                <label className="grid gap-1">
                  <PrepFieldLabel>Candidate</PrepFieldLabel>
                  <span className="relative">
                    <UsersRoundIcon className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-muted-foreground" />
                    <TextInput
                      value={draft.candidate}
                      onChange={(event) =>
                        updatePrepDraft('candidate', event.target.value, runtime)
                      }
                      placeholder="Priya Shah"
                      className="pl-7"
                    />
                  </span>
                </label>

                <div className="grid gap-1">
                  <PrepFieldLabel>Role</PrepFieldLabel>
                  <ImageCombobox
                    label="Role"
                    value={draft.role}
                    options={ROLE_OPTIONS}
                    onChange={(value) => updatePrepDraft('role', value, runtime)}
                    placeholder="Senior backend engineer"
                    fallbackArt={ROLE_FALLBACK_ART}
                  />
                </div>

                <div className="grid gap-1 prep-brief-form__wide">
                  <PrepFieldLabel>Company or team</PrepFieldLabel>
                  <ImageCombobox
                    label="Company or team"
                    value={draft.company}
                    options={COMPANY_OPTIONS}
                    onChange={(value) => updatePrepDraft('company', value, runtime)}
                    placeholder="Payments team at Northwind"
                    fallbackArt={COMPANY_FALLBACK_ART}
                  />
                </div>

                <div className="grid gap-1 prep-brief-form__wide">
                  <span className="flex flex-wrap items-center justify-between gap-x-2">
                    <label htmlFor={objectiveId}>
                      <PrepFieldLabel>Decision objective</PrepFieldLabel>
                    </label>
                    <span className="flex items-center gap-1">
                      <button
                        tabIndex={0}
                        type="button"
                        className={TEXT_BTN}
                        onClick={() => setBrowsing('browse')}
                      >
                        <LayoutTemplateIcon className="h-3 w-3" aria-hidden /> Templates
                      </button>
                      {draft.objective.trim() ? (
                        <button
                          tabIndex={0}
                          type="button"
                          className={TEXT_BTN}
                          onClick={() => setBrowsing('save')}
                        >
                          Save as template
                        </button>
                      ) : null}
                    </span>
                  </span>
                  <TextArea
                    id={objectiveId}
                    value={draft.objective}
                    onChange={(event) => updatePrepDraft('objective', event.target.value, runtime)}
                    rows={2}
                    placeholder="Decide whether Priya can lead the ledger project from day one."
                  />
                  <ObjectiveTemplateDialog
                    mode={browsing}
                    context={context}
                    current={draft.objective}
                    onUse={pickObjective}
                    onClose={() => setBrowsing(null)}
                  />
                </div>
              </div>

              {draft.candidate.trim() ? null : (
                <p className={cn('text-muted-foreground', chromeText['2xs'])}>
                  Tip: paste a job post anywhere on the board to auto-fill this card.
                </p>
              )}
            </div>
          </PrepSection>

          <PrepSection
            kind="prep-loop"
            icon={GaugeIcon}
            title="Loop"
            meta={`${config.durationMinutes}m · ${countLabel(config.questions.length, 'question')} · ${countLabel(config.rubric.length, 'criterion', 'criteria')}`}
          >
            <PrepLoopFields />
          </PrepSection>
        </div>
      </div>
    </PrepPanelShell>
  );
}
