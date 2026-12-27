/** A list of templates made of plain text parts, with the person's own beside the built-in ones. */
import { useToast } from '@linearbits/shared/ui/toast';
import type { TemplateVariable } from '@linearbits/shared/templates';
import {
  TemplateEditorDialog,
  type TemplateTextPart,
  type TextTemplatePayload,
} from '@linearbits/shared/templates/ui';
import { useLayeredEscape } from '../console/overlays';
import type { TemplatesMode } from './RowTemplates';
import {
  TemplatesDialog,
  type TemplateEditing,
  type TemplatesDialogProps,
} from './TemplatesDialog';

export interface TextTemplatesProps extends Omit<
  TemplatesDialogProps<TextTemplatePayload>,
  'renderEditor'
> {
  readonly mode: TemplatesMode;
  readonly noun: string;
  readonly parts: readonly TemplateTextPart[];
  readonly suggestedVariables: readonly TemplateVariable[];
  readonly current?: TextTemplatePayload | undefined;
}

export function TextTemplates({
  mode,
  noun,
  parts,
  suggestedVariables,
  current,
  ...dialog
}: TextTemplatesProps) {
  const { view, categories, context, onClose } = dialog;
  if (mode === 'save') {
    return (
      <TextEditor
        view={view}
        categories={categories}
        known={context}
        parts={parts}
        suggestedVariables={suggestedVariables}
        initial={current ? { payload: current } : undefined}
        heading="Save as template"
        onClose={onClose}
      />
    );
  }
  return (
    <TemplatesDialog
      {...dialog}
      renderEditor={({ template }: TemplateEditing<TextTemplatePayload>, close) => (
        <TextEditor
          view={view}
          categories={categories}
          known={template ? undefined : context}
          parts={parts}
          suggestedVariables={suggestedVariables}
          initial={template}
          heading={template ? `Edit ${noun}` : `New ${noun}`}
          onClose={close}
        />
      )}
    />
  );
}

function TextEditor({
  view,
  onClose,
  initial,
  ...editor
}: Pick<TextTemplatesProps, 'view' | 'categories' | 'parts' | 'suggestedVariables'> & {
  readonly onClose: () => void;
  readonly heading: string;
  readonly known?: TextTemplatesProps['context'];
  readonly initial?: Parameters<typeof TemplateEditorDialog>[0]['initial'];
}) {
  const { push } = useToast();
  useLayeredEscape(true, onClose);
  return (
    <TemplateEditorDialog
      open
      {...editor}
      initial={initial}
      onClose={onClose}
      onSave={(result) => {
        const own = view.saved.find((item) => item.id === initial?.id);
        const saved = view.library.save<TextTemplatePayload>({
          ...(own ? { id: own.id, basedOn: own.basedOn, tags: own.tags, when: own.when } : {}),
          ...result,
        });
        push(`Saved “${saved.title}” to your templates`, 'good');
      }}
    />
  );
}
