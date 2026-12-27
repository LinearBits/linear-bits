/** Objectives and run-of-show plans: browse, fill in, and keep your own. Loaded when first opened. */
import type { TemplateValues } from '@linearbits/shared/templates';
import { useTemplateLibrary } from '@/lib/templates';
import { RowTemplates, type TemplatesMode } from '../../../templates/RowTemplates';
import type { TemplateRowsShape } from '../../../templates/RowsTemplateDialog';
import { TextTemplates } from '../../../templates/TextTemplates';
import {
  AGENDA_MAX_ITEMS,
  AGENDA_TEMPLATES,
  OBJECTIVE_TEMPLATES,
  PREP_CATEGORIES,
  PREP_VARIABLES,
  readAgendaItems,
  type AgendaPayload,
} from './prepTemplates';

const OBJECTIVE_PARTS = [
  {
    key: 'objective',
    label: 'Objective',
    multiline: true,
    placeholder: 'Decide whether {{candidate}} can own the {{role}} work without close support.',
  },
];

export function ObjectiveTemplateDialog({
  mode,
  context,
  current,
  onUse,
  onClose,
}: {
  readonly mode: TemplatesMode;
  readonly context: TemplateValues;
  readonly current: string;
  readonly onUse: (objective: string) => void;
  readonly onClose: () => void;
}) {
  const view = useTemplateLibrary('learn', 'interview-objectives', OBJECTIVE_TEMPLATES);
  return (
    <TextTemplates
      mode={mode}
      noun="objective"
      title="Decision objectives"
      description="One or two sentences on what this interview must settle."
      view={view}
      categories={PREP_CATEGORIES}
      parts={OBJECTIVE_PARTS}
      suggestedVariables={PREP_VARIABLES}
      current={{ objective: current }}
      context={context}
      contextLabel="From this brief"
      createLabel="New objective"
      useLabel="Use objective"
      previewText={(payload) => payload['objective'] ?? ''}
      onUse={(payload) => onUse((payload['objective'] ?? '').trim())}
      onClose={onClose}
    />
  );
}

const AGENDA_SHAPE: TemplateRowsShape = {
  rowNoun: 'Section',
  rowFields: [
    { key: 'label', label: 'Name', placeholder: 'Test and improve', maxLength: 80 },
    { key: 'minutes', label: 'Minutes', type: 'number', min: 1, max: 180 },
    {
      key: 'detail',
      label: 'Note',
      placeholder: 'Their own cases first, then the time and space cost',
      maxLength: 200,
      className: 'basis-full',
    },
  ],
  minRows: 1,
  maxRows: AGENDA_MAX_ITEMS,
  newRow: { label: '', minutes: '5', detail: '' },
  summary: (rows) =>
    `${rows.reduce((sum, row) => sum + (Number(row['minutes']) || 0), 0)} minutes in total`,
};

const minutesOf = (payload: AgendaPayload) =>
  readAgendaItems(payload).reduce((sum, item) => sum + item.minutes, 0);

export function AgendaTemplateDialog({
  mode,
  context,
  current,
  onUse,
  onClose,
}: {
  readonly mode: TemplatesMode;
  readonly context: TemplateValues;
  readonly current: AgendaPayload;
  readonly onUse: (items: AgendaPayload['items'], title: string) => void;
  readonly onClose: () => void;
}) {
  const view = useTemplateLibrary('learn', 'interview-agendas', AGENDA_TEMPLATES);
  return (
    <RowTemplates
      mode={mode}
      noun="run of show"
      namePlaceholder="Platform team, round two"
      title="Run of show"
      description="Sections and minutes. The total sets how long the room stays open."
      view={view}
      categories={PREP_CATEGORIES}
      shape={AGENDA_SHAPE}
      current={current}
      context={context}
      contextLabel="From this brief"
      createLabel="New run of show"
      useLabel="Use plan"
      renderPreview={({ payload }) => (
        <span aria-hidden="true" className="flex flex-col gap-0.5 text-[12px] text-ink3">
          {readAgendaItems(payload)
            .slice(0, 5)
            .map((item, index) => (
              <span key={index} className="flex gap-2">
                <span className="w-6 shrink-0 text-end tabular-nums">{item.minutes}</span>
                <span className="min-w-0 truncate">{item.label.replace(/\{\{.*?\}\}/g, '…')}</span>
              </span>
            ))}
        </span>
      )}
      renderMeta={({ payload }) => `${minutesOf(payload)} min`}
      previewText={(payload) =>
        readAgendaItems(payload)
          .map((item) => `${item.minutes} min · ${item.label}\n${item.detail}`)
          .join('\n\n')
      }
      toRows={(payload) => ({
        head: {},
        rows: readAgendaItems(payload).map((item) => ({ ...item, minutes: String(item.minutes) })),
      })}
      fromRows={({ rows }) => ({
        items: readAgendaItems({
          items: rows.map((row) => ({ ...row, minutes: Number(row['minutes']) })),
        }),
      })}
      onUse={(payload, template) => onUse(readAgendaItems(payload), template.title)}
      onClose={onClose}
    />
  );
}
