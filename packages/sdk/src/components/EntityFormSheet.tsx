import { useCallback, useMemo, useRef, useState, type FormEvent, type RefObject } from 'react';
import {
  DialogTemplateRail,
  FormProgressPill,
  PillChoiceGroup,
  type DialogTemplateItem,
} from '@linearbits/design/ui/DialogStudio';
import {
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  useDialogTabs,
} from '@linearbits/design/ui/DialogStudioTabs';
import { Btn, Field, Hint, Label } from '@linearbits/design/ui/formControls';
import { normalizeUiTone } from '@linearbits/design/ui/tone';
import type { EntityApi, PlatformHost } from '../host';
import type { EntityRecord, EntitySurface } from '../module';
import {
  buildSdkFormSections,
  isSdkFieldFilled,
  summarizeSdkFormSections,
} from './entityFormSections';
import { rowsSpec } from './entityRows';
import { EntityRowsField, type SdkRowInputProps } from './EntityRowsField';
import { buildInitialDraft, parseFieldPayload } from './entityTableHelpers';
import {
  fieldClauseChip,
  fieldQuickFill,
  pillEnumOptions,
  SdkFieldInputInner,
} from './SdkFieldInput';
import { Sheet, SheetCancel } from './Sheet';

export function SdkFieldInput({
  host,
  field,
  value,
  onChange,
  disabled = false,
  'aria-describedby': describedBy,
  'aria-invalid': invalid,
  'aria-required': ariaRequired,
  nested = false,
}: SdkRowInputProps & {
  readonly host: PlatformHost | null;
  readonly nested?: boolean;
}) {
  return (
    <SdkFieldInputInner
      host={host}
      field={field}
      value={value}
      onChange={onChange}
      disabled={disabled}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      aria-required={ariaRequired}
      nested={nested}
    />
  );
}

export function EntityFormSheet<R extends EntityRecord>({
  mode,
  surface,
  record,
  api,
  host,
  restoreFocusTo,
  onClose,
  onSaved,
  onError,
}: {
  readonly mode: 'create' | 'edit';
  readonly surface: EntitySurface;
  readonly record?: R | undefined;
  readonly api: EntityApi<R>;
  readonly host: PlatformHost | null;
  readonly restoreFocusTo?: RefObject<HTMLButtonElement | null> | undefined;
  readonly onClose: () => void;
  readonly onSaved: (record: R, verb: 'created' | 'updated') => void;
  readonly onError: (message: string) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [initial] = useState(() => buildInitialDraft(surface, mode, record));
  const [draft, setDraft] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [activePresetId, setActivePresetId] = useState<string | null>(null);
  const currentStatus = String(
    record?.[surface.statusField ?? 'status'] ?? surface.initialStatus ?? '',
  );
  const RowInput = useCallback(
    (props: SdkRowInputProps) => <SdkFieldInput {...props} host={host} nested />,
    [host],
  );

  const editableFields = useMemo(
    () =>
      surface.fields.filter((field) => {
        if (field.readOnly || field.form === false) return false;
        if (mode === 'edit' && field.form === 'create') return false;
        if (
          mode === 'edit' &&
          field.editableIn?.length &&
          !field.editableIn.includes(currentStatus)
        ) {
          return false;
        }
        return true;
      }),
    [currentStatus, mode, surface.fields],
  );

  const requiredFields = useMemo(
    () => editableFields.filter((field) => field.required && field.type !== 'boolean'),
    [editableFields],
  );
  const missingRequired = useMemo(
    () => requiredFields.filter((field) => !isSdkFieldFilled(field, draft[field.key])),
    [draft, requiredFields],
  );

  const formSections = useMemo(() => buildSdkFormSections(editableFields), [editableFields]);
  const tabbed = formSections.length >= 2;
  const sectionIds = useMemo(
    () => (tabbed ? formSections.map((section) => section.id) : ['all']),
    [formSections, tabbed],
  );
  const tabs = useDialogTabs(sectionIds, {
    resetKey: `${surface.id}:${mode}:${record?.id ?? 'new'}`,
  });
  const activeSection = tabbed
    ? (formSections.find((section) => section.id === tabs.activeTab) ?? formSections[0]!)
    : null;
  const visibleFields = activeSection ? activeSection.fields : editableFields;

  const stepTabItems = useMemo(
    () => (tabbed ? summarizeSdkFormSections(formSections, draft, errors) : []),
    [draft, errors, formSections, tabbed],
  );

  const templatePresets = useMemo<readonly DialogTemplateItem[]>(() => {
    if (mode !== 'create') return [];
    return (surface.presets ?? []).map((preset) => ({
      id: preset.id,
      title: preset.label,
      description: preset.description,
      badge: preset.category,
      badgeTone: 'accent' as const,
      category: preset.category,
    }));
  }, [mode, surface.presets]);

  const applyPreset = (item: DialogTemplateItem) => {
    const preset = (surface.presets ?? []).find((entry) => entry.id === item.id);
    if (!preset) return;
    setActivePresetId(preset.id);
    setDraft((prev) => {
      const next = { ...prev };
      for (const [k, v] of Object.entries(preset.values)) {
        if (typeof v === 'boolean') next[k] = v;
        else if (v !== null && v !== undefined) {
          next[k] = typeof v === 'object' ? JSON.stringify(v, null, 2) : String(v);
        }
      }
      return next;
    });
    setErrors({});
  };

  const focusFieldKey = (key: string) => {
    const container = formRef.current?.querySelector<HTMLElement>(`[data-sdk-field="${key}"]`);
    const target = container?.querySelector<HTMLElement>(
      'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [role="combobox"]',
    );
    target?.focus();
    target?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
  };

  const handleJumpMissing = () => {
    const next = missingRequired[0];
    if (!next) return;
    if (tabbed) {
      const targetSection = formSections.find((section) =>
        section.fields.some((field) => field.key === next.key),
      );
      if (targetSection && targetSection.id !== tabs.activeTab) {
        tabs.setActiveTab(targetSection.id);
        window.requestAnimationFrame(() => focusFieldKey(next.key));
        return;
      }
    }
    focusFieldKey(next.key);
  };

  const submitForm = async () => {
    const { values, errors: fieldErrors } = parseFieldPayload(
      surface.fields,
      draft,
      mode,
      currentStatus,
    );
    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors);
      const firstErrKey = Object.keys(fieldErrors)[0];
      if (tabbed && firstErrKey) {
        const errSection = formSections.find((section) =>
          section.fields.some((field) => field.key === firstErrKey),
        );
        if (errSection && errSection.id !== tabs.activeTab) {
          tabs.setActiveTab(errSection.id);
        }
        window.requestAnimationFrame(() => focusFieldKey(firstErrKey));
      }
      return;
    }
    setSubmitting(true);
    try {
      const saved =
        mode === 'create'
          ? await api.create(values)
          : await api.update(
              String(record?.id ?? ''),
              values,
              typeof record?.['updatedAt'] === 'string' ? record['updatedAt'] : undefined,
            );
      onSaved(saved, mode === 'create' ? 'created' : 'updated');
    } catch (err) {
      onError(err instanceof Error ? err.message : `Failed to save ${surface.noun}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitForm();
  };

  const formId = `entity-form-${surface.id}`;
  const nextSection = tabs.nextTabId
    ? formSections.find((section) => section.id === tabs.nextTabId)
    : undefined;
  const submitText = mode === 'create' ? `Create ${surface.noun}` : 'Save changes';

  return (
    <Sheet
      open
      onClose={onClose}
      dirty={Object.keys(draft).some((key) => draft[key] !== initial[key])}
      busy={submitting}
      restoreFocusTo={restoreFocusTo}
      title={mode === 'create' ? `New ${surface.noun}` : `Edit ${surface.noun}`}
      scrollResetKey={tabbed ? tabs.activeTab : undefined}
      tabs={
        tabbed ? (
          <DialogStepTabs
            idPrefix={formId}
            surface="overlay"
            aria-label={`${surface.noun} form sections`}
            items={stepTabItems}
            value={tabs.activeTab}
            onChange={tabs.setActiveTab}
          />
        ) : undefined
      }
      onSubmitShortcut={() => {
        if (!submitting) formRef.current?.requestSubmit();
      }}
      shortcutHint={tabbed ? null : undefined}
      sideRail={
        templatePresets.length > 0 ? (
          <DialogTemplateRail
            title={`${surface.noun} templates`}
            items={templatePresets}
            activeId={activePresetId}
            onSelect={applyPreset}
          />
        ) : undefined
      }
      sideRailCount={templatePresets.length}
      footer={
        tabbed ? (
          <DialogStepFooter
            stepIndex={tabs.stepIndex}
            stepCount={tabs.stepCount}
            nextStepLabel={nextSection?.label}
            onBack={tabs.goBack}
            onNext={tabs.goNext}
            cancel={<SheetCancel size="sm" />}
            formId={formId}
            submitLabel={submitText}
            submitting={submitting}
            allowEarlySubmit={missingRequired.length === 0}
          />
        ) : (
          <>
            <SheetCancel size="sm" />
            <Btn variant="primary" size="sm" type="submit" form={formId} loading={submitting}>
              {submitText}
            </Btn>
          </>
        )
      }
    >
      <form
        ref={formRef}
        id={formId}
        noValidate
        onSubmit={handleSubmit}
        className="flex flex-col gap-3"
      >
        {requiredFields.length >= 2 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
            <FormProgressPill
              completed={requiredFields.length - missingRequired.length}
              total={requiredFields.length}
              nextLabel={missingRequired[0]?.label}
              onJumpNext={handleJumpMissing}
            />
          </div>
        ) : null}
        <div
          className="flex flex-col gap-3"
          {...(tabbed && activeSection ? dialogTabPanelProps(formId, activeSection.id) : {})}
        >
          {visibleFields.map((field) => {
            const val = draft[field.key];
            const setVal = (next: string | boolean) => {
              setDraft((prev) => ({ ...prev, [field.key]: next }));
              setErrors((prev) => {
                if (!prev[field.key]) return prev;
                const copy = { ...prev };
                delete copy[field.key];
                return copy;
              });
            };

            if (rowsSpec(field)) {
              return (
                <div key={field.key} data-sdk-field={field.key}>
                  <EntityRowsField
                    field={field}
                    value={typeof val === 'string' ? val : '[]'}
                    Input={RowInput}
                    hint={field.hint}
                    error={errors[field.key]}
                    onChange={setVal}
                  />
                </div>
              );
            }

            if (field.type === 'boolean') {
              return (
                <div key={field.key} data-sdk-field={field.key}>
                  <Field hint={field.hint} error={errors[field.key]}>
                    <SdkFieldInput
                      host={host}
                      field={field}
                      value={Boolean(val)}
                      onChange={setVal}
                    />
                  </Field>
                </div>
              );
            }

            if (pillEnumOptions(field, val ?? '')) {
              const labelId = `entity-form-${surface.id}-${field.key}-label`;
              const msgId = `entity-form-${surface.id}-${field.key}-msg`;
              const err = errors[field.key];
              return (
                <div
                  key={field.key}
                  data-sdk-field={field.key}
                  className="shared-field flex min-w-0 flex-col gap-1 wrap-anywhere"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span id={labelId}>
                      <Label className="shared-field__label">
                        {field.label}
                        {field.required ? (
                          <span
                            aria-hidden="true"
                            className="shared-field__required ms-0.5 text-bad"
                          >
                            *
                          </span>
                        ) : null}
                      </Label>
                    </span>
                    {fieldClauseChip(field)}
                  </div>
                  <PillChoiceGroup
                    name={field.key}
                    value={typeof val === 'string' ? val : ''}
                    options={(field.options ?? [])
                      .filter((opt) => opt.selectable !== false || opt.value === val)
                      .map((opt) => ({
                        value: opt.value,
                        label: opt.label,
                        tone: opt.tone ? normalizeUiTone(opt.tone) : undefined,
                      }))}
                    allowEmpty={!field.required}
                    aria-labelledby={labelId}
                    aria-describedby={err || field.hint ? msgId : undefined}
                    aria-invalid={err ? true : undefined}
                    aria-required={field.required ? true : undefined}
                    onChange={setVal}
                  />
                  {err ? (
                    <span
                      id={msgId}
                      role="alert"
                      className="shared-field__error text-[length:var(--node-fs-xs,12px)] font-medium text-bad"
                    >
                      {err}
                    </span>
                  ) : field.hint ? (
                    <Hint id={msgId} className="shared-field__hint">
                      {field.hint}
                    </Hint>
                  ) : null}
                </div>
              );
            }

            return (
              <div key={field.key} data-sdk-field={field.key}>
                <Field
                  label={field.label}
                  afterLabel={fieldClauseChip(field)}
                  required={field.required}
                  hint={field.hint}
                  error={errors[field.key]}
                  quickFill={fieldQuickFill(field, val ?? '', setVal, false)}
                >
                  <SdkFieldInputInner
                    host={host}
                    field={field}
                    value={typeof val === 'string' ? val : ''}
                    onChange={setVal}
                  />
                </Field>
              </div>
            );
          })}
        </div>
      </form>
    </Sheet>
  );
}
