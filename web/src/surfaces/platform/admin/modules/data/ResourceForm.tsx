import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Loader2Icon, SaveIcon, Trash2Icon } from 'lucide-react';
import {
  btnCls,
  dangerCls,
  primaryBtnCls,
  useAdminSaveShortcut,
  useUnsavedChangesWarning,
} from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { DialogShortcutHint } from '@linearbits/design/ui/DialogStudio';
import {
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  useDialogTabs,
} from '@linearbits/design/ui/DialogStudioTabs';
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
import {
  buildResourceFormSections,
  ResourceFieldInput,
  summarizeResourceFormSections,
} from './ResourceFieldInput';

type FormState = Record<string, string | boolean>;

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
  const formId = useId();
  const { toast } = useToast();
  const initialForm = useMemo(() => initialState(meta, initial), [meta, initial]);
  const [state, setState] = useState<FormState>(initialForm);
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealing, setRevealing] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState<string | null>(null);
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

  const sections = useMemo(
    () => (viewOnly ? [] : buildResourceFormSections(meta, editableFields)),
    [editableFields, meta, viewOnly],
  );
  const tabbed = sections.length >= 2;
  const sectionIds = useMemo(
    () => (tabbed ? sections.map((section) => section.id) : ['all']),
    [sections, tabbed],
  );
  const tabs = useDialogTabs(sectionIds, {
    resetKey: `${meta.name}:${editing ? rowKey(meta, initial) : 'new'}`,
  });
  const activeSection = tabbed
    ? (sections.find((section) => section.id === tabs.activeTab) ?? sections[0]!)
    : null;
  const visibleFields = activeSection ? activeSection.fields : editableFields;
  const stepTabItems = useMemo(
    () =>
      tabbed ? summarizeResourceFormSections(sections, state, errorField, editing, meta.pk) : [],
    [editing, errorField, meta.pk, sections, state, tabbed],
  );
  const nextSection = tabs.nextTabId
    ? sections.find((section) => section.id === tabs.nextTabId)
    : undefined;

  const set = (name: string, value: string | boolean) => {
    setState((s) => ({ ...s, [name]: value }));
    if (errorField === name) setErrorField(null);
  };

  const jumpToFieldTab = (fieldName: string) => {
    if (!tabbed) return;
    const match = sections.find((section) => section.fields.some((f) => f.name === fieldName));
    if (match) tabs.setActiveTab(match.id);
  };

  const submit = async () => {
    if (savingRef.current) return;
    setError('');
    setErrorField(null);
    // Required-field validation on create AND edit, so clearing a required field
    // shows an inline error instead of a generic server bounce.
    for (const f of editableFields) {
      if (editing && f.name === meta.pk) continue;
      if (f.required) {
        const v = state[f.name];
        if (v === '' || v === undefined) {
          setError(`${fieldLabel(f.name)} is required`);
          setErrorField(f.name);
          jumpToFieldTab(f.name);
          return;
        }
      }
    }
    let body: Record<string, unknown>;
    let failedField: string | null = null;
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
        failedField = f.name;
        body[f.name] = coerce(f, state[f.name] ?? '');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Invalid input');
      if (failedField) {
        setErrorField(failedField);
        jumpToFieldTab(failedField);
      }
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
        id={formId}
        className="flex min-h-0 flex-1 flex-col"
        aria-label={formLabel}
        aria-busy={saving}
        onSubmit={(event) => {
          event.preventDefault();
          if (!viewOnly) void submit();
        }}
      >
        {tabbed ? (
          <DialogStepTabs
            idPrefix={formId}
            surface="overlay"
            aria-label={`${meta.label} form sections`}
            items={stepTabItems}
            value={tabs.activeTab}
            onChange={tabs.setActiveTab}
          />
        ) : null}

        <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-4">
          {readOnlyContext.length > 0 && (!tabbed || tabs.isFirst) ? (
            <dl
              className="grid gap-2 rounded-xl border border-edge bg-[color:color-mix(in_srgb,var(--surface-2)_40%,transparent)] p-3"
              style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 10rem), 1fr))' }}
            >
              {readOnlyContext.map((f) => (
                <div key={f.name} className="min-w-0">
                  <dt className="text-[12px] font-semibold uppercase tracking-wider text-ink3">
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
                            className="text-[12px] text-accent hover:underline"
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

          {viewOnly ? null : (
            <div
              className="flex flex-col gap-2.5"
              {...(tabbed && activeSection ? dialogTabPanelProps(formId, activeSection.id) : {})}
            >
              {visibleFields.map((f) => {
                const isPk = editing && f.name === meta.pk;
                return (
                  <ResourceFieldInput
                    key={f.name}
                    field={f}
                    value={state[f.name] ?? ''}
                    onChange={(v) => set(f.name, v)}
                    disabled={saving || isPk}
                    isPk={isPk}
                  />
                );
              })}
            </div>
          )}

          {error ? (
            <p role="alert" className="text-xs text-bad">
              {error}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-t border-edge bg-surface-75 px-4 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
          {viewOnly ? (
            <button tabIndex={0} type="button" className={btnCls} onClick={onCancel}>
              Close
            </button>
          ) : tabbed ? (
            <DialogStepFooter
              stepIndex={tabs.stepIndex}
              stepCount={tabs.stepCount}
              nextStepLabel={nextSection?.label}
              onBack={tabs.goBack}
              onNext={tabs.goNext}
              onCancel={onCancel}
              leading={
                <div className="flex items-center gap-2">
                  <DialogShortcutHint keys={['mod', 's']} label="to save" />
                  {editing && meta.canDelete && onRequestDelete ? (
                    <button
                      tabIndex={saving ? -1 : 0}
                      type="button"
                      className={dangerCls}
                      disabled={saving}
                      onClick={onRequestDelete}
                    >
                      <Trash2Icon className="h-3.5 w-3.5" /> Delete
                    </button>
                  ) : null}
                </div>
              }
              formId={formId}
              submitLabel={editing ? 'Save changes' : 'Create'}
              submitDisabled={editing && !dirty}
              submitting={saving}
              allowEarlySubmit={!editing || dirty}
            />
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
