import { useId, useMemo, useState } from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import {
  TemplateFields,
  TemplateGallery,
  TemplateText,
  templateFieldId,
  useTemplateDraft,
} from '@linearbits/shared/templates/ui';
import { useToast } from '@linearbits/shared/ui/toast';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
} from '@linearbits/design/components/ProLockBadge';
import { Btn } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { templateVariables } from '@linearbits/shared/templates';
import { useTemplateGalleryActions, useTemplateLibrary } from '@/lib/templates';
import type { ScratchLang } from '@/store/persistence/scratchTemplates';
import { SaveScratchTemplate } from './SaveScratchTemplate';
import { SCRATCH_LIBRARY, SCRATCH_TEMPLATE_CATEGORIES } from './scratchLibrary';
import {
  fillableScratchTemplate,
  SCRATCH_TEMPLATE_SURFACE,
  scratchNoteText,
  scratchPadFromTemplate,
  type ScratchPadTemplate,
} from './scratchTemplateModel';
import { ScratchTemplatePreview } from './ScratchTemplatePreview';
import { useCreateScratchPad } from './useCreateScratchPad';

type Values = Readonly<Record<string, string>>;

const LANGUAGE_NAMES: Record<ScratchLang, string> = {
  java: 'Java',
  python: 'Python',
  go: 'Go',
  typescript: 'TypeScript',
  javascript: 'JavaScript',
};

function FillNote({
  template,
  answers,
  titleId,
  onBack,
  onClose,
  onCreate,
}: {
  readonly template: ScratchPadTemplate;
  readonly answers: Values;
  readonly titleId: string;
  readonly onBack: () => void;
  readonly onClose: () => void;
  readonly onCreate: (values: Values) => void;
}) {
  const fieldPrefix = useId();
  const fillable = useMemo(() => fillableScratchTemplate(template), [template]);
  const draft = useTemplateDraft(fillable, { remembered: answers });
  const [checked, setChecked] = useState(false);
  const focusField = (key: string) =>
    document.getElementById(templateFieldId(fieldPrefix, key))?.focus();
  const create = () => {
    const first = draft.unfinished[0];
    if (first) {
      setChecked(true);
      focusField(first.key);
      return;
    }
    onCreate(draft.values);
  };
  return (
    <>
      <DialogHeader
        id={titleId}
        title={template.title}
        description={template.when ?? template.description}
        onClose={onClose}
      />
      <div className="grid min-h-0 flex-1 content-start gap-4 overflow-y-auto p-4 md:grid-cols-2">
        <TemplateFields
          idPrefix={fieldPrefix}
          variables={draft.variables}
          resolved={draft.resolved}
          onChange={draft.setValue}
          onReset={draft.resetValue}
          {...(checked ? { problems: draft.problems } : {})}
        />
        <section
          aria-label="Your note"
          className="min-w-0 rounded-[var(--radius)] border border-edge bg-panel2/50 p-3"
        >
          <TemplateText
            segments={draft.segments(scratchNoteText(template.payload))}
            onPickGap={focusField}
          />
        </section>
      </div>
      <DialogFooter>
        <p className="m-0 me-auto text-[12px] text-ink2">
          Opens as a new note. Your other pads stay.
        </p>
        <Btn variant="quiet" onClick={onBack}>
          <ArrowLeftIcon aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
          Back
        </Btn>
        <Btn variant="primary" onClick={create}>
          Create note
        </Btn>
      </DialogFooter>
    </>
  );
}

interface ScratchTemplateGalleryProps {
  /** The pane a new pad opens in. */
  readonly pane: number;
  readonly onCreated: (id: string) => void;
  readonly onClose: () => void;
}

/** Every ready pad and the learner's own. Picking one always opens a new pad. */
export function ScratchTemplateGallery({ pane, onCreated, onClose }: ScratchTemplateGalleryProps) {
  const titleId = useId();
  const { push } = useToast();
  const view = useTemplateLibrary('learn', SCRATCH_TEMPLATE_SURFACE, SCRATCH_LIBRARY);
  const actions = useTemplateGalleryActions(view);
  const { noteLocked, createPad } = useCreateScratchPad(pane);
  const [picked, setPicked] = useState<ScratchPadTemplate | null>(null);
  const [editing, setEditing] = useState<ScratchPadTemplate | null>(null);

  const create = (template: ScratchPadTemplate, values: Values) => {
    const id = createPad(scratchPadFromTemplate(template, values));
    if (id === null) {
      // The sign-in it asked for opens in this dialog's place.
      if (noteLocked) onClose();
      return;
    }
    const stable = (template.variables ?? []).filter((variable) => variable.remember);
    view.library.markUsed(
      template.id,
      Object.fromEntries(stable.map((variable) => [variable.key, values[variable.key]])),
    );
    onClose();
    onCreated(id);
  };

  const pick = (template: ScratchPadTemplate) => {
    const locked = template.payload.type === 'markdown' && noteLocked;
    if (!locked && templateVariables(fillableScratchTemplate(template)).length > 0) {
      setPicked(template);
    } else {
      create(template, {});
    }
  };

  return (
    <>
      <SectionedDialog open onClose={onClose} size="xlarge" labelledBy={titleId}>
        {picked ? (
          <FillNote
            key={picked.id}
            template={picked}
            answers={view.answers}
            titleId={titleId}
            onBack={() => setPicked(null)}
            onClose={onClose}
            onCreate={(values) => create(picked, values)}
          />
        ) : (
          <>
            <DialogHeader
              id={titleId}
              title="Pad templates"
              description="Notes to fill in, boards already drawn, and code that runs. Each opens as a new pad."
              onClose={onClose}
            />
            <div className="min-h-0 flex-1 overflow-y-auto p-4">
              <TemplateGallery<ScratchPadTemplate>
                {...actions}
                categories={SCRATCH_TEMPLATE_CATEGORIES}
                onPick={pick}
                onEdit={setEditing}
                searchLabel="Search pad templates"
                searchPlaceholder="Search by purpose, such as review or tree"
                renderPreview={(template) => <ScratchTemplatePreview template={template} />}
                renderMeta={(template) => {
                  const { type, codeLang } = template.payload;
                  if (type === 'code') return LANGUAGE_NAMES[codeLang];
                  if (type === 'whiteboard') return 'Whiteboard';
                  return noteLocked ? (
                    <span className={`${PRO_LOCK_HOST} pe-3`}>
                      Note
                      <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span>
                      <ProLockBadge />
                    </span>
                  ) : (
                    'Note'
                  );
                }}
              />
            </div>
          </>
        )}
      </SectionedDialog>
      {editing ? (
        <SaveScratchTemplate
          payload={editing.payload}
          suggestedTitle={editing.title}
          template={editing}
          onSaved={(title) => push(`Saved “${title}”`, 'good')}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}
