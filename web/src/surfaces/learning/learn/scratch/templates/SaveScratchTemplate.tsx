import { useMemo } from 'react';
import type { SavedTemplate } from '@linearbits/shared/templates';
import { RecordTemplateDialog } from '@linearbits/shared/templates/ui';
import { templateLibrary } from '@/lib/templates';
import {
  keepScratchParts,
  SCRATCH_TEMPLATE_SURFACE,
  scratchTemplateFields,
  scratchTemplatePayload,
  scratchTemplateVariables,
  type ScratchPadSource,
  type ScratchTemplatePayload,
} from './scratchTemplateModel';

interface SaveScratchTemplateProps {
  readonly payload: ScratchTemplatePayload;
  readonly suggestedTitle: string;
  /** Changes this saved template instead of adding one. */
  readonly template?: SavedTemplate<ScratchTemplatePayload> | undefined;
  readonly onSaved: (title: string) => void;
  readonly onClose: () => void;
}

export function SaveScratchTemplate({
  payload,
  suggestedTitle,
  template,
  onSaved,
  onClose,
}: SaveScratchTemplateProps) {
  const fields = useMemo(() => scratchTemplateFields(payload), [payload]);
  return (
    <RecordTemplateDialog
      open
      noun="pad"
      fields={fields}
      suggestedTitle={suggestedTitle}
      onClose={onClose}
      onSave={({ title, keys }) => {
        if (!keys.includes('content')) {
          throw new Error('Without its content this is an empty pad. Keep the content to save it.');
        }
        const kept = keepScratchParts(payload, new Set(keys), title);
        const saved = templateLibrary('learn', SCRATCH_TEMPLATE_SURFACE).save({
          ...(template ?? {}),
          title,
          category: payload.type === 'markdown' ? 'note' : payload.type,
          payload: kept,
          variables: scratchTemplateVariables(kept, template?.variables),
        });
        onSaved(saved.title);
      }}
    />
  );
}

/** An open pad as a template. The pad itself is not changed. */
export function SaveScratchPad({
  pad,
  onSaved,
  onClose,
}: {
  readonly pad: ScratchPadSource;
  readonly onSaved: (title: string) => void;
  readonly onClose: () => void;
}) {
  const payload = useMemo(() => scratchTemplatePayload(pad), [pad]);
  return (
    <SaveScratchTemplate
      payload={payload}
      suggestedTitle={pad.title}
      onSaved={onSaved}
      onClose={onClose}
    />
  );
}
