/** Schedules for the stage timer: browse, use, and keep your own. Loaded when first opened. */
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { RowTemplates, type TemplatesMode } from '../../templates/RowTemplates';
import type { TemplateRowsShape } from '../../templates/RowsTemplateDialog';
import { useTimerLibrary, type TimerPayload } from './timerLibrary';
import { MAX_MINUTES, MAX_STAGES, readTimerStages } from './timerLogic';
import { TIMER_CATEGORIES } from './timerTemplates';

const minutesOf = (payload: TimerPayload) =>
  readTimerStages(payload.stages).reduce((sum, stage) => sum + stage.minutes, 0);

const SHAPE: TemplateRowsShape = {
  rowNoun: 'Stage',
  rowFields: [
    { key: 'name', label: 'Name', placeholder: 'Clarify the problem', maxLength: 60 },
    { key: 'minutes', label: 'Minutes', type: 'number', min: 1, max: MAX_MINUTES },
    {
      key: 'description',
      label: 'Note',
      placeholder: 'Restate it in your own words before writing code',
      maxLength: 160,
      className: 'basis-full',
    },
  ],
  minRows: 1,
  maxRows: MAX_STAGES,
  newRow: { name: '', minutes: '10', description: '' },
  summary: (rows) =>
    `${rows.reduce((sum, row) => sum + (Number(row['minutes']) || 0), 0)} minutes in total`,
};

function TimerPreview({ payload }: { readonly payload: TimerPayload }) {
  const stages = readTimerStages(payload.stages);
  return (
    <span aria-hidden="true" className="flex flex-col gap-1.5">
      <span className="flex h-1.5 gap-0.5">
        {stages.map((stage, index) => (
          <span
            key={index}
            className="h-full min-w-1 rounded-full bg-accent"
            style={{ flex: stage.minutes, opacity: index % 2 ? 0.45 : 0.85 }}
          />
        ))}
      </span>
      <span className="line-clamp-2 text-[12px] leading-snug text-ink3">
        {stages.map((stage) => stage.name).join(' · ')}
      </span>
    </span>
  );
}

export function TimerTemplateDialog({
  mode,
  activeId,
  current,
  onUse,
  onClose,
}: {
  readonly mode: TemplatesMode;
  readonly activeId?: string | undefined;
  readonly current?: TimerPayload | undefined;
  readonly onUse: (payload: TimerPayload, id: string) => void;
  readonly onClose: () => void;
}) {
  return (
    <RowTemplates
      mode={mode}
      noun="schedule"
      namePlaceholder="Backend onsite, 50 minutes"
      title="Schedules"
      description="Using one starts the timer again from its first stage."
      view={useTimerLibrary()}
      categories={TIMER_CATEGORIES}
      activeId={activeId}
      shape={SHAPE}
      current={current}
      createLabel="New schedule"
      useLabel="Use schedule"
      renderPreview={({ payload }) => <TimerPreview payload={payload} />}
      renderMeta={({ payload }) => `${minutesOf(payload)} min`}
      previewText={({ stages }) =>
        stages
          .map((stage) => `${stage.minutes} min · ${stage.name}\n${stage.description}`)
          .join('\n\n')
      }
      toRows={({ stages }) => ({
        head: {},
        rows: readTimerStages(stages).map((stage) => ({
          ...stage,
          minutes: String(stage.minutes),
        })),
      })}
      fromRows={({ rows }) => ({
        stages: readTimerStages(rows.map((row) => ({ ...row, minutes: Number(row['minutes']) }))),
      })}
      onUse={(payload, template: TemplateDefinition<TimerPayload>) => onUse(payload, template.id)}
      onClose={onClose}
    />
  );
}
