/** One dialog for every template list in an interview: browse, fill in the blanks, use. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { cn } from '@linearbits/design/ui/cn';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import {
  templateVariables,
  type TemplateDefinition,
  type TemplateValues,
} from '@linearbits/shared/templates';
import {
  TemplateFields,
  TemplateGallery,
  TemplateText,
  templateFieldId,
  useLeaveTemplate,
  useTemplateAnswers,
  useTemplateDraft,
  type TemplateAnswers,
  type TemplateGalleryCategory,
} from '@linearbits/shared/templates/ui';
import { useTemplateGalleryActions, type TemplateLibraryView } from '@/lib/templates';
import { useLayeredEscape } from '../console/overlays';

export type TemplateEditing<TPayload> = {
  /** Missing when a new template is being written. */
  readonly template?: TemplateDefinition<TPayload> | undefined;
};

export interface TemplatesDialogProps<TPayload> {
  readonly onClose: () => void;
  readonly title: string;
  readonly description?: string | undefined;
  readonly view: TemplateLibraryView<TPayload>;
  readonly categories?: readonly TemplateGalleryCategory[] | undefined;
  readonly activeId?: string | null | undefined;
  readonly renderPreview?: ((template: TemplateDefinition<TPayload>) => ReactNode) | undefined;
  readonly renderMeta?: ((template: TemplateDefinition<TPayload>) => ReactNode) | undefined;
  /** The template as text, tags included, for the preview beside its fields. */
  readonly previewText: (payload: TPayload) => string;
  readonly context?: TemplateValues | undefined;
  readonly contextLabel?: string | undefined;
  readonly useLabel?: string | undefined;
  readonly onUse: (payload: TPayload, template: TemplateDefinition<TPayload>) => void;
  readonly createLabel?: string | undefined;
  readonly renderEditor: (editing: TemplateEditing<TPayload>, close: () => void) => ReactNode;
}

export function TemplatesDialog<TPayload>({
  onClose,
  title,
  description,
  view,
  categories,
  activeId,
  renderPreview,
  renderMeta,
  previewText,
  context,
  contextLabel,
  useLabel = 'Use template',
  onUse,
  createLabel,
  renderEditor,
}: TemplatesDialogProps<TPayload>) {
  const titleId = useId();
  const gallery = useTemplateGalleryActions(view);
  const [filling, setFilling] = useState<TemplateDefinition<TPayload> | null>(null);
  const [editing, setEditing] = useState<TemplateEditing<TPayload> | null>(null);
  const answers = useTemplateAnswers();
  const { leave, question } = useLeaveTemplate(answers.answered, onClose);
  useLayeredEscape(editing === null, filling && !question ? () => setFilling(null) : leave);

  const finish = (
    payload: TPayload,
    template: TemplateDefinition<TPayload>,
    answers?: Readonly<Record<string, string>>,
  ) => {
    view.library.markUsed(template.id, answers);
    onUse(payload, template);
    onClose();
  };
  const pick = (template: TemplateDefinition<TPayload>) => {
    if (templateVariables(template).length > 0) setFilling(template);
    else finish(template.payload, template);
  };

  return (
    <>
      <SectionedDialog open onClose={leave} size="xlarge" labelledBy={titleId}>
        <DialogHeader
          id={titleId}
          title={filling ? filling.title : title}
          description={filling ? (filling.description ?? filling.when) : description}
          onClose={leave}
        />
        {filling ? (
          <FillStep
            key={filling.id}
            template={filling}
            answers={answers}
            question={question}
            context={context}
            contextLabel={contextLabel}
            remembered={view.answers}
            previewText={previewText}
            useLabel={useLabel}
            onBack={() => setFilling(null)}
            onUse={(payload, answers) => finish(payload, filling, answers)}
          />
        ) : (
          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            <TemplateGallery
              {...gallery}
              categories={categories}
              activeId={activeId}
              onPick={pick}
              onCreate={() => setEditing({})}
              createLabel={createLabel}
              onEdit={(template) => setEditing({ template })}
              renderPreview={renderPreview}
              renderMeta={renderMeta}
            />
          </div>
        )}
        {question && !filling ? <DialogFooter>{question}</DialogFooter> : null}
      </SectionedDialog>
      {editing ? renderEditor(editing, () => setEditing(null)) : null}
    </>
  );
}

function FillStep<TPayload>({
  template,
  answers,
  question,
  context,
  contextLabel,
  remembered,
  previewText,
  useLabel,
  onBack,
  onUse,
}: {
  readonly template: TemplateDefinition<TPayload>;
  readonly answers: TemplateAnswers;
  /** Takes the place of the buttons while closing asks. */
  readonly question: ReactNode;
  readonly context?: TemplateValues | undefined;
  readonly contextLabel?: string | undefined;
  readonly remembered: TemplateValues;
  readonly previewText: (payload: TPayload) => string;
  readonly useLabel: string;
  readonly onBack: () => void;
  readonly onUse: (payload: TPayload, answers: Readonly<Record<string, string>>) => void;
}) {
  const prefix = useId();
  const draft = useTemplateDraft(template, { context, remembered, answers });
  const [tried, setTried] = useState(false);
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(prefix, key))?.focus();
  const firstField = useRef(draft.unfinished[0]?.key ?? draft.variables[0]?.key);

  // The card that was clicked is gone; without this, focus falls back to the page.
  useEffect(() => {
    if (firstField.current)
      document.getElementById(templateFieldId(prefix, firstField.current))?.focus();
  }, [prefix]);

  const use = () => {
    const gap = draft.unfinished[0];
    if (gap) {
      setTried(true);
      focusField(gap.key);
      return;
    }
    // Only facts about the writer carry over; a candidate's name must not.
    const lasting = Object.fromEntries(
      draft.variables.flatMap(({ key, remember }) =>
        remember ? [[key, draft.values[key] ?? '']] : [],
      ),
    );
    onUse(draft.render(), lasting);
  };

  return (
    <>
      <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-2">
        <TemplateFields
          variables={draft.variables}
          resolved={draft.resolved}
          onChange={draft.setValue}
          onReset={draft.resetValue}
          idPrefix={prefix}
          contextLabel={contextLabel}
          problems={tried ? draft.problems : undefined}
        />
        <section
          aria-label="Preview"
          className={cn(RADIUS_SHELL, 'min-w-0 border border-edge bg-panel2 p-3')}
        >
          <TemplateText
            segments={draft.segments(previewText(template.payload))}
            onPickGap={focusField}
          />
        </section>
      </div>
      <DialogFooter>
        {question ?? (
          <>
            <Btn
              onClick={onBack}
              icon={<ArrowLeftIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />}
            >
              All templates
            </Btn>
            <Btn variant="primary" onClick={use}>
              {useLabel}
            </Btn>
          </>
        )}
      </DialogFooter>
    </>
  );
}
