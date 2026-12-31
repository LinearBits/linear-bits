import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2Icon, SaveIcon, Trash2Icon } from 'lucide-react';
import {
  Field,
  btnCls,
  dangerCls,
  inputCls,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import {
  DialogShortcutHint,
  PillChoiceGroup,
  QuickFillChips,
  SyntaxClauseChip,
} from '@linearbits/design/ui/DialogStudio';
import { cn } from '@linearbits/shared/ui/cn';
import { fieldLabel, singularLabel } from './dataUi';
import {
  createResource,
  revealField,
  rowKey,
  updateResource,
  type ResourceField,
  type ResourceMeta,
  type ResourceRow,
} from './resourceApi';

type FormState = Record<string, string | boolean>;

const MULTILINE_TEXT_FIELDS = new Set([
  'summary',
  'description',
  'notes',
  'body',
  'narrative',
  'blurb',
  'explain',
  'prompt',
  'answer',
  'code',
  'raw_text',
  'lesson_body',
]);

function initialState(meta: ResourceMeta, initial: ResourceRow | null): FormState {
  const state: FormState = {};
  for (const f of meta.fields) {
    if (!f.editable) continue;
    const raw = initial ? initial[f.name] : undefined;
    if (f.type === 'bool') {
      state[f.name] = Boolean(raw);
    } else if (f.type === 'jsonb') {
      state[f.name] = raw == null ? '' : JSON.stringify(raw, null, 2);
    } else if (f.type === 'text[]') {
      state[f.name] = Array.isArray(raw) ? (raw as unknown[]).map(String).join('\n') : '';
    } else if (initial === null && f.required && f.enum && f.enum.length > 0) {
      // On create, seed a REQUIRED enum to a valid value so it never submits ''.
      // An optional enum starts empty: seeding it wrote a value the operator
      // never chose into a column they never looked at.
      state[f.name] = f.enum[0] ?? '';
    } else {
      state[f.name] = raw == null ? '' : String(raw);
    }
  }
  return state;
}

/** Coerce a single field's form value into the JSON body value. Throws on bad input. */
function coerce(f: ResourceField, value: string | boolean): unknown {
  switch (f.type) {
    case 'bool':
      return Boolean(value);
    case 'int':
    case 'bigint': {
      const s = String(value).trim();
      if (s === '') return null;
      if (!/^-?\d+$/.test(s)) {
        throw new Error(`${fieldLabel(f.name)} must be a whole number`);
      }
      // Carry bigints (and anything past JS's safe integer range) as a string so
      // precision round-trips; the backend accepts both a number and a string.
      if (f.type === 'bigint' || Math.abs(Number(s)) > Number.MAX_SAFE_INTEGER) {
        return s;
      }
      return Number(s);
    }
    case 'jsonb': {
      const s = String(value).trim();
      if (s === '') return null;
      try {
        return JSON.parse(s);
      } catch {
        throw new Error(`${fieldLabel(f.name)} must be valid JSON`);
      }
    }
    case 'text[]': {
      return String(value)
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
    }
    case 'timestamptz':
    case 'date':
    case 'uuid': {
      const s = String(value).trim();
      return s === '' ? null : s;
    }
    default: {
      const s = String(value);
      // Free-text columns frequently use NOT NULL DEFAULT '' while optional
      // enums use NULL for their unset state. Preserve that distinction so an
      // operator can clear either kind without tripping the database constraint.
      if (s === '' && !f.required && f.enum && !f.enum.includes('')) return null;
      return s;
    }
  }
}

export function ResourceForm({
  meta,
  initial,
  onSaved,
  onCancel,
  onRequestDelete,
  onDirtyChange,
}: {
  meta: ResourceMeta;
  initial: ResourceRow | null;
  onSaved: (row: ResourceRow) => void;
  onCancel: () => void;
  onRequestDelete?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const editing = initial !== null;
  const { toast } = useToast();
  const initialForm = useMemo(() => initialState(meta, initial), [meta, initial]);
  const [state, setState] = useState<FormState>(initialForm);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealing, setRevealing] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const savingRef = useRef(false);

  const doReveal = (field: string) => {
    if (!editing || !initial || revealing.has(field)) return;
    setRevealing((current) => new Set(current).add(field));
    void (async () => {
      try {
        const res = await revealField(meta.name, rowKey(meta, initial), field);
        if (res.ok) {
          const v = (res.data as { value: unknown }).value;
          setRevealed((r) => ({ ...r, [field]: v == null ? '—' : String(v) }));
          setError('');
        } else {
          const message = res.error || `Could not reveal ${field}`;
          setError(message);
          toast(message, 'bad');
        }
      } catch (revealError) {
        const message =
          revealError instanceof Error ? revealError.message : `Could not reveal ${field}`;
        setError(message);
        toast(message, 'bad');
      } finally {
        setRevealing((current) => {
          const next = new Set(current);
          next.delete(field);
          return next;
        });
      }
    })();
  };

  const editableFields = useMemo(() => meta.fields.filter((f) => f.editable), [meta]);
  // `canEdit` is the server's verdict for THIS admin (a view-only database grant
  // can open rows it may not save); without it the Save button could only 403.
  const viewOnly =
    meta.readOnly ||
    (meta.mutationMode != null && meta.mutationMode !== 'generic_safe') ||
    editableFields.length === 0 ||
    (editing && !meta.canEdit);
  const dirty = useMemo(
    () => editableFields.some((field) => state[field.name] !== initialForm[field.name]),
    [editableFields, initialForm, state],
  );
  // A view-only table renders every column here — the editable loop below is not
  // rendered at all, so a field left out of this list would simply be invisible.
  const readOnlyContext = useMemo(
    () => (viewOnly ? meta.fields : editing ? meta.fields.filter((f) => !f.editable) : []),
    [editing, viewOnly, meta],
  );

  useUnsavedChangesWarning(dirty);
  const saveScopeRef = useAdminSaveShortcut(() => void submit(), dirty && !saving);
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);
  useEffect(
    () => () => {
      onDirtyChange?.(false);
    },
    [onDirtyChange],
  );

  const set = (name: string, value: string | boolean) => setState((s) => ({ ...s, [name]: value }));

  const submit = async () => {
    if (savingRef.current) return;
    setError('');
    // Required-field validation on create AND edit, so clearing a required field
    // shows an inline error instead of a generic server bounce.
    for (const f of editableFields) {
      if (editing && f.name === meta.pk) continue;
      if (f.required) {
        const v = state[f.name];
        if (v === '' || v === undefined) {
          setError(`${fieldLabel(f.name)} is required`);
          return;
        }
      }
    }
    let body: Record<string, unknown>;
    try {
      body = {};
      for (const f of editableFields) {
        // Never re-send the primary key on edit — renaming a natural key would
        // orphan FK children. It stays editable only on create.
        if (editing && f.name === meta.pk) continue;
        // Dirty-diff: on edit, send only fields the operator actually changed, so
        // saving one field can't clobber concurrent edits to the others.
        if (editing && state[f.name] === initialForm[f.name]) continue;
        // On create, an optional field left blank is omitted rather than sent as
        // an explicit null. `required` is the catalog's notion, not the column's
        // NOT NULL status, so a null here defeats a DB default and the insert
        // comes back as an untargeted 500.
        if (!editing && !f.required && state[f.name] === '') continue;
        body[f.name] = coerce(f, state[f.name] ?? '');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid input');
      return;
    }
    if (editing && Object.keys(body).length === 0) {
      onCancel();
      return;
    }
    savingRef.current = true;
    setSaving(true);
    try {
      const res = editing
        ? await updateResource(meta.name, rowKey(meta, initial), body)
        : await createResource(meta.name, body);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      const noun = singularLabel(meta.label);
      toast(editing ? `${noun} saved` : `${noun} created`, 'good');
      onSaved(res.data as ResourceRow);
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : 'Record could not be saved.';
      setError(message);
      toast(message, 'bad');
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const formLabel = `${viewOnly ? 'View' : editing ? 'Edit' : 'Create'} ${singularLabel(
    meta.label,
  ).toLowerCase()}`;

  return (
    <div ref={saveScopeRef} className="contents">
      <form
        className="flex flex-col gap-2.5"
        aria-label={formLabel}
        aria-busy={saving}
        onSubmit={(event) => {
          event.preventDefault();
          if (!viewOnly) void submit();
        }}
      >
        {readOnlyContext.length > 0 ? (
          <dl
            className="grid gap-2 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3"
            style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 10rem), 1fr))' }}
          >
            {readOnlyContext.map((f) => (
              <div key={f.name} className="min-w-0">
                <dt className="text-[10px] font-semibold uppercase tracking-wider text-ink3">
                  {fieldLabel(f.name)}
                </dt>
                {f.sensitive ? (
                  revealed[f.name] !== undefined ? (
                    <dd className="truncate font-mono text-xs text-ink2" title={revealed[f.name]}>
                      {revealed[f.name]}
                    </dd>
                  ) : (
                    <dd className="text-xs text-ink2">
                      ••••••{' '}
                      {editing ? (
                        <button
                          tabIndex={0}
                          type="button"
                          className="text-[10px] text-accent hover:underline"
                          onClick={() => doReveal(f.name)}
                          disabled={revealing.has(f.name)}
                        >
                          {revealing.has(f.name) ? 'revealing…' : 'reveal'}
                        </button>
                      ) : null}
                    </dd>
                  )
                ) : (
                  <dd className="truncate text-xs text-ink2" title={fmtRO(initial?.[f.name])}>
                    {fmtRO(initial?.[f.name])}
                  </dd>
                )}
              </div>
            ))}
          </dl>
        ) : null}

        {viewOnly
          ? null
          : editableFields.map((f) => {
              const isPk = editing && f.name === meta.pk;
              return (
                <FieldInput
                  key={f.name}
                  field={f}
                  value={state[f.name] ?? ''}
                  onChange={(v) => set(f.name, v)}
                  disabled={saving || isPk}
                  isPk={isPk}
                />
              );
            })}

        {error ? (
          <p role="alert" className="text-xs text-bad">
            {error}
          </p>
        ) : null}

        {/* Bleeds exactly the Sheet body's p-3. A wider bleed (-mx-4) overflowed
            the scroller and gave every record form a sideways scrollbar. */}
        <div className="sticky bottom-0 -mx-3 -mb-3 flex flex-wrap items-center gap-1.5 border-t border-edge bg-panel px-3 py-2">
          {viewOnly ? (
            <button tabIndex={0} type="button" className={btnCls} onClick={onCancel}>
              Close
            </button>
          ) : (
            <>
              <button
                tabIndex={saving || (editing && !dirty) ? -1 : 0}
                type="submit"
                className={primaryBtnCls}
                disabled={saving || (editing && !dirty)}
              >
                {saving ? (
                  <Loader2Icon className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <SaveIcon className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {editing ? 'Save changes' : 'Create'}
              </button>
              <button
                tabIndex={saving ? -1 : 0}
                type="button"
                className={btnCls}
                disabled={saving}
                onClick={onCancel}
              >
                Cancel
              </button>
              <DialogShortcutHint keys={['mod', 's']} label="to save" className="ms-1" />
              {editing && meta.canDelete && onRequestDelete ? (
                <button
                  tabIndex={saving ? -1 : 0}
                  type="button"
                  className={cn(dangerCls, 'ml-auto')}
                  disabled={saving}
                  onClick={onRequestDelete}
                >
                  <Trash2Icon className="h-3.5 w-3.5" /> Delete
                </button>
              ) : null}
            </>
          )}
        </div>
      </form>
    </div>
  );
}

function fmtRO(v: unknown): string {
  if (v == null) return '—';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

function FieldInput({
  field,
  value,
  onChange,
  disabled = false,
  isPk = false,
}: {
  field: ResourceField;
  value: string | boolean;
  onChange: (v: string | boolean) => void;
  disabled?: boolean;
  isPk?: boolean;
}) {
  const label = fieldLabel(field.name);

  if (field.type === 'bool') {
    return (
      <label className="flex min-h-8 items-center justify-between gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5">
        <span className="text-xs text-ink">
          {label}
          {field.required ? (
            <span className="ml-1 text-bad" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
          className="h-4 w-4 accent-[var(--accent)]"
        />
      </label>
    );
  }

  if (field.enum && field.enum.length > 0) {
    // A NULL column hydrates to '', which matches no option — the browser then
    // paints the first one as selected, so the operator reads "Easy" off a row
    // whose difficulty is unset (and the dirty-diff never sends it).
    const options = field.enum.includes('') ? field.enum : ['', ...field.enum];
    const nonEmpty = options.filter((opt) => opt !== '');
    if (nonEmpty.length >= 2 && nonEmpty.length <= 5 && nonEmpty.every((o) => o.length <= 18)) {
      return (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[12px] font-semibold text-ink2">
              {label}
              {field.required ? (
                <span className="ms-1 text-bad" aria-hidden="true">
                  *
                </span>
              ) : null}
            </span>
            <SyntaxClauseChip>enum</SyntaxClauseChip>
          </div>
          <PillChoiceGroup
            aria-label={label}
            value={String(value)}
            disabled={disabled}
            onChange={onChange}
            options={(field.required ? nonEmpty : options).map((opt) => ({
              value: opt,
              label: opt === '' ? '(none)' : opt,
            }))}
          />
        </div>
      );
    }
    return (
      <Field label={label} required={field.required}>
        <select
          className={cn(inputCls, disabled && 'opacity-60')}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          disabled={disabled}
        >
          {options.map((opt) => (
            <option key={opt || '_empty'} value={opt}>
              {opt === '' ? '(none)' : opt}
            </option>
          ))}
        </select>
      </Field>
    );
  }

  const isTextarea =
    field.type === 'jsonb' ||
    field.type === 'text[]' ||
    Boolean(field.heavy) ||
    MULTILINE_TEXT_FIELDS.has(field.name);
  const mono = field.type === 'jsonb' || field.type === 'uuid';

  const hint = [
    isPk ? 'Primary key — cannot be changed after creation' : '',
    field.help ?? '',
    field.type === 'timestamptz' ? 'ISO 8601, e.g. 2026-01-31T00:00:00Z' : '',
    field.type === 'text[]' ? 'One value per line' : '',
  ]
    .filter(Boolean)
    .join(' · ');

  const isoNow = (daysOffset = 0) => {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    if (field.type !== 'date') return d.toISOString();
    const year = String(d.getFullYear()).padStart(4, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[12px] font-semibold text-ink2">
          {label}
          {field.required ? (
            <span className="ms-1 text-bad" aria-hidden="true">
              *
            </span>
          ) : null}
        </span>
        <SyntaxClauseChip tone={isPk ? 'accent' : 'muted'}>
          {isPk ? 'pk' : field.type}
        </SyntaxClauseChip>
      </div>
      {isTextarea ? (
        <textarea
          aria-label={label}
          className={cn(
            inputCls,
            'min-h-[5rem] resize-y',
            mono && 'font-mono text-xs',
            disabled && 'opacity-60',
          )}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholderFor(field)}
          spellCheck={false}
          disabled={disabled}
        />
      ) : (
        <input
          aria-label={label}
          className={cn(inputCls, mono && 'font-mono text-xs', disabled && 'opacity-60')}
          type={field.type === 'int' || field.type === 'bigint' ? 'number' : 'text'}
          value={String(value)}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholderFor(field)}
          spellCheck={false}
          disabled={disabled}
        />
      )}
      {!disabled && (field.type === 'date' || field.type === 'timestamptz') ? (
        <QuickFillChips
          label={`Quick fill ${label}`}
          onPick={onChange}
          options={[
            { label: field.type === 'date' ? 'Today' : 'Now', value: isoNow(0) },
            { label: '+7d', value: isoNow(7) },
            { label: '+30d', value: isoNow(30) },
          ]}
        />
      ) : null}
      {hint ? <p className="m-0 text-[12px] text-ink3">{hint}</p> : null}
    </div>
  );
}

function placeholderFor(field: ResourceField): string {
  switch (field.type) {
    case 'jsonb':
      return '{ }';
    case 'date':
      return 'YYYY-MM-DD';
    case 'uuid':
      return '00000000-0000-0000-0000-000000000000';
    default:
      return '';
  }
}
