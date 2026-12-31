import { useId, useMemo } from 'react';
import { DialogShortcutHint, FormProgressPill } from '@linearbits/design/ui/DialogStudio';
import { renderTemplate } from '@linearbits/shared/templates';
import {
  TemplateFields,
  templateFieldId,
  TemplateText,
  useLeaveTemplate,
  useTemplateAnswers,
  useTemplateDraft,
} from '@linearbits/shared/templates/ui';
import type { AdminFeedbackRecord } from '@linearbits/shared/feedback/types';
import { btnCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { Dialog } from '@admin/shell/overlays';
import { savedReplyContext, type SavedReplyTemplate } from './savedReplyTemplates';

/** Asks for what the report cannot say, and shows the reply as it will read. */
export function SavedReplyFillDialog({
  template,
  record,
  onClose,
  onInsert,
}: {
  template: SavedReplyTemplate;
  record: AdminFeedbackRecord;
  onClose: () => void;
  onInsert: (text: string) => void;
}) {
  const formId = useId();
  const context = useMemo(() => savedReplyContext(record), [record]);
  const answers = useTemplateAnswers();
  const draft = useTemplateDraft(template, { context, answers });
  const { leave, question } = useLeaveTemplate(answers.answered, onClose);
  const { body } = template.payload;
  const blanks = draft.unfinished.length;

  return (
    <Dialog
      open
      onClose={leave}
      title={template.title}
      description={`Fill in the details for ${record.reference}. You can still change the text before you send it.`}
      width="max-w-3xl"
      onSubmitShortcut={() => {
        (document.getElementById(formId) as HTMLFormElement | null)?.requestSubmit();
      }}
      shortcutHint={
        <div className="flex items-center gap-2">
          <FormProgressPill
            completed={Math.max(0, draft.variables.length - blanks)}
            total={draft.variables.length}
            nextLabel={draft.unfinished[0]?.label}
            onJumpNext={() => {
              const first = draft.unfinished[0];
              if (first) document.getElementById(templateFieldId(formId, first.key))?.focus();
            }}
          />
          <DialogShortcutHint label="to insert" />
        </div>
      }
      footer={
        question ?? (
          <>
            <button tabIndex={0} type="button" className={btnCls} onClick={leave}>
              Cancel
            </button>
            <button tabIndex={0} type="submit" form={formId} className={primaryBtnCls}>
              Insert reply
            </button>
          </>
        )
      }
    >
      <form
        id={formId}
        className="grid gap-4 md:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          onInsert(
            renderTemplate(body, draft.values, { variables: draft.variables, missing: 'keep' }),
          );
        }}
      >
        <TemplateFields
          variables={draft.variables}
          resolved={draft.resolved}
          onChange={draft.setValue}
          onReset={draft.resetValue}
          idPrefix={formId}
          contextLabel="From the report"
        />
        <section aria-label="Preview" className="min-w-0 space-y-2">
          <div className="rounded-lg border border-edge bg-panel2 p-3">
            <TemplateText
              segments={draft.segments(body)}
              onPickGap={(key) => document.getElementById(templateFieldId(formId, key))?.focus()}
            />
          </div>
          <p role="status" className="m-0 text-xs text-ink3">
            {blanks === 0
              ? 'Everything is filled in.'
              : `${blanks === 1 ? '1 blank' : `${blanks} blanks`} left. A blank stays in the text as it was written.`}
          </p>
        </section>
      </form>
    </Dialog>
  );
}
