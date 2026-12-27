/** Column sets for the retro board: browse, use, and keep your own. Loaded when first opened. */
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { RowTemplates, type TemplatesMode } from '../../templates/RowTemplates';
import type { TemplateRowsShape } from '../../templates/RowsTemplateDialog';
import { useRetroLibrary, type RetroPayload } from './retroLibrary';
import { MAX_RETRO_COLUMNS, readRetroColumns } from './retroLogic';
import { RETRO_CATEGORIES } from './retroTemplates';

const SHAPE: TemplateRowsShape = {
  rowNoun: 'Column',
  rowFields: [
    { key: 'title', label: 'Title', placeholder: 'Surprised us', maxLength: 40 },
    {
      key: 'hint',
      label: 'Hint',
      placeholder: 'What nobody saw coming, good or bad',
      maxLength: 120,
      className: 'flex-[2_1_16rem]',
    },
  ],
  minRows: 1,
  maxRows: MAX_RETRO_COLUMNS,
  newRow: { title: '', hint: '' },
};

function RetroPreview({ payload }: { readonly payload: RetroPayload }) {
  return (
    <span aria-hidden="true" className="flex gap-1">
      {readRetroColumns(payload.columns).map((column, index) => (
        <span
          key={index}
          className="flex min-w-0 flex-1 flex-col gap-1 rounded-sm bg-panel2 p-1 text-[12px] text-ink3"
        >
          <span className="truncate">{column.title}</span>
          <span className="h-1.5 rounded-sm bg-edge" />
          <span className="h-1.5 w-2/3 rounded-sm bg-edge" />
        </span>
      ))}
    </span>
  );
}

export function RetroTemplateDialog({
  mode,
  activeId,
  current,
  onUse,
  onClose,
}: {
  readonly mode: TemplatesMode;
  readonly activeId?: string | undefined;
  readonly current?: RetroPayload | undefined;
  readonly onUse: (payload: RetroPayload, id: string) => void;
  readonly onClose: () => void;
}) {
  return (
    <RowTemplates
      mode={mode}
      noun="retro"
      namePlaceholder="Release retro"
      title="Retro templates"
      description="Cards already on the board stay, in the same column position."
      view={useRetroLibrary()}
      categories={RETRO_CATEGORIES}
      activeId={activeId}
      shape={SHAPE}
      current={current}
      createLabel="New retro"
      useLabel="Use columns"
      renderPreview={({ payload }) => <RetroPreview payload={payload} />}
      previewText={({ columns }) =>
        columns.map((column) => `${column.title}\n${column.hint}`).join('\n\n')
      }
      toRows={({ columns }) => ({ head: {}, rows: readRetroColumns(columns) })}
      fromRows={({ rows }) => ({ columns: readRetroColumns(rows) })}
      onUse={(payload, template: TemplateDefinition<RetroPayload>) => onUse(payload, template.id)}
      onClose={onClose}
    />
  );
}
