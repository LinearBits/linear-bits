/** Name a console profile and choose what applying it sets. */
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { RefreshCwIcon } from 'lucide-react';
import { cn } from '@linearbits/design/ui/cn';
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
  const [draft, setDraft] = useState(profile);
  const [parts, setParts] = useState<readonly ProfilePart[]>(profile.parts ?? PROFILE_PARTS);
  const [nameError, setNameError] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rubric = useRubricTemplate(draft.config.rubricTemplateId);
  const { all: rubrics } = useRubricTemplates();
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
      document.getElementById(`${titleId}-name`)?.focus();
      return;
    }
    if (parts.length === 0) {
      setError('Choose at least one thing for this profile to set.');
      return;
    }
    if (parts.includes('plan') && draft.focus.length === 0) {
      setError('Choose at least one focus area.');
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
    <SectionedDialog open onClose={onClose} labelledBy={titleId} closeOnBackdrop={false}>
      <DialogHeader
        id={titleId}
        title={isNew ? 'Save this setup' : 'Edit profile'}
        description="Applying a profile changes only what is checked here."
        onClose={onClose}
      />
      <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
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
            </select>,
          )}
          {part(
            'plan',
            'Length and focus',
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <select
                value={draft.durationMinutes}
                aria-label="Length"
                onChange={(event) =>
                  setDraft((prev) => ({ ...prev, durationMinutes: Number(event.target.value) }))
                }
                className={cn(INPUT_CLS, 'w-auto')}
              >
                {durations.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {minutes} minutes
                  </option>
                ))}
              </select>
              {FOCUS.map((item) => (
                <label
                  key={item.id}
                  className="flex min-h-6 items-center gap-1.5 text-[13px] text-ink pointer-coarse:min-h-11"
                >
                  <input
                    type="checkbox"
                    className="accent-accent"
                    checked={draft.focus.includes(item.id)}
                    onChange={(event) =>
                      setDraft((prev) => ({
                        ...prev,
                        focus: FOCUS.map((other) => other.id).filter((other) =>
                          other === item.id ? event.target.checked : prev.focus.includes(other),
                        ),
                      }))
                    }
                  />
                  {item.label}
                </label>
              ))}
            </div>,
          )}
          {isNew ? null : (
            <Btn
              className="self-start"
              icon={<RefreshCwIcon aria-hidden="true" className="size-3.5" />}
              onClick={() => setDraft((prev) => ({ ...prev, ...captureCurrent() }))}
            >
              Replace with the current setup
            </Btn>
          )}
          {error ? (
            <p role="alert" className="m-0 text-[12px] font-medium text-bad">
              {error}
            </p>
          ) : null}
        </div>
        <DialogFooter>
          <Btn onClick={onClose}>Cancel</Btn>
          <Btn type="submit" variant="primary">
            Save profile
          </Btn>
        </DialogFooter>
      </form>
    </SectionedDialog>
  );
}
