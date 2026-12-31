import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { DialogShortcutHint } from '@linearbits/design/ui/DialogStudio';
import { Btn, Field, TextInput } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';

export interface RecordTemplateField {
  readonly key: string;
  readonly label: string;
  /** How the value reads in the list. */
  readonly display: string;
  /** Off to start with, for what is different every time: a number, a date, a person. */
  readonly keep: boolean;
}

export interface RecordTemplateDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly fields: readonly RecordTemplateField[];
  /** Throw an `Error` to keep the dialog open and show why. */
  readonly onSave: (result: { readonly title: string; readonly keys: readonly string[] }) => void;
  readonly suggestedTitle?: string | undefined;
  /** "product", "customer": the thing the form makes. */
  readonly noun: string;
}

/** Keep a filled-in form as a template: name it and pick which values stay. */
export function RecordTemplateDialog(props: RecordTemplateDialogProps) {
  return props.open ? <RecordTemplateBody {...props} /> : null;
}

function RecordTemplateBody({
  onClose,
  fields,
  onSave,
  suggestedTitle = '',
  noun,
}: RecordTemplateDialogProps) {
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [title, setTitle] = useState(suggestedTitle);
  const [kept, setKept] = useState<ReadonlySet<string>>(
    () => new Set(fields.filter((field) => field.keep).map((field) => field.key)),
  );
  const [error, setError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState(false);
  const allKept = useMemo(() => fields.every((field) => kept.has(field.key)), [fields, kept]);

  const toggle = (key: string) =>
    setKept((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    // The dialog is portaled, but React still bubbles this to the form behind it.
    event.stopPropagation();
    if (!title.trim()) {
      setTitleError(true);
      document.getElementById(`${titleId}-name`)?.focus();
      return;
    }
    if (kept.size === 0) {
      setError('Pick at least one thing to keep.');
      return;
    }
    try {
      onSave({
        title: title.trim(),
        keys: fields.map((field) => field.key).filter((key) => kept.has(key)),
      });
      onClose();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Could not save the template. Try again.',
      );
    }
  };

  return (
    <SectionedDialog
      open
      onClose={onClose}
      size="medium"
      labelledBy={titleId}
      onSubmitShortcut={() => formRef.current?.requestSubmit()}
    >
      <DialogHeader
        id={titleId}
        title="Save as template"
        description={`Start the next ${noun} from this one.`}
        onClose={onClose}
      />
      <form ref={formRef} onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <Field label="Name" required {...(titleError ? { error: 'Name the template' } : {})}>
            <TextInput
              id={`${titleId}-name`}
              value={title}
              maxLength={120}
              autoFocus
              placeholder={`Usual ${noun}`}
              onChange={(event) => {
                setTitle(event.target.value);
                setTitleError(false);
              }}
            />
          </Field>
          <fieldset className="m-0 min-w-0 border-0 p-0">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <legend className="float-start p-0 text-[13px] font-medium text-ink">
                What to keep
              </legend>
              <Btn
                size="xs"
                onClick={() =>
                  setKept(allKept ? new Set() : new Set(fields.map((field) => field.key)))
                }
              >
                {allKept ? 'Keep none' : 'Keep all'}
              </Btn>
            </div>
            <ul className="m-0 flex list-none flex-col divide-y divide-edge rounded-[var(--radius)] border border-edge p-0">
              {fields.map((field) => (
                <li key={field.key}>
                  <label className="flex cursor-pointer items-center gap-2.5 px-3 py-2 text-[13px] hover:bg-panel2/60 pointer-coarse:min-h-11">
                    <input
                      type="checkbox"
                      checked={kept.has(field.key)}
                      onChange={() => toggle(field.key)}
                      className="size-4 shrink-0 accent-[var(--accent)]"
                    />
                    <span className="shrink-0 text-ink2">{field.label}</span>
                    <span className="ms-auto min-w-0 truncate text-end text-ink">
                      {field.display}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        </div>
        <DialogFooter>
          {error ? (
            <p role="alert" className="m-0 me-auto text-[12px] text-bad">
              {error}
            </p>
          ) : null}
          <DialogShortcutHint className="me-auto" />
          <Btn variant="quiet" onClick={onClose}>
            Cancel
          </Btn>
          <Btn type="submit" variant="primary">
            Save template
          </Btn>
        </DialogFooter>
      </form>
    </SectionedDialog>
  );
}
