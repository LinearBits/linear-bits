/** Prep · Loop — duration, focus areas, and the derived scorecard preview (inside Setup). */
import { useMemo } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CheckIcon,
  Code2Icon,
  MessageSquareTextIcon,
  WorkflowIcon,
  type LucideIcon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import type { InterviewFocus } from '@/lib/interview/interviewLaunch';
import {
  PREP_DURATIONS,
  isAgendaDetached,
  togglePrepFocus,
  updatePrepDraft,
  usePrepConfig,
  usePrepDraft,
} from '@/store/interview/prepDraftStore';
import { ImageSelect } from '../../ImageSelect';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { durationOptions } from '../../studioPictures';
import { PrepFieldLabel } from './prepUi';

const FOCUS: Array<{ id: InterviewFocus; label: string; detail: string; icon: LucideIcon }> = [
  { id: 'coding', label: 'Coding', detail: 'Implementation and trade-offs', icon: Code2Icon },
  {
    id: 'system-design',
    label: 'System design',
    detail: 'Architecture, scale, and reliability',
    icon: WorkflowIcon,
  },
  {
    id: 'behavioral',
    label: 'Behavioral',
    detail: 'Ownership, impact, and growth',
    icon: MessageSquareTextIcon,
  },
];

/** The loop controls, rendered as the Loop section of the Setup card. */
export function PrepLoopFields() {
  const runtime = useAppRuntime();
  const draft = usePrepDraft();
  const config = usePrepConfig();
  const agendaDetached = isAgendaDetached(runtime);
  const durations = useMemo(() => durationOptions(PREP_DURATIONS), []);

  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-1">
        <PrepFieldLabel>Duration</PrepFieldLabel>
        <ImageSelect
          label="Interview duration"
          value={String(draft.durationMinutes)}
          options={durations}
          onChange={(value) =>
            updatePrepDraft(
              'durationMinutes',
              Number(value) as (typeof PREP_DURATIONS)[number],
              runtime,
            )
          }
          showHint
        />
        {agendaDetached ? (
          <p className={cn('text-muted-foreground', chromeText['2xs'])}>
            Agenda is detached — room length follows the agenda ({config.durationMinutes}m).
          </p>
        ) : null}
      </div>

      <div className="grid gap-1">
        <PrepFieldLabel>Evidence to collect</PrepFieldLabel>
        <div className="nodrag flex flex-wrap gap-1" role="group" aria-label="Evidence to collect">
          {FOCUS.map((option) => {
            const selected = draft.focus.includes(option.id);
            const Icon = option.icon;
            return (
              <Tooltip key={option.id} label={option.detail}>
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => togglePrepFocus(option.id, runtime)}
                  className={cn(
                    'flex h-7 items-center gap-1.5 rounded-full border px-2.5 transition-colors',
                    selected
                      ? 'border-border-brand bg-accentbg text-ink'
                      : 'border-border bg-secondary text-muted-foreground hover:border-edge2 hover:text-ink',
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className={cn('font-semibold', chromeText.xs)}>{option.label}</span>
                  {selected ? <CheckIcon className="h-3 w-3 shrink-0 studio-accent-ink" /> : null}
                </button>
              </Tooltip>
            );
          })}
        </div>
      </div>

      <div className="grid gap-1">
        <StudioMetaLabel>Scorecard (derived)</StudioMetaLabel>
        <div className="flex flex-wrap gap-1">
          {config.rubric.map((criterion) => (
            <span
              key={criterion.id}
              className={cn(
                'rounded-full border border-border bg-muted px-1.5 py-0.5 text-muted-foreground',
                chromeText['2xs'],
              )}
            >
              {criterion.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
