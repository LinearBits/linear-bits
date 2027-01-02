/** Name a console profile and choose what applying it sets. */
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
import {
  DialogShortcutHint,
  DialogStepFooter,
  DialogStepTabs,
  dialogTabPanelProps,
  MultiPillChoiceGroup,
  PillChoiceGroup,
  useDialogTabs,
  type DialogStepTabItem,
} from '@linearbits/design/ui/DialogStudio';
import { Btn, Field, INPUT_CLS, TextInput } from '@linearbits/design/ui/formControls';
import { DialogFooter, DialogHeader, SectionedDialog } from '@linearbits/design/ui/SectionedDialog';
import { RADIUS_SHELL } from '@linearbits/design/ui/typography';
import type { InterviewFocus } from '@/lib/interview/interviewLaunch';
import { PREP_DURATIONS } from '@/store/interview/prepDraftStore';
import { FEATURE_CATALOG } from './consoleConfig';
import { PROFILE_PARTS, type ConsoleTemplate, type ProfilePart } from './consoleTemplates';
import { useRubricTemplate, useRubricTemplates } from './logic/rubricLibrary';
import { useLayeredEscape } from './overlays';

const FOCUS: readonly { id: InterviewFocus; label: string }[] = [
  { id: 'coding', label: 'Coding' },
  { id: 'system-design', label: 'System design' },
  { id: 'behavioral', label: 'Behavioral' },
];

export type ProfileDraft = Omit<ConsoleTemplate, 'builtin'>;

export function ProfileEditorDialog({
  profile,
  isNew,
  captureCurrent,
  onSave,
  onClose,
}: {
  readonly profile: ProfileDraft;
  readonly isNew: boolean;
  /** The console as it is set up now. */
  readonly captureCurrent: () => Pick<
    ProfileDraft,
    'layout' | 'config' | 'durationMinutes' | 'focus'
  >;
  /** Throw an `Error` to keep the dialog open and show why. */
  readonly onSave: (profile: ProfileDraft) => void;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const selectTab = (next: 'details' | 'config') => {
    tabs.setActiveTab(next);
    if (bodyRef.current) bodyRef.current.scrollTop = 0;
  };
  const [draft, setDraft] = useState(profile);
  const [parts, setParts] = useState<readonly ProfilePart[]>(profile.parts ?? PROFILE_PARTS);
  const [nameError, setNameError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rubric = useRubricTemplate(draft.config.rubricTemplateId);
  const { all: rubrics } = useRubricTemplates();
  const tabIds = useMemo(() => ['details', 'config'] as const, []);
  const tabs = useDialogTabs(tabIds, { resetKey: `${isNew}:${profile.id}` });
  useLayeredEscape(true, onClose);

  const featuresOn = FEATURE_CATALOG.filter((item) => draft.config.features[item.key]).length;
  const durations = PREP_DURATIONS.some((minutes) => minutes === draft.durationMinutes)
    ? PREP_DURATIONS
    : [...PREP_DURATIONS, draft.durationMinutes];
  const togglePart = (part: ProfilePart, on: boolean) => {
    setError(null);
    setParts((prev) => PROFILE_PARTS.filter((item) => (item === part ? on : prev.includes(item))));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!draft.name.trim()) {
      setNameError(true);
      tabs.setActiveTab('details');
      requestAnimationFrame(() => document.getElementById(`${titleId}-name`)?.focus());
      return;
    }
    if (parts.length === 0) {
      setError('Choose at least one thing for this profile to set.');
      tabs.setActiveTab('config');
      return;
    }
    if (parts.includes('plan') && draft.focus.length === 0) {
      setError('Choose at least one focus area.');
      tabs.setActiveTab('config');
      return;
    }
    try {
      const { parts: _all, ...rest } = draft;
      onSave({
        ...rest,
        name: draft.name.trim(),
        description: draft.description?.trim() || undefined,
        ...(parts.length < PROFILE_PARTS.length ? { parts: [...parts] } : {}),
      });
      onClose();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The profile could not be saved.');
    }
  };

  const configReady = parts.length > 0 && (!parts.includes('plan') || draft.focus.length > 0);
  const stepTabItems: readonly DialogStepTabItem<'details' | 'config'>[] = [
    {
      id: 'details',
      label: 'Details',
      description: nameError ? '1 error' : draft.name.trim() ? 'Ready' : 'Name required',
      status: nameError ? 'error' : draft.name.trim() ? 'complete' : 'pending',
    },
    {
      id: 'config',
      label: 'Configuration',
      description: error ? '1 error' : `${parts.length} of ${PROFILE_PARTS.length} sections`,
      status: error ? 'error' : configReady ? 'complete' : 'pending',
    },
  ];

  const part = (id: ProfilePart, label: string, children: ReactNode) => (
    <fieldset
      className={cn(RADIUS_SHELL, 'm-0 flex min-w-0 flex-col gap-2 border border-edge p-3')}
    >
      <legend className="sr-only">{label}</legend>
      <label className="flex min-h-6 items-center gap-2 text-[13px] font-medium text-ink pointer-coarse:min-h-11">
        <input
          type="checkbox"
          className="accent-accent"
          checked={parts.includes(id)}
          onChange={(event) => togglePart(id, event.target.checked)}
        />
        {label}
      </label>
      {parts.includes(id) ? children : null}
    </fieldset>
  );

  return (
    <SectionedDialog
      open
      onClose={onClose}
      labelledBy={titleId}
      closeOnBackdrop={false}
      onSubmitShortcut={() => formRef.current?.requestSubmit()}
    >
      <DialogHeader
        id={titleId}
        title={isNew ? 'Save this setup' : 'Edit profile'}
        description="Applying a profile changes only what is checked here."
        onClose={onClose}
      />
      <DialogStepTabs
        idPrefix={titleId}
        aria-label="Profile sections"
        items={stepTabItems}
        value={tabs.activeTab}
        onChange={selectTab}
      />
      <form
        ref={formRef}
        id={`${titleId}-form`}
        onSubmit={submit}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div ref={bodyRef} className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          {tabs.activeTab === 'details' ? (
            <div className="flex flex-col gap-3" {...dialogTabPanelProps(titleId, 'details')}>
              <Field label="Name" required {...(nameError ? { error: 'Name the profile' } : {})}>
                <TextInput
                  id={`${titleId}-name`}
                  value={draft.name}
                  maxLength={80}
                  placeholder="Platform team, round two"
                  onChange={(event) => {
                    setDraft((prev) => ({ ...prev, name: event.target.value }));
                    setNameError(false);
                  }}
                />
              </Field>
              <Field label="When to use it">
                <TextInput
                  value={draft.description ?? ''}
                  maxLength={160}
                  placeholder="Senior backend candidates, after the phone screen"
                  onChange={(event) =>
                    setDraft((prev) => ({ ...prev, description: event.target.value }))
                  }
                />
              </Field>
              {isNew ? null : (
                <Btn
                  className="self-start"
                  icon={<RefreshCwIcon aria-hidden="true" className="size-3.5" />}
                  onClick={() => setDraft((prev) => ({ ...prev, ...captureCurrent() }))}
                >
                  Replace with the current setup
                </Btn>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-3" {...dialogTabPanelProps(titleId, 'config')}>
              {part(
                'features',
                'Console features',
                <p className="m-0 text-[12px] text-ink2">
                  {featuresOn} of {FEATURE_CATALOG.length} features on.
                </p>,
              )}
              {part(
                'scorecard',
                'Scorecard',
                rubrics.length <= 5 ? (
                  <PillChoiceGroup
                    aria-label="Scorecard template"
                    value={rubric.id}
                    onChange={(id) =>
                      setDraft((prev) => ({
                        ...prev,
                        config: { ...prev.config, rubricTemplateId: id },
                      }))
                    }
                    options={rubrics.map((item) => ({ value: item.id, label: item.label }))}
                  />
                ) : (
                  <select
                    value={rubric.id}
                    aria-label="Scorecard template"
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        config: { ...prev.config, rubricTemplateId: event.target.value },
                      }))
                    }
                    className={INPUT_CLS}
                  >
                    {rubrics.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                ),
              )}
              {part(
                'plan',
                'Length and focus',
                <div className="flex flex-col gap-2.5">
                  <PillChoiceGroup
                    aria-label="Length"
                    value={String(draft.durationMinutes)}
                    onChange={(val) =>
                      setDraft((prev) => ({ ...prev, durationMinutes: Number(val) }))
                    }
                    options={durations.map((minutes) => ({
                      value: String(minutes),
                      label: `${minutes}m`,
                    }))}
                  />
                  <MultiPillChoiceGroup
                    aria-label="Focus areas"
                    values={draft.focus}
                    onChange={(next) => setDraft((prev) => ({ ...prev, focus: next }))}
                    options={FOCUS.map((item) => ({ value: item.id, label: item.label }))}
                  />
                </div>,
              )}
            </div>
          )}
          {error ? (
            <p role="alert" className="m-0 text-[12px] font-medium text-bad">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <DialogStepFooter
            stepIndex={tabs.stepIndex}
            stepCount={tabs.stepCount}
            nextStepLabel={tabs.nextTabId === 'config' ? 'Configuration' : undefined}
            onBack={() => selectTab('details')}
            onNext={() => selectTab('config')}
            onCancel={onClose}
            leading={<DialogShortcutHint />}
            formId={`${titleId}-form`}
            submitLabel="Save profile"
            allowEarlySubmit={Boolean(draft.name.trim()) && configReady}
          />
        </DialogFooter>
      </form>
    </SectionedDialog>
  );
}
