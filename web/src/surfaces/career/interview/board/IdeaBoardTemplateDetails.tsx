import { useId, useState, type FormEvent } from 'react';
import type { TemplateDefinition } from '@linearbits/shared/templates';
import { Btn, Field, TextInput } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';

/** Rename one of your own board templates; its cards change by saving the board again. */
export function IdeaBoardTemplateDetails({
  template,
  onClose,
  onSave,
}: {
  template: TemplateDefinition;
  onClose: () => void;
  /** Throw an `Error` to keep the dialog open and show why. */
  onSave: (details: { title: string; description?: string | undefined }) => void;
}) {
  const titleId = useId();
  const [title, setTitle] = useState(template.title);
  const [description, setDescription] = useState(template.description ?? '');
  const [error, setError] = useState<{ on: 'name' | 'form'; text: string } | null>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim()) {
      setError({ on: 'name', text: 'Name the template' });
      return;
    }
    try {
      onSave({ title: title.trim(), description: description.trim() || undefined });
      onClose();
    } catch (reason) {
      setError({
        on: 'form',
        text: reason instanceof Error ? reason.message : 'Could not save the template. Try again.',
      });
    }
  };

  return (
    <SectionedDialog open onClose={onClose} size="medium" labelledBy={titleId}>
      <DialogHeader
        id={titleId}
        title="Edit template"
        description="To change the cards, add it to a board, edit it there and save that board."
        onClose={onClose}
      />
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <Field label="Name" required {...(error?.on === 'name' ? { error: error.text } : {})}>
            <TextInput
              value={title}
              maxLength={120}
              autoFocus
              placeholder="Friday retro"
              onChange={(event) => {
                setTitle(event.target.value);
                setError(null);
              }}
            />
          </Field>
          <Field label="When to use it">
            <TextInput
              value={description}
              maxLength={200}
              placeholder="End of every sprint, 45 minutes"
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          {error?.on === 'form' ? (
            <p role="alert" className="m-0 me-auto text-[12px] text-bad">
              {error.text}
            </p>
          ) : null}
          <Btn variant="quiet" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" variant="primary">
            Save changes
          </Btn>
        </DialogFooter>
      </form>
    </SectionedDialog>
  );
}
