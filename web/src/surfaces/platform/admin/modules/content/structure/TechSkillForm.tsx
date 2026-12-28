import type { Dispatch, SetStateAction } from 'react';
import { PlusIcon, XIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, Field, inputCls } from '@admin/shell/forms/adminFormUi';
import type { CategoryDraft, Row, SkillDraft } from './techSkillDraft';

type SetDraft<T> = Dispatch<SetStateAction<T>>;

const textareaCls = cn(inputCls, 'min-h-[56px]');

function RowList({
  label,
  singular,
  hint,
  fields,
  rows,
  onChange,
  editable,
}: {
  label: string;
  singular: string;
  hint?: string;
  fields: readonly { key: string; label: string; multiline?: boolean }[];
  rows: Row[];
  onChange: (next: Row[]) => void;
  editable: boolean;
}) {
  const blank = () => Object.fromEntries(fields.map((field) => [field.key, ''])) as Row;
  const update = (index: number, key: string, value: string) => {
    onChange(rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)));
  };
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink3">
          {label}
        </span>
        {editable ? (
          <button
            tabIndex={0}
            type="button"
            className={btnCls}
            onClick={() => onChange([...rows, blank()])}
          >
            <PlusIcon className="h-3 w-3" /> Add {singular.toLowerCase()}
          </button>
        ) : null}
      </div>
      {hint ? <span className="text-[11px] text-ink3">{hint}</span> : null}
      {rows.map((row, index) => (
        <div
          key={index}
          className="flex items-start gap-1 rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_30%,transparent)] p-1.5"
        >
          <div className="grid min-w-0 flex-1 gap-1">
            {fields.map((field) => {
              const props = {
                'aria-label': `${singular} ${index + 1} ${field.label}`,
                placeholder: field.label,
                value: row[field.key] ?? '',
                onChange: (e: { target: { value: string } }) =>
                  update(index, field.key, e.target.value),
              };
              return field.multiline ? (
                <textarea
                  key={field.key}
                  className={cn(inputCls, 'min-h-[52px] font-mono')}
                  {...props}
                />
              ) : (
                <input key={field.key} className={inputCls} {...props} />
              );
            })}
          </div>
          {editable ? (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              aria-label={`Remove ${singular} ${index + 1}`}
              onClick={() => onChange(rows.filter((_, i) => i !== index))}
            >
              <XIcon className="h-3 w-3" />
            </button>
          ) : null}
        </div>
      ))}
    </div>
  );
}

const ROW_LISTS = [
  {
    key: 'usageExamples',
    label: 'Usage examples',
    singular: 'Usage example',
    fields: [
      { key: 'title', label: 'Title' },
      { key: 'lang', label: 'Language' },
      { key: 'code', label: 'Code', multiline: true },
      { key: 'note', label: 'Note' },
    ],
  },
  {
    key: 'reviewPoints',
    label: 'Review points',
    singular: 'Review point',
    fields: [
      { key: 'point', label: 'Point' },
      { key: 'detail', label: 'Detail' },
    ],
  },
  {
    key: 'pitfalls',
    label: 'Pitfalls',
    singular: 'Pitfall',
    fields: [
      { key: 'title', label: 'Title' },
      { key: 'detail', label: 'Detail' },
    ],
  },
  {
    key: 'interviewAngles',
    label: 'Interview angles',
    singular: 'Interview angle',
    fields: [
      { key: 'prompt', label: 'Prompt' },
      { key: 'notes', label: 'Notes' },
    ],
  },
  {
    key: 'cheatSheet',
    label: 'Cheat sheet',
    singular: 'Cheat sheet row',
    fields: [
      { key: 'term', label: 'Term' },
      { key: 'meaning', label: 'Meaning' },
    ],
  },
  {
    key: 'related',
    label: 'Related skills',
    singular: 'Relation',
    fields: [
      { key: 'toId', label: 'Skill id' },
      { key: 'kind', label: 'Kind' },
    ],
  },
] as const;

type TextKey = Exclude<keyof SkillDraft, (typeof ROW_LISTS)[number]['key']>;

export function SkillFields({
  draft,
  setDraft,
  editable,
  idLocked,
  unknownCategoryIds,
  relationProblem,
  metadataProblem,
  extendedProblem,
}: {
  draft: SkillDraft;
  setDraft: SetDraft<SkillDraft>;
  editable: boolean;
  idLocked: boolean;
  unknownCategoryIds: string[];
  relationProblem: string | null;
  metadataProblem: string | null;
  extendedProblem?: string | null;
}) {
  const bind = (key: TextKey) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) =>
      setDraft((d) => ({ ...d, [key]: e.target.value })),
  });
  const unknown = unknownCategoryIds.length;
  return (
    <fieldset disabled={!editable} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Id">
          <input className={inputCls} disabled={idLocked} {...bind('id')} />
        </Field>
        <Field label="Name">
          <input className={inputCls} {...bind('name')} />
        </Field>
        <Field label="Lexicon name">
          <input className={inputCls} {...bind('lexiconName')} />
        </Field>
        <Field label="Kind">
          <input className={inputCls} {...bind('kind')} />
        </Field>
      </div>
      <Field label="Summary">
        <input className={inputCls} {...bind('summary')} />
      </Field>
      <Field label="Description">
        <textarea className={textareaCls} {...bind('description')} />
      </Field>
      <Field
        label="Category ids (comma-separated)"
        {...(unknown
          ? {
              error: `No such ${unknown === 1 ? 'category' : 'categories'}: ${unknownCategoryIds.join(', ')}. The save is refused until ${unknown === 1 ? 'it exists' : 'they exist'}.`,
            }
          : {})}
      >
        <input className={inputCls} {...bind('categoryIds')} />
      </Field>
      <Field label="Aliases (comma-separated)">
        <input className={inputCls} {...bind('aliases')} />
      </Field>
      <div className="grid grid-cols-[1fr_1fr_5rem] gap-2">
        <Field label="Docs url">
          <input className={inputCls} {...bind('docsUrl')} />
        </Field>
        <Field label="Icon">
          <input className={inputCls} {...bind('icon')} />
        </Field>
        <Field label="Order">
          <input type="number" className={inputCls} {...bind('sortOrder')} />
        </Field>
      </div>
      <Field label="When to use (one per line)">
        <textarea className={textareaCls} {...bind('whenToUse')} />
      </Field>
      <Field label="When not to use (one per line)">
        <textarea className={textareaCls} {...bind('whenNot')} />
      </Field>
      {ROW_LISTS.map((list) => (
        <RowList
          key={list.key}
          label={list.label}
          singular={list.singular}
          fields={list.fields}
          editable={editable}
          {...(list.key === 'related'
            ? { hint: relationProblem ?? 'Kind defaults to "related".' }
            : {})}
          rows={draft[list.key]}
          onChange={(next) => setDraft((d) => ({ ...d, [list.key]: next }))}
        />
      ))}
      <details
        className="rounded-lg border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_24%,transparent)] p-2"
        open={Boolean(extendedProblem)}
      >
        <summary className="cursor-pointer text-[11px] font-semibold uppercase tracking-[0.14em] text-ink2">
          Extended Encyclopedia &amp; Interview Data (JSON)
        </summary>
        <div className="mt-2 space-y-2">
          {extendedProblem ? (
            <p role="alert" className="text-[11px] text-bad">
              {extendedProblem}
            </p>
          ) : (
            <p className="text-[11px] text-ink3">
              Leave blank to keep the stored database value unchanged on save.
            </p>
          )}
          <Field label="Interview questions (JSON array)">
            <textarea
              className={cn(textareaCls, 'min-h-[84px] font-mono')}
              {...bind('interviewQuestionsJson')}
            />
          </Field>
          <Field label="Resume signals (JSON object)">
            <textarea
              className={cn(textareaCls, 'min-h-[84px] font-mono')}
              {...bind('resumeSignalsJson')}
            />
          </Field>
          <Field label="Scale profile (JSON object)">
            <textarea className={cn(textareaCls, 'font-mono')} {...bind('scaleProfileJson')} />
          </Field>
          <Field label="Incident playbooks (JSON array)">
            <textarea className={cn(textareaCls, 'font-mono')} {...bind('incidentPlaybooksJson')} />
          </Field>
          <Field label="Course links (JSON array)">
            <textarea className={cn(textareaCls, 'font-mono')} {...bind('courseLinksJson')} />
          </Field>
          <Field label="Production checklist (JSON array)">
            <textarea
              className={cn(textareaCls, 'font-mono')}
              {...bind('productionChecklistJson')}
            />
          </Field>
        </div>
      </details>
      <Field
        label="Metadata (JSON)"
        hint="Opaque to this panel. Left as it was stored unless you edit it."
        {...(metadataProblem ? { error: metadataProblem } : {})}
      >
        <textarea className={cn(textareaCls, 'font-mono')} {...bind('metadata')} />
      </Field>
    </fieldset>
  );
}

export function CategoryFields({
  draft,
  setDraft,
  editable,
  idLocked,
}: {
  draft: CategoryDraft;
  setDraft: SetDraft<CategoryDraft>;
  editable: boolean;
  idLocked: boolean;
}) {
  const bind = (key: keyof CategoryDraft) => ({
    value: draft[key],
    onChange: (e: { target: { value: string } }) =>
      setDraft((d) => ({ ...d, [key]: e.target.value })),
  });
  return (
    <fieldset disabled={!editable} className="space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Field label="Category id">
          <input className={inputCls} disabled={idLocked} {...bind('id')} />
        </Field>
        <Field label="Category title">
          <input className={inputCls} {...bind('title')} />
        </Field>
      </div>
      <Field label="Category summary">
        <input className={inputCls} {...bind('summary')} />
      </Field>
      <div className="grid grid-cols-[1fr_5rem] gap-2">
        <Field label="Category icon">
          <input className={inputCls} {...bind('icon')} />
        </Field>
        <Field label="Category order">
          <input type="number" className={inputCls} {...bind('sortOrder')} />
        </Field>
      </div>
    </fieldset>
  );
}
