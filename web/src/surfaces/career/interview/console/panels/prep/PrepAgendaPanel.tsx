/**
 * Prep · Agenda — the run of show, a section of the Plan card. Auto-generated
 * from duration + focus until the host detaches it; detached agendas are
 * reorderable with minute steppers and drive the room length directly.
 */
import {
  ArrowDownIcon,
  ArrowUpIcon,
  BookmarkPlusIcon,
  LayoutTemplateIcon,
  ListOrderedIcon,
  MinusIcon,
  PlusIcon,
  Trash2Icon,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { useToast } from '@linearbits/shared/ui/toast';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { TextInput } from '@linearbits/shared/ui/formControls';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { InterviewAgendaItem } from '@/lib/interview/interviewLaunch';
import { newId } from '../../interviewDomain';
import {
  detachAgenda,
  isAgendaDetached,
  resyncAgenda,
  setAgendaOverride,
  usePrepConfig,
  usePrepDraft,
} from '@/store/interview/prepDraftStore';
import { countLabel } from '@/lib/utils/plural';
import { DerivedBadge, PrepSection } from './prepUi';
import { lazyTemplates } from '../../../templates/lazyTemplates';
import type { TemplatesMode } from '../../../templates/RowTemplates';
import type { AgendaPayload } from './prepTemplates';

const AgendaTemplateDialog = lazyTemplates(() =>
  import('./PrepTemplateDialogs').then((module) => module.AgendaTemplateDialog),
);

const STEP_BTN =
  'grid h-5 w-5 shrink-0 place-items-center rounded-md border border-border bg-secondary text-muted-foreground transition-colors hover:text-ink disabled:opacity-30';

const TEMPLATE_BTN = cn(
  'inline-flex min-h-6 items-center gap-1 rounded-md px-1 text-ink2 transition-colors hover:text-ink pointer-coarse:min-h-11',
  chromeText.xs,
);

export function AgendaSection({ hideTitle = false }: { hideTitle?: boolean }) {
  const runtime = useAppRuntime();
  const draft = usePrepDraft();
  const config = usePrepConfig();
  const detached = isAgendaDetached(runtime);
  const agenda = config.brief.agenda;
  const total = agenda.reduce((sum, item) => sum + item.minutes, 0);

  const mutate = (updater: (items: InterviewAgendaItem[]) => InterviewAgendaItem[]) => {
    const base = detached ? (draft.agendaOverride ?? agenda) : agenda.map((item) => ({ ...item }));
    setAgendaOverride(updater(base.map((item) => ({ ...item }))), runtime);
  };

  const { push } = useToast();
  const [browsing, setBrowsing] = useState<TemplatesMode | null>(null);
  const { candidate, role, company } = draft;
  const context = useMemo(() => ({ candidate, role, company }), [candidate, role, company]);
  const pickPlan = (items: AgendaPayload['items'], title: string) => {
    if (items.length === 0) return;
    const before = detached ? draft.agendaOverride : undefined;
    setAgendaOverride(
      items.map((item) => ({ ...item, id: newId('agenda') })),
      runtime,
    );
    push(`Run of show set to “${title}”`, 'good', {
      label: 'Undo',
      onClick: () => (before ? setAgendaOverride(before, runtime) : resyncAgenda(runtime)),
    });
  };

  const move = (index: number, delta: number) =>
    mutate((items) => {
      const next = [...items];
      const target = index + delta;
      if (target < 0 || target >= next.length) return next;
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item!);
      return next;
    });

  const setMinutes = (index: number, minutes: number) =>
    mutate((items) =>
      items.map((item, i) => (i === index ? { ...item, minutes: Math.max(1, minutes) } : item)),
    );

  const rename = (index: number, label: string) =>
    mutate((items) => items.map((item, i) => (i === index ? { ...item, label } : item)));

  const remove = (index: number) =>
    mutate((items) => (items.length > 1 ? items.filter((_, i) => i !== index) : items));

  const add = () =>
    mutate((items) => [
      ...items,
      { id: newId('agenda'), label: 'New section', detail: '', minutes: 5 },
    ]);

  return (
    <PrepSection
      kind="prep-agenda"
      icon={ListOrderedIcon}
      title="Run of show"
      hideTitle={hideTitle}
      meta={`${countLabel(agenda.length, 'section')} · ${total}m${detached ? ' · sets room length' : ''}`}
      actions={
        <DerivedBadge
          detached={detached}
          onDetach={() => detachAgenda(runtime)}
          onResync={() => resyncAgenda(runtime)}
        />
      }
    >
      <div className="flex shrink-0 flex-wrap items-center gap-1">
        <button
          tabIndex={0}
          type="button"
          onClick={() => setBrowsing('browse')}
          className={TEMPLATE_BTN}
        >
          <LayoutTemplateIcon className="h-3 w-3" aria-hidden /> Templates
        </button>
        {detached ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => setBrowsing('save')}
            className={TEMPLATE_BTN}
          >
            <BookmarkPlusIcon className="h-3 w-3" aria-hidden /> Save as template
          </button>
        ) : null}
      </div>
      <AgendaTemplateDialog
        mode={browsing}
        context={context}
        current={{
          items: agenda.map(({ label, detail, minutes }) => ({ label, detail, minutes })),
        }}
        onUse={pickPlan}
        onClose={() => setBrowsing(null)}
      />
      {/* Natural height, no flex-1: inside the shell's scroller a shrunk list
          would spill its min-height rows under the caption below it. */}
      <ol className="flex shrink-0 flex-col gap-1">
        {agenda.map((item, index) => (
          <li
            key={item.id}
            className="flex min-h-9 shrink-0 items-center gap-1.5 rounded-theme border border-border bg-secondary px-2 py-1"
          >
            <span
              className={cn(
                'w-4 shrink-0 text-center font-mono font-semibold text-muted-foreground',
                chromeText['2xs'],
              )}
            >
              {index + 1}
            </span>
            <span className="min-w-0 flex-1">
              {detached ? (
                <>
                  <TextInput
                    value={item.label}
                    onChange={(event) => rename(index, event.target.value)}
                    aria-label={`Section ${index + 1} name`}
                    className="h-6 px-1.5 py-0"
                  />
                  {item.detail ? (
                    <span className={cn('block px-1.5 text-muted-foreground', chromeText['2xs'])}>
                      {item.detail}
                    </span>
                  ) : null}
                </>
              ) : (
                <>
                  <span className={cn('block truncate font-medium text-ink', chromeText.xs)}>
                    {item.label}
                  </span>
                  {item.detail ? (
                    <span className={cn('block truncate text-muted-foreground', chromeText['2xs'])}>
                      {item.detail}
                    </span>
                  ) : null}
                </>
              )}
            </span>
            {detached ? (
              <span className="flex shrink-0 items-center gap-0.5">
                <Tooltip label="Fewer minutes">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Remove a minute from ${item.label}`}
                    onClick={() => setMinutes(index, item.minutes - 1)}
                    disabled={item.minutes <= 1}
                    className={STEP_BTN}
                  >
                    <MinusIcon className="h-2.5 w-2.5" />
                  </button>
                </Tooltip>
                <span
                  className={cn(
                    'w-8 text-center font-mono font-semibold tabular-nums text-ink',
                    chromeText.xs,
                  )}
                >
                  {item.minutes}m
                </span>
                <Tooltip label="More minutes">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Add a minute to ${item.label}`}
                    onClick={() => setMinutes(index, item.minutes + 1)}
                    className={STEP_BTN}
                  >
                    <PlusIcon className="h-2.5 w-2.5" />
                  </button>
                </Tooltip>
                <Tooltip label="Move up">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Move ${item.label} up`}
                    onClick={() => move(index, -1)}
                    disabled={index === 0}
                    className={STEP_BTN}
                  >
                    <ArrowUpIcon className="h-2.5 w-2.5" />
                  </button>
                </Tooltip>
                <Tooltip label="Move down">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Move ${item.label} down`}
                    onClick={() => move(index, 1)}
                    disabled={index === agenda.length - 1}
                    className={STEP_BTN}
                  >
                    <ArrowDownIcon className="h-2.5 w-2.5" />
                  </button>
                </Tooltip>
                <Tooltip label="Remove section">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label={`Remove ${item.label}`}
                    onClick={() => remove(index)}
                    disabled={agenda.length <= 1}
                    className={cn(STEP_BTN, 'hover:bg-badbg hover:text-bad')}
                  >
                    <Trash2Icon className="h-2.5 w-2.5" />
                  </button>
                </Tooltip>
              </span>
            ) : (
              <span
                className={cn(
                  'shrink-0 rounded-full border border-border bg-card px-1.5 py-0.5 font-mono font-semibold text-ink',
                  chromeText['2xs'],
                )}
              >
                {item.minutes}m
              </span>
            )}
          </li>
        ))}
      </ol>

      {detached ? (
        <div className="flex shrink-0 items-center justify-between gap-2">
          <button
            tabIndex={0}
            type="button"
            onClick={add}
            className={cn(
              'inline-flex items-center gap-1 rounded-theme border border-dashed border-border px-2 py-1 font-medium text-muted-foreground transition-colors hover:border-edge2 hover:text-ink',
              chromeText.xs,
            )}
          >
            <PlusIcon className="h-3 w-3" /> Add section
          </button>
          <Tooltip
            label={
              total === draft.durationMinutes
                ? 'Matches the selected duration'
                : `Differs from the ${draft.durationMinutes}m duration — the agenda wins`
            }
          >
            <span
              className={cn(
                'font-mono font-semibold tabular-nums',
                total === draft.durationMinutes ? 'text-muted-foreground' : 'text-warn',
                chromeText.xs,
              )}
              aria-label={
                total === draft.durationMinutes
                  ? `Total ${total} minutes — matches the selected duration`
                  : `Total ${total} minutes — differs from the ${draft.durationMinutes}m duration, the agenda wins`
              }
            >
              Σ {total}m
            </span>
          </Tooltip>
        </div>
      ) : (
        <p className={cn('shrink-0 text-muted-foreground', chromeText['2xs'])}>
          Auto-generated from duration + focus. Detach to edit.
        </p>
      )}
    </PrepSection>
  );
}
