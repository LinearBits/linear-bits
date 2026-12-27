import { useMemo, useState } from 'react';
import { TemplateGallery, TemplateText } from '@linearbits/shared/templates/ui';
import { useToast } from '@linearbits/shared/ui/toast';
import {
  PRO_LOCK_HOST,
  PRO_LOCK_SR_SUFFIX,
  ProLockBadge,
} from '@linearbits/design/components/ProLockBadge';
import { templateVariables, type SavedTemplate } from '@linearbits/shared/templates';
import { TemplateSteps } from '@/components/shared/TemplateSteps';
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
  type ScratchTemplatePayload,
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

interface ScratchTemplateGalleryProps {
  /** The pane a new pad opens in. */
  readonly pane: number;
  readonly onCreated: (id: string) => void;
  readonly onClose: () => void;
}

/** Every ready pad and the learner's own. Picking one always opens a new pad. */
export function ScratchTemplateGallery({ pane, onCreated, onClose }: ScratchTemplateGalleryProps) {
  const { push } = useToast();
  const view = useTemplateLibrary('learn', SCRATCH_TEMPLATE_SURFACE, SCRATCH_LIBRARY);
  const actions = useTemplateGalleryActions(view);
  const { noteLocked, createPad } = useCreateScratchPad(pane);
  const [picked, setPicked] = useState<ScratchPadTemplate | null>(null);
  const [editing, setEditing] = useState<SavedTemplate<ScratchTemplatePayload> | null>(null);
  const fillable = useMemo(() => picked && fillableScratchTemplate(picked), [picked]);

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
      <TemplateSteps
        title="Pad templates"
        description="Notes to fill in, boards already drawn, and code that runs. Each opens as a new pad."
        gallery={
          <TemplateGallery<ScratchPadTemplate>
            {...actions}
            categories={SCRATCH_TEMPLATE_CATEGORIES}
            onPick={pick}
            onEdit={({ id }) => setEditing(view.saved.find((item) => item.id === id) ?? null)}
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
        }
        picked={picked}
        fillable={fillable}
        remembered={view.answers}
        renderPreview={(draft, focusField) => (
          <section
            aria-label="Your note"
            className="min-w-0 rounded-[var(--radius)] border border-edge bg-panel2/50 p-3"
          >
            <TemplateText
              segments={picked ? draft.segments(scratchNoteText(picked.payload)) : []}
              onPickGap={focusField}
            />
          </section>
        )}
        note="Opens as a new note. Your other pads stay."
        useLabel="Create note"
        onUse={(draft) => {
          if (picked) create(picked, draft.values);
          return undefined;
        }}
        onBack={() => setPicked(null)}
        onClose={onClose}
      />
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
