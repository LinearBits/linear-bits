/** A list of templates made of rows, with the person's own beside the built-in ones. */
import { useToast } from '@linearbits/shared/ui/toast';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import type { TemplateLibraryView } from '@/lib/templates';
import { OwnEvents } from './OwnEvents';
import {
  RowsTemplateDialog,
  type RowsTemplateResult,
  type TemplateRowsDraft,
  type TemplateRowsShape,
} from './RowsTemplateDialog';
import {
  TemplatesDialog,
  type TemplateEditing,
  type TemplatesDialogProps,
} from './TemplatesDialog';

/** `save` opens straight on "Save as template" with what is on screen now. */
export type TemplatesMode = 'browse' | 'save';

export interface RowTemplatesProps<TPayload> extends Omit<
  TemplatesDialogProps<TPayload>,
  'renderEditor'
> {
  readonly mode: TemplatesMode;
  /** "scorecard", "schedule": used in headings and messages. */
  readonly noun: string;
  readonly namePlaceholder?: string | undefined;
  readonly shape: TemplateRowsShape;
  readonly toRows: (payload: TPayload) => TemplateRowsDraft;
  readonly fromRows: (draft: TemplateRowsDraft) => TPayload;
  readonly current?: TPayload | undefined;
}

export function RowTemplates<TPayload>({
  mode,
  noun,
  namePlaceholder,
  shape,
  toRows,
  fromRows,
  current,
  ...dialog
}: RowTemplatesProps<TPayload>) {
  const { view, categories, onClose } = dialog;
  const { push } = useToast();

  const editor = (
    template: TemplateDefinition<TPayload> | undefined,
    initial: TemplateRowsDraft | undefined,
    close: () => void,
  ) => (
    <RowsTemplateDialog
      heading={template ? `Edit ${noun}` : mode === 'save' ? 'Save as template' : `New ${noun}`}
      shape={shape}
      categories={categories}
      namePlaceholder={namePlaceholder}
      initial={{
        ...initial,
        title: template?.title,
        description: template?.when ?? template?.description,
        category: template?.category,
      }}
      onClose={close}
      onSave={(result) => {
        const saved = saveRows(view, template, result, fromRows(result));
        push(`Saved “${saved.title}” to your templates`, 'good');
      }}
    />
  );

  return (
    <OwnEvents>
      {mode === 'save' ? (
        editor(undefined, current && toRows(current), onClose)
      ) : (
        <TemplatesDialog
          {...dialog}
          renderEditor={({ template }: TemplateEditing<TPayload>, close) =>
            editor(template, template && toRows(template.payload), close)
          }
        />
      )}
    </OwnEvents>
  );
}

function saveRows<TPayload>(
  view: TemplateLibraryView<TPayload>,
  template: TemplateDefinition<TPayload> | undefined,
  { title, description, category }: RowsTemplateResult,
  payload: TPayload,
) {
  const known = template && view.saved.find((item) => item.id === template.id);
  return view.library.save<TPayload>({
    ...(known ? { id: known.id, basedOn: known.basedOn, tags: known.tags } : {}),
    variables: template?.variables,
    title,
    category,
    when: description || undefined,
    payload,
  });
}
