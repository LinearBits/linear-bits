import { useId, useMemo, useState, type ReactNode } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { DialogShortcutHint, FormProgressPill } from '@linearbits/design/ui/DialogStudio';
import type { TemplateDefinition, TemplateValues } from '@linearbits/shared/templates';
import {
  TemplateEditorDialog,
  TemplateFields,
  templateFieldId,
  TemplateGallery,
  TemplateText,
  useLeaveTemplate,
  useTemplateAnswers,
  useTemplateDraft,
  type TemplateAnswers,
  type TemplateTextPart,
  type TextTemplatePayload,
} from '@linearbits/shared/templates/ui';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import { btnCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Dialog } from '@admin/shell/overlays';
import {
  fillProductUpdate,
  PRODUCT_UPDATE_VARIABLES,
  productUpdateAsks,
  productUpdateContext,
  productUpdateTemplate,
  type ProductUpdateTemplate,
  type ProductUpdateText,
} from './productUpdateFill';
import type { ProductUpdateStarter } from './productUpdateTemplates';

const PARTS: readonly TemplateTextPart[] = [
  { key: 'subject', label: 'Subject', placeholder: 'New in LinearBits: {{feature}}' },
  {
    key: 'body',
    label: 'Message',
    multiline: true,
    formatted: 'bold',
    placeholder: 'Hi there,\n\n{{feature}} is now part of LinearBits.',
  },
];

export type ProductUpdateDialogStart =
  | { readonly kind: 'browse' }
  | { readonly kind: 'fill'; readonly starter: ProductUpdateStarter }
  | { readonly kind: 'save'; readonly text: ProductUpdateText };

type Step =
  | { readonly kind: 'browse' }
  | { readonly kind: 'fill'; readonly template: ProductUpdateTemplate }
  | {
      readonly kind: 'edit';
      readonly initial: Partial<TemplateDefinition<TextTemplatePayload>>;
      readonly from: 'browse' | 'composer';
    };

function firstStep(start: ProductUpdateDialogStart): Step {
  if (start.kind === 'fill')
    return { kind: 'fill', template: productUpdateTemplate(start.starter) };
  if (start.kind === 'save') {
    return { kind: 'edit', initial: { payload: { ...start.text } }, from: 'composer' };
  }
  return { kind: 'browse' };
}

/** Find an announcement, fill in its blanks, and hand the finished text to the composer. */
export function ProductUpdateTemplateDialog({
  start,
  starters,
  appUrl,
  onUse,
  onClose,
}: {
  start: ProductUpdateDialogStart;
  starters: readonly ProductUpdateStarter[];
  appUrl: string;
  onUse: (text: ProductUpdateText) => void;
  onClose: () => void;
}) {
  const [step, setStep] = useState<Step>(() => firstStep(start));
  const builtIn = useMemo(() => starters.map(productUpdateTemplate), [starters]);
  const view = useTemplateLibrary<ProductUpdateText>('admin', 'product-updates', builtIn);
  const gallery = useTemplateGalleryActions(view);
  const categories = useMemo(
    () =>
      [...new Set(builtIn.flatMap((item) => item.category ?? []))].map((id) => ({ id, label: id })),
    [builtIn],
  );
  const context = useMemo(() => productUpdateContext(appUrl), [appUrl]);
  const answers = useTemplateAnswers();
  const { leave, question } = useLeaveTemplate(answers.answered, onClose);

  const use = (template: ProductUpdateTemplate, values: TemplateValues) => {
    const kept = (template.variables ?? []).filter((variable) => variable.remember);
    view.library.markUsed(
      template.id,
      Object.fromEntries(kept.map((variable) => [variable.key, values[variable.key]])),
    );
    onUse(fillProductUpdate(template, values));
  };

  if (step.kind === 'edit') {
    const back = () => (step.from === 'browse' ? setStep({ kind: 'browse' }) : onClose());
    return (
      <TemplateEditorDialog
        open
        onClose={back}
        parts={PARTS}
        initial={step.initial}
        known={{ APP_URL: context.APP_URL }}
        suggestedVariables={PRODUCT_UPDATE_VARIABLES}
        categories={categories}
        onSave={(result) => {
          const { subject = '', body = '' } = result.payload;
          view.library.save<ProductUpdateText>({
            ...result,
            ...(step.initial.id ? { id: step.initial.id } : {}),
            payload: { subject, body },
          });
        }}
      />
    );
  }

  if (step.kind === 'fill') {
    return (
      <FillStep
        template={step.template}
        context={context}
        remembered={view.answers}
        answers={answers}
        question={question}
        onBack={() => setStep({ kind: 'browse' })}
        onClose={leave}
        onUse={(values) => use(step.template, values)}
      />
    );
  }

  return (
    <Dialog
      open
      onClose={leave}
      footer={question}
      title="Announcement templates"
      description="Pick one, fill in the blanks, and read the result before it goes into the message."
      width="max-w-5xl"
    >
      <TemplateGallery
        {...gallery}
        categories={categories}
        renderMeta={(template) => template.category ?? null}
        onPick={(template) => {
          if (productUpdateAsks(template)) setStep({ kind: 'fill', template });
          else use(template, context);
        }}
        onCreate={() => setStep({ kind: 'edit', initial: {}, from: 'browse' })}
        onEdit={(template) =>
          setStep({
            kind: 'edit',
            initial: { ...template, payload: { ...template.payload } },
            from: 'browse',
          })
        }
      />
    </Dialog>
  );
}

function FillStep({
  template,
  context,
  remembered,
  answers,
  question,
  onBack,
  onClose,
  onUse,
}: {
  template: ProductUpdateTemplate;
  context: TemplateValues;
  remembered: Readonly<Record<string, string>>;
  answers: TemplateAnswers;
  /** Takes the place of the buttons while closing asks. */
  question: ReactNode;
  onBack: () => void;
  onClose: () => void;
  onUse: (values: TemplateValues) => void;
}) {
  const formId = useId();
  const draft = useTemplateDraft(template, { context, remembered, answers });
  const [tried, setTried] = useState(false);
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(formId, key))?.focus();
  const first = draft.unfinished[0];

  return (
    <Dialog
      open
      onClose={onClose}
      title={template.title}
      description="Fill in the blanks. The preview is the text people receive."
      width="max-w-4xl"
      onSubmitShortcut={() => {
        (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
      }}
      shortcutHint={
        <div className="flex items-center gap-2">
          <FormProgressPill
            completed={Math.max(0, draft.variables.length - draft.unfinished.length)}
            total={draft.variables.length}
            nextLabel={first?.label}
            onJumpNext={first ? () => focusField(first.key) : undefined}
          />
          <DialogShortcutHint label="to use" />
        </div>
      }
      footer={
        question ?? (
          <>
            <button tabIndex={0} type="button" className={btnCls} onClick={onBack}>
              <ArrowLeftIcon className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
              All templates
            </button>
            <button tabIndex={0} type="submit" form={formId} className={primaryBtnCls}>
              Use this text
            </button>
          </>
        )
      }
    >
      <form
        id={formId}
        noValidate
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setTried(true);
          if (first) focusField(first.key);
          else onUse(draft.values);
        }}
      >
        <TemplateFields
          variables={draft.variables}
          resolved={draft.resolved}
          onChange={draft.setValue}
          onReset={draft.resetValue}
          idPrefix={formId}
          contextLabel="From this site"
          {...(tried ? { problems: draft.problems } : {})}
        />
        <section
          aria-label="Preview"
          className="min-w-0 space-y-2 rounded-lg border border-edge p-3"
        >
          <h3 className="m-0 text-sm font-semibold text-ink">
            <TemplateText
              segments={draft.segments(template.payload.subject)}
              onPickGap={focusField}
            />
          </h3>
          <TemplateText
            formatted="bold"
            segments={draft.segments(template.payload.body)}
            onPickGap={focusField}
          />
        </section>
      </form>
    </Dialog>
  );
}
