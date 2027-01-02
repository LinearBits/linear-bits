import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarClockIcon, Building2Icon, XIcon } from 'lucide-react';
import {
  DialogShortcutHint,
  QuickFillChips,
  useDialogSubmitShortcut,
} from '@linearbits/design/ui/DialogStudio';
import { INTERVIEW_COMPANIES } from '@/content/interviewCompanies';
import { track } from '@/lib/analytics/track';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { rovingKeyDown } from '@/lib/utils/rovingFocus';
import {
  getLearningReminderPreferences,
  putLearningReminderPreferences,
} from '@/platform/api/learningRemindersApi';
import { useAuthOptional } from '@/platform/session/authContext';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  WHEN_OPTIONS,
  dailyLoadLabel,
  reminderOptInPreferences,
  type WhenId,
} from '@/surfaces/account/onboarding/onboardingState';
import {
  daysUntilInterview,
  learningProfileWithEdit,
  normalizeLearningProfile,
  type LearningProfile,
} from '@/surfaces/learning/learn/dashboard/learningInsights';
import { saveLearnProfile, useDeviceLearnProfile } from '@/store/persistence/learnProfile';
import { interviewCountdown } from '../dashboard/interviewCountdown';
import { formatInterviewDay, markInterviewSetupSkipped } from './interviewSetup';
import type { InterviewSetupRequest } from '@/store/learn/interviewSetupStore';
import './interview-setup-dialog.css';

const LEVEL_OPTIONS: readonly {
  id: LearningProfile['experienceLevel'];
  label: string;
  sub: string;
}[] = [
  { id: 'early', label: 'L3 · New Grad', sub: 'Core patterns & clean code' },
  { id: 'mid', label: 'L4 · Mid-Level', sub: 'Optimal DSA & trade-offs' },
  { id: 'senior', label: 'L5+ · Senior / Staff', sub: 'Hard follow-ups & design' },
];

function whenForMinutes(minutes: number): WhenId | '' {
  return WHEN_OPTIONS.find((option) => option.dailyMinutes === minutes)?.id ?? '';
}

export function InterviewSetupDialog({
  request,
  onClose,
}: {
  request: InterviewSetupRequest;
  onClose: (skipped: boolean) => void;
}) {
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const auth = useAuthOptional();
  const { canMark } = usePersonalizationAccess();
  const { config: siteConfig, settled: siteConfigSettled } = useSiteConfig();
  const stored = useDeviceLearnProfile();
  const profile = useMemo(() => normalizeLearningProfile(stored.profile), [stored.profile]);
  const signedIn = Boolean(auth?.profile && !auth.isAnonymous);
  const userId = auth?.userId ?? auth?.profile?.id ?? '';
  const remindersAvailable =
    signedIn && siteConfigSettled && siteConfig.learningReminders?.available === true;

  // null = untouched. An untouched field shows (and keeps) the live profile: a
  // dialog opened before the account's profile synced must not save the empty
  // values it first painted over the company and date that landed after.
  const [companyEdit, setCompanyId] = useState<string | null>(null);
  const [dateEdit, setInterviewDate] = useState<string | null>(null);
  const [whenEdit, setWhen] = useState<WhenId | null>(null);
  const [levelEdit, setLevelEdit] = useState<LearningProfile['experienceLevel'] | null>(null);
  const companyId = companyEdit ?? profile.targetCompanyId;
  const interviewDate = dateEdit ?? profile.interviewDate;
  const level = levelEdit ?? profile.experienceLevel;
  const validDate = !interviewDate || formatInterviewDay(interviewDate) !== null;
  const countdown = validDate
    ? interviewCountdown(daysUntilInterview(interviewDate), 'sentence')
    : 'Choose a valid date';
  const when: WhenId | '' = whenEdit ?? whenForMinutes(profile.dailyMinutes);
  const [remind, setRemind] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const skip = () => {
    if (busy) return;
    markInterviewSetupSkipped(userId);
    onClose(true);
  };

  useFocusTrap(true, panelRef, {
    onEscape: skip,
    initialFocusSelector: '.interview-setup-dialog__body select',
  });
  useBodyScrollLock(true);

  useEffect(() => {
    const previous = document.body.dataset.interviewSetupOpen;
    document.body.dataset.interviewSetupOpen = 'true';
    return () => {
      if (previous === undefined) delete document.body.dataset.interviewSetupOpen;
      else document.body.dataset.interviewSetupOpen = previous;
    };
  }, []);

  const save = async (enableReminders = remind) => {
    if (busy || !validDate) return;
    setBusy(true);
    setError(null);
    const load = whenEdit ? WHEN_OPTIONS.find((option) => option.id === whenEdit) : undefined;
    // Only what the learner set here: a stored company this build cannot list
    // reads as "none" in the picker and must not be erased by an untouched picker.
    const edit: Partial<LearningProfile> = {};
    if (companyEdit !== null && companyEdit !== profile.targetCompanyId) {
      edit.targetCompanyId = companyEdit;
    }
    if (dateEdit !== null && dateEdit !== profile.interviewDate) edit.interviewDate = dateEdit;
    if (levelEdit !== null && levelEdit !== profile.experienceLevel) {
      edit.experienceLevel = levelEdit;
    }
    if (load) {
      edit.dailyMinutes = load.dailyMinutes;
      edit.prepWindow = load.id;
    }
    saveLearnProfile(learningProfileWithEdit(stored.profile, edit));
    if (enableReminders && remindersAvailable) {
      let timezone = 'UTC';
      try {
        timezone = Intl.DateTimeFormat().resolvedOptions().timeZone?.trim() || 'UTC';
      } catch {
        // Fall back to UTC when the runtime cannot say.
      }
      try {
        const current = await getLearningReminderPreferences();
        const res = current.ok
          ? await putLearningReminderPreferences(reminderOptInPreferences(current.data, timezone))
          : current;
        if (!res.ok) {
          setError('Could not turn on review reminders.');
          setBusy(false);
          return;
        }
      } catch {
        setError('Could not turn on review reminders.');
        setBusy(false);
        return;
      }
      track('reminder_opt_in', { surface: 'profile' });
    }
    markInterviewSetupSkipped(userId);
    setBusy(false);
    onClose(false);
  };

  const handleSubmitKey = useDialogSubmitShortcut(
    () => {
      if (!busy && validDate) void save();
    },
    { disabled: busy || !validDate },
  );

  return (
    <div className="interview-setup-dialog ph-no-capture" data-analytics-sensitive="true">
      <button
        tabIndex={0}
        type="button"
        className="interview-setup-dialog__backdrop"
        disabled={busy}
        aria-label="Skip interview setup"
        onClick={skip}
      />
      <div
        ref={panelRef}
        className="interview-setup-dialog__panel"
        role="dialog"
        aria-modal="true"
        aria-busy={busy}
        aria-labelledby={titleId}
        onKeyDown={handleSubmitKey}
      >
        <header className="interview-setup-dialog__header">
          <div>
            <span className="interview-setup-dialog__eyebrow">
              <CalendarClockIcon aria-hidden /> Your interview
            </span>
            <h2 id={titleId}>What are you preparing for?</h2>
            <p>
              Today’s queue, Practice, and every other module will follow this company and date.
            </p>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="interview-setup-dialog__close"
            disabled={busy}
            aria-label="Close"
            onClick={skip}
          >
            <XIcon aria-hidden />
          </button>
        </header>

        <div className="interview-setup-dialog__body">
          <label>
            Target company
            <select
              disabled={busy}
              value={companyId}
              onChange={(event) => setCompanyId(event.target.value)}
            >
              <option value="">Not sure yet</option>
              {INTERVIEW_COMPANIES.map((company) => (
                <option key={company.id} value={company.id}>
                  {company.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Interview date
            <input
              type="date"
              disabled={busy}
              aria-invalid={!validDate}
              value={interviewDate}
              onChange={(event) => setInterviewDate(event.target.value)}
            />
          </label>
          <QuickFillChips
            label="Quick interview dates"
            activeValue={interviewDate}
            disabled={busy}
            onPick={(value) => setInterviewDate(value)}
            options={[7, 14, 30, 60].map((days) => {
              const d = new Date();
              d.setDate(d.getDate() + days);
              const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
              return { label: `+${days}d`, value: iso };
            })}
          />
          {interviewDate ? (
            <p className="text-xs text-ink3" role="status">
              {countdown}
            </p>
          ) : null}
          <fieldset className="interview-setup-dialog__minutes">
            <legend>Target level</legend>
            <div
              className="interview-setup-dialog__chips"
              role="radiogroup"
              aria-label="Target interview level"
              onKeyDown={(event) => rovingKeyDown(event, '[role="radio"]')}
            >
              {LEVEL_OPTIONS.map((option) => {
                const selected = level === option.id;
                return (
                  <button
                    tabIndex={selected || (!level && option === LEVEL_OPTIONS[1]) ? 0 : -1}
                    disabled={busy}
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className="interview-setup-dialog__chip"
                    data-selected={selected ? 'true' : undefined}
                    onClick={() => setLevelEdit(option.id)}
                  >
                    <strong>{option.label}</strong>
                    <span>{option.sub}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          <fieldset className="interview-setup-dialog__minutes">
            <legend>Daily minutes</legend>
            <div
              className="interview-setup-dialog__chips"
              role="radiogroup"
              aria-label="Daily minutes"
              onKeyDown={(event) => rovingKeyDown(event, '[role="radio"]')}
            >
              {WHEN_OPTIONS.map((option) => {
                const selected = when === option.id;
                return (
                  <button
                    tabIndex={selected || (!when && option === WHEN_OPTIONS[0]) ? 0 : -1}
                    disabled={busy}
                    key={option.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    className="interview-setup-dialog__chip"
                    data-selected={selected ? 'true' : undefined}
                    onClick={() => setWhen(option.id)}
                  >
                    <strong>{option.title}</strong>
                    <span>{dailyLoadLabel(option)}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
          {remindersAvailable ? (
            <label className="interview-setup-dialog__remind">
              <input
                type="checkbox"
                disabled={busy}
                checked={remind}
                onChange={(event) => setRemind(event.target.checked)}
              />
              Email me when a review is due
            </label>
          ) : null}
          {canMark ? (
            <p className="interview-setup-dialog__sync">Synced to your account.</p>
          ) : (
            <p className="interview-setup-dialog__sync">Saved on this device.</p>
          )}
          {error ? (
            <div>
              <p className="interview-setup-dialog__error" role="alert">
                {error}
              </p>
              <button
                tabIndex={busy ? -1 : 0}
                type="button"
                className="text-xs text-accent"
                disabled={busy}
                onClick={() => void save(false)}
              >
                Continue without reminders
              </button>
            </div>
          ) : null}
        </div>

        <footer className="interview-setup-dialog__foot">
          <DialogShortcutHint label="to save" className="me-auto" />
          <button
            tabIndex={0}
            type="button"
            className="interview-setup-dialog__skip"
            disabled={busy}
            onClick={skip}
          >
            Skip for now
          </button>
          <button
            tabIndex={busy || !validDate ? -1 : 0}
            type="button"
            className="interview-setup-dialog__save"
            disabled={busy || !validDate}
            onClick={() => void save()}
          >
            <Building2Icon aria-hidden />
            {busy
              ? 'Saving…'
              : request.source === 'chip' ||
                  request.source === 'dashboard' ||
                  request.source === 'plans'
                ? 'Save interview target'
                : 'Use this interview'}
          </button>
        </footer>
      </div>
    </div>
  );
}
