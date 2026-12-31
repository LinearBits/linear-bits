import { useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { BracesIcon, WandSparklesIcon } from 'lucide-react';
import {
  DialogShortcutHint,
  PillChoiceGroup,
  SyntaxClauseChip,
} from '@linearbits/design/ui/DialogStudio';
import { cn } from '@linearbits/design/ui/cn';
import { Btn, Field, INPUT_CLS, TextArea, TextInput } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { focusRing } from '@linearbits/design/ui/typography';
import { suggestTemplateVariables, templatizePayload, type VariableSuggestion } from '../detect';
import { inferTemplateVariable } from '../hints';
import { templateKey } from '../parse';
import { renderTemplateSegments, templateProblems } from '../render';
import type { TemplateDefinition, TemplateValues, TemplateVariable } from '../types';
import { templateVariables } from '../values';
import type { TemplateGalleryCategory } from './TemplateGallery';
import { TemplateText } from './TemplatePreview';

/** A template made of named texts, such as a subject and a message. */
export type TextTemplatePayload = Readonly<Record<string, string>>;

export interface TemplateTextPart {
  readonly key: string;
  readonly label: string;
  readonly multiline?: boolean | undefined;
  /** Its `**bold**` and `# Heading` marks are applied when it is sent, or only the bold ones. */
  readonly formatted?: boolean | 'bold' | undefined;
  readonly placeholder?: string | undefined;
  readonly optional?: boolean | undefined;
}

export interface TemplateEditorResult {
  readonly title: string;
  readonly description?: string | undefined;
  readonly category?: string | undefined;
  readonly payload: TextTemplatePayload;
  readonly variables: readonly TemplateVariable[];
}

export interface TemplateEditorDialogProps {
  readonly open: boolean;
  readonly onClose: () => void;
  /** Throw an `Error` to keep the dialog open and show why. */
  readonly onSave: (result: TemplateEditorResult) => void | Promise<void>;
  readonly parts: readonly TemplateTextPart[];
  /** What to start from: finished text, or a template being changed. */
  readonly initial?: Partial<TemplateDefinition<TextTemplatePayload>> | undefined;
  /**
   * What the app knows about where the text came from (`{ company: 'Northwind' }`).
   * Those words, and dates, amounts, links and names, are offered as variables.
   */
  readonly known?: TemplateValues | undefined;
  /** Variables this surface can fill by itself, offered first in the insert list. */
  readonly suggestedVariables?: readonly TemplateVariable[] | undefined;
  readonly categories?: readonly TemplateGalleryCategory[] | undefined;
  readonly heading?: string | undefined;
}

const NO_VARIABLES: readonly TemplateVariable[] = [];
const NO_CATEGORIES: readonly TemplateGalleryCategory[] = [];

/** Write a template, or turn finished text into one by picking what changes each time. */
export function TemplateEditorDialog(props: TemplateEditorDialogProps) {
  // Mounted only while open, so each opening starts from its own `initial`.
  return props.open ? <TemplateEditorBody {...props} /> : null;
}

function TemplateEditorBody({
  onClose,
  onSave,
  parts,
  initial,
  known,
  suggestedVariables = NO_VARIABLES,
  categories = NO_CATEGORIES,
  heading = initial?.id ? 'Edit template' : 'Save as template',
}: TemplateEditorDialogProps) {
  const titleId = useId();
  const variableNameId = useId();
  const [title, setTitle] = useState(initial?.title ?? '');
  const [category, setCategory] = useState(initial?.category ?? categories[0]?.id ?? '');
  const [text, setText] = useState<Record<string, string>>(() =>
    Object.fromEntries(parts.map((part) => [part.key, initial?.payload?.[part.key] ?? ''])),
  );
  const [variables, setVariables] = useState<readonly TemplateVariable[]>(
    initial?.variables ?? NO_VARIABLES,
  );
  /** What each blank took the place of. Kept here only: it can be a person's name. */
  const [replaced, setReplaced] = useState<TemplateValues>({});
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [opened] = useState({ title, category, text });
  const formRef = useRef<HTMLFormElement>(null);
  const inputs = useRef(new Map<string, HTMLInputElement | HTMLTextAreaElement>());
  const lastPart = useRef(parts.find((part) => part.multiline)?.key ?? parts[0]?.key ?? '');

  const suggestions = useMemo(
    () => suggestTemplateVariables(text, known, replaced),
    [known, replaced, text],
  );
  const used = useMemo(() => templateVariables({ payload: text, variables }), [text, variables]);
  const problems = useMemo(() => templateProblems(text), [text]);
  const usedKeys = new Set(used.map((variable) => variable.key));
  const insertable = [
    ...suggestedVariables,
    ...used.filter((item) => !suggestedVariables.some((other) => other.key === item.key)),
  ];
  const labels = useMemo(
    () => [...variables, ...suggestedVariables.filter((item) => !variables.includes(item))],
    [suggestedVariables, variables],
  );

  const accept = (items: readonly VariableSuggestion[]) => {
    const made = templatizePayload(text, items);
    setText({ ...made.payload });
    setReplaced((prev) => ({
      ...prev,
      ...Object.fromEntries(items.map((item) => [item.key, item.text])),
    }));
    setVariables((prev) => [
      ...prev.filter((item) => !made.variables.some((next) => next.key === item.key)),
      ...made.variables.map((item) => ({
        ...item,
        ...suggestedVariables.find((own) => own.key === item.key),
      })),
    ]);
  };

  const insert = (variable: TemplateVariable) => {
    const part = lastPart.current;
    const input = inputs.current.get(part);
    const value = text[part] ?? '';
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? start;
    const tag = `{{${variable.key}}}`;
    setText((prev) => ({ ...prev, [part]: value.slice(0, start) + tag + value.slice(end) }));
    setVariables((prev) =>
      prev.some((item) => item.key === variable.key) ? prev : [...prev, variable],
    );
    // After React writes the value, so the cursor lands behind the new tag.
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(start + tag.length, start + tag.length);
    });
  };

  const insertNew = () => {
    const key = templateKey(newName);
    if (!key) return;
    insert(inferTemplateVariable(key, newName.trim()));
    setNewName('');
  };

  const changed =
    title !== opened.title ||
    category !== opened.category ||
    parts.some((part) => text[part.key] !== opened.text[part.key]);
  const keepEditing = () => {
    setLeaving(false);
    inputs.current.get(lastPart.current)?.focus();
  };
  const requestClose = () => {
    if (busy) return;
    if (leaving) keepEditing();
    else if (changed) setLeaving(true);
    else onClose();
  };

  const empty = parts.every((part) => !(text[part.key] ?? '').trim());
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    // The dialog is portaled, but React still bubbles this to the form behind it.
    event.stopPropagation();
    if (busy) return;
    if (!title.trim()) {
      setTitleError(true);
      document.getElementById(`${titleId}-name`)?.focus();
      return;
    }
    if (empty) {
      setError('Write something to keep first.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSave({
        title: title.trim(),
        ...(initial?.description ? { description: initial.description } : {}),
        ...(category ? { category } : {}),
        payload: text,
        variables: used,
      });
      onClose();
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : 'Could not save the template. Try again.',
      );
      setBusy(false);
    }
  };

  const inputProps = (part: TemplateTextPart) => ({
    value: text[part.key] ?? '',
    placeholder: part.placeholder,
    ref: (node: HTMLInputElement | HTMLTextAreaElement | null) => {
      if (node) inputs.current.set(part.key, node);
      else inputs.current.delete(part.key);
    },
    onFocus: () => {
      lastPart.current = part.key;
    },
    onChange: (event: { target: { value: string } }) => {
      setText((prev) => ({ ...prev, [part.key]: event.target.value }));
      setError(null);
    },
  });

  return (
    <SectionedDialog
      open
      onClose={requestClose}
      size="xlarge"
      labelledBy={titleId}
      closeOnBackdrop={false}
      onSubmitShortcut={() => {
        if (!busy) formRef.current?.requestSubmit();
      }}
    >
      <DialogHeader
        id={titleId}
        title={heading}
        description="Mark the parts that change each time. You fill them in when you use it."
        onClose={busy ? undefined : requestClose}
      />
      <form
        ref={formRef}
        id={`${titleId}-form`}
        onSubmit={(event) => void submit(event)}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <div
              className={cn(
                'grid gap-3',
                categories.length > 0 && 'sm:grid-cols-[minmax(0,1fr)_minmax(0,11rem)]',
              )}
            >
              <Field
                label="Name"
                required
                afterLabel={<SyntaxClauseChip>template</SyntaxClauseChip>}
                {...(titleError ? { error: 'Name the template' } : {})}
              >
                <TextInput
                  id={`${titleId}-name`}
                  value={title}
                  maxLength={120}
                  placeholder="Interview follow-up"
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setTitleError(false);
                  }}
                />
              </Field>
              {categories.length > 0 ? (
                categories.length <= 5 && categories.every((item) => item.label.length <= 16) ? (
                  <div className="flex min-w-0 flex-col gap-1.5">
                    <span
                      id={`${titleId}-group-label`}
                      className="text-[12px] font-medium text-ink2"
                    >
                      Group
                    </span>
                    <PillChoiceGroup
                      aria-labelledby={`${titleId}-group-label`}
                      value={category}
                      onChange={setCategory}
                      options={categories.map((item) => ({ value: item.id, label: item.label }))}
                      showIndicator={false}
                      size="sm"
                    />
                  </div>
                ) : (
                  <Field label="Group">
                    <select
                      value={category}
                      onChange={(event) => setCategory(event.target.value)}
                      className={INPUT_CLS}
                    >
                      {categories.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                )
              ) : null}
            </div>
            {parts.map((part) => (
              <Field key={part.key} label={part.label}>
                {part.multiline ? (
                  <TextArea {...inputProps(part)} rows={12} className="min-h-48" />
                ) : (
                  <TextInput {...inputProps(part)} />
                )}
              </Field>
            ))}
            {problems.length > 0 ? (
              <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12px] text-warn">
                {problems.slice(0, 3).map((problem, index) => (
                  <li key={index}>{problem.message}</li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="flex min-w-0 flex-col gap-4">
            {suggestions.length > 0 ? (
              <section aria-label="Found in your text" className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="m-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                    <WandSparklesIcon aria-hidden="true" className="size-3.5 text-ink3" />
                    Changes each time?
                  </h3>
                  {suggestions.length > 1 ? (
                    <Btn size="xs" onClick={() => accept(suggestions)}>
                      Mark all
                    </Btn>
                  ) : null}
                </div>
                <ul className="m-0 flex list-none flex-col gap-1 p-0">
                  {suggestions.slice(0, 8).map((item) => (
                    <li key={`${item.key}:${item.text}`}>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => accept([item])}
                        aria-label={`Turn ${item.text} into ${item.label}`}
                        className={cn(
                          focusRing,
                          'flex w-full min-w-0 items-center gap-2 rounded-[calc(var(--radius)-2px)] border border-edge bg-panel px-2.5 py-1.5 text-start text-[12px] hover:border-border-control-hover pointer-coarse:min-h-11',
                        )}
                      >
                        <span className="min-w-0 flex-1 truncate text-ink">{item.text}</span>
                        <span aria-hidden="true" className="text-ink3">
                          →
                        </span>
                        <span className="shrink-0 rounded-sm bg-accent/12 px-1.5 py-0.5 text-ink2">
                          {item.label}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : null}
            <section aria-label="Variables" className="flex flex-col gap-2">
              <h3 className="m-0 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                <BracesIcon aria-hidden="true" className="size-3.5 text-ink3" />
                Insert a variable
              </h3>
              {insertable.length > 0 ? (
                <div className="flex flex-wrap gap-1">
                  {insertable.map((variable) => (
                    <button
                      tabIndex={0}
                      key={variable.key}
                      type="button"
                      // Keep the cursor where it is in the text being written.
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => insert(variable)}
                      className={cn(
                        focusRing,
                        'inline-flex min-h-6 items-center rounded-full border px-2 text-[12px] pointer-coarse:min-h-11 pointer-coarse:px-3',
                        usedKeys.has(variable.key)
                          ? 'border-accent/60 bg-accent/12 text-ink'
                          : 'border-edge bg-panel text-ink2 hover:border-border-control-hover hover:text-ink',
                      )}
                    >
                      {variable.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <div className="flex items-center gap-2">
                <TextInput
                  id={variableNameId}
                  value={newName}
                  aria-label="New variable name"
                  placeholder="New variable, such as Start date"
                  maxLength={60}
                  onChange={(event) => setNewName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return;
                    event.preventDefault();
                    insertNew();
                  }}
                />
                <Btn onClick={insertNew} disabled={!templateKey(newName)}>
                  Insert
                </Btn>
              </div>
            </section>
            <section aria-label="Preview" className="flex min-w-0 flex-col gap-2">
              <h3 className="m-0 text-[13px] font-semibold text-ink">Preview</h3>
              <div className="flex max-h-72 min-h-24 flex-col gap-2 overflow-y-auto rounded-[var(--radius)] border border-edge bg-panel2/50 p-3">
                {empty ? (
                  <p className="m-0 text-[12px] text-ink3">
                    Your template shows here as you write.
                  </p>
                ) : (
                  parts
                    .filter((part) => (text[part.key] ?? '').trim())
                    .map((part) => (
                      <TemplateText
                        key={part.key}
                        formatted={part.formatted}
                        segments={renderTemplateSegments(
                          text[part.key] ?? '',
                          {},
                          {
                            variables: labels,
                          },
                        )}
                        className={part.multiline ? undefined : 'font-semibold'}
                      />
                    ))
                )}
              </div>
            </section>
          </div>
        </div>
        {leaving ? (
          <DialogFooter key="leaving">
            <p role="alert" className="m-0 me-auto text-[13px] text-ink">
              Close without saving? What you changed here will be lost.
            </p>
            <Btn autoFocus onClick={keepEditing}>
              Keep editing
            </Btn>
            <Btn
              variant="danger"
              // The second click of a double-click on Cancel lands around here.
              onClick={(event) => (event.detail > 1 ? undefined : onClose())}
            >
              Discard changes
            </Btn>
          </DialogFooter>
        ) : (
          <DialogFooter key="editing">
            {error ? (
              <p role="alert" className="m-0 me-auto text-[12px] text-bad">
                {error}
              </p>
            ) : (
              <DialogShortcutHint className="me-auto" />
            )}
            <Btn variant="quiet" onClick={requestClose} disabled={busy}>
              Cancel
            </Btn>
            <Btn type="submit" variant="primary" loading={busy}>
              {initial?.id ? 'Save changes' : 'Save template'}
            </Btn>
          </DialogFooter>
        )}
      </form>
    </SectionedDialog>
  );
}
