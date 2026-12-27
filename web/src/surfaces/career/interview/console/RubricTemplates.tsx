/** Scorecard templates: browse, use, and keep your own. Loaded when first opened. */
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { RowTemplates, type TemplatesMode } from '../templates/RowTemplates';
import type { TemplateRowsShape } from '../templates/RowsTemplateDialog';
import {
  RUBRIC_MAX_CRITERIA,
  RUBRIC_MAX_WEIGHT,
  readRubricCriteria,
  useRubricLibrary,
  type RubricPayload,
} from './logic/rubricLibrary';
import { RUBRIC_CATEGORIES } from './logic/rubricTemplates';

const SHAPE: TemplateRowsShape = {
  rowNoun: 'Criterion',
  rowFields: [
    { key: 'label', label: 'Name', placeholder: 'Handles edge cases', maxLength: 80 },
    { key: 'weight', label: 'Weight', type: 'number', min: 1, max: RUBRIC_MAX_WEIGHT },
    {
      key: 'lookFor',
      label: 'Example evidence',
      placeholder: 'Caught the empty-list case without a prompt',
      maxLength: 160,
      className: 'basis-full',
    },
  ],
  minRows: 1,
  maxRows: RUBRIC_MAX_CRITERIA,
  newRow: { label: '', weight: '2', lookFor: '' },
};

function RubricPreview({ payload }: { readonly payload: RubricPayload }) {
  const criteria = readRubricCriteria(payload);
  const heaviest = Math.max(1, ...criteria.map((item) => item.weight));
  return (
    <ul aria-hidden="true" className="m-0 flex list-none flex-col gap-1 p-0">
      {criteria.slice(0, 6).map((item) => (
        <li key={item.label} className="flex items-center gap-2 text-[12px] text-ink3">
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
          <span className="h-1 w-12 shrink-0 overflow-hidden rounded-full bg-panel2">
            <span
              className="block h-full rounded-full bg-accent"
              style={{ inlineSize: `${(item.weight / heaviest) * 100}%` }}
            />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function RubricTemplates({
  mode,
  activeId,
  current,
  onUse,
  onClose,
}: {
  readonly mode: TemplatesMode;
  readonly activeId?: string | undefined;
  readonly current?: RubricPayload | undefined;
  readonly onUse: (id: string) => void;
  readonly onClose: () => void;
}) {
  const view = useRubricLibrary();
  return (
    <RowTemplates
      mode={mode}
      noun="scorecard"
      namePlaceholder="Platform team scorecard"
      title="Scorecard templates"
      description="Criteria and weights to score against. Heavier criteria count more."
      view={view}
      categories={RUBRIC_CATEGORIES}
      activeId={activeId}
      shape={SHAPE}
      current={current}
      createLabel="New scorecard"
      renderPreview={({ payload }) => <RubricPreview payload={payload} />}
      renderMeta={({ payload }) => `${readRubricCriteria(payload).length} criteria`}
      previewText={(payload) => payload.criteria.map((item) => item.label).join('\n')}
      toRows={({ criteria }) => ({
        head: {},
        rows: criteria.map((item) => ({
          label: item.label,
          weight: String(item.weight),
          lookFor: item.lookFor ?? '',
        })),
      })}
      fromRows={({ rows }) => {
        const criteria = readRubricCriteria({
          criteria: rows.map((row) => ({ ...row, weight: Number(row['weight']) })),
        });
        if (criteria.length < rows.length) {
          throw new Error('Two criteria have the same name. Give each one its own.');
        }
        return { criteria };
      }}
      onUse={(_payload, template: TemplateDefinition<RubricPayload>) => onUse(template.id)}
      onClose={onClose}
    />
  );
}
