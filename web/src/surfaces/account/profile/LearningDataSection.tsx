import { useRef, useState, type KeyboardEvent } from 'react';
import {
  AlertTriangleIcon,
  BookmarkIcon,
  CheckIcon,
  CloudIcon,
  CloudOffIcon,
  HardDriveIcon,
  Loader2Icon,
  SparklesIcon,
  type LucideIcon,
} from 'lucide-react';
import { usePersonalizationAccess } from '@/hooks/usePersonalizationAccess';
import {
  useLearningStorage,
  type LearningStorageState,
} from '@/surfaces/account/profile/useLearningStorage';
import type { LearningStorageMode } from '@/store/user-prefs/learningStoragePrefs';
import { CardHeader, IconChip } from '@/components/shared/profileUi';
import './learning-data.css';

const PRO_LEDE =
  'Pro saves your progress, notes, scratch pads, drafts, plans, and review history to your account and syncs them on every device you sign in on.';

/** What follows the account/device choice. Kept in learner words, not store names. */
const FOLLOWS_CHOICE = [
  'Practice progress, streaks, and XP',
  'Review schedule and mistakes journal',
  'Notes and code drafts',
  'Scratch pads and run history',
  'Practice plans',
  'Memory rooms, scenes, and drills',
  'Type-along records, per-problem bests, and game progress',
  'Study defaults: layouts, language, deck and book settings',
] as const;

const ALWAYS_ACCOUNT = [
  'Bookmarks and tags, on every plan',
  'Your profile and notification settings',
  'Jobs searches, applications, and résumés',
] as const;

interface StatusCopy {
  tone: 'account' | 'device' | 'error';
  icon: LucideIcon;
  title: string;
  body: string;
}

function statusCopy(state: LearningStorageState): StatusCopy | null {
  switch (state.where) {
    case 'pending':
      return null;
    case 'guest':
      return {
        tone: 'device',
        icon: HardDriveIcon,
        title: 'Saved in this browser',
        body: 'Your learning stays on this device. Sign in, then go Pro to keep it in your account.',
      };
    case 'device':
      return state.reason === 'chosen'
        ? {
            tone: 'device',
            icon: HardDriveIcon,
            title: 'Kept on this device',
            body: 'You chose to keep learning in this browser. Your account keeps what it already had, and nothing new is sent to it.',
          }
        : {
            tone: 'device',
            icon: HardDriveIcon,
            title: 'Saved in this browser',
            body: 'Free accounts keep learning on this device. Clearing this browser or switching devices starts fresh.',
          };
    case 'account':
      if (state.health === 'error') {
        return {
          tone: 'error',
          icon: AlertTriangleIcon,
          title: 'Some changes could not be saved',
          body: 'Your work is safe in this browser. Reload to try saving it to your account again.',
        };
      }
      if (state.health === 'signed-out') {
        return {
          tone: 'error',
          icon: CloudOffIcon,
          title: 'Sign in again to keep saving',
          body: 'Your session ended. Your recent work is held in this browser until you sign back in.',
        };
      }
      return {
        tone: 'account',
        icon: state.health === 'pending' ? Loader2Icon : CloudIcon,
        title: 'Saved to your account',
        body:
          state.health === 'pending'
            ? 'Saving your latest changes…'
            : 'Synced on every device you sign in on, and kept if this browser is cleared.',
      };
  }
}

const OPTIONS: readonly { mode: LearningStorageMode; title: string; body: string }[] = [
  {
    mode: 'account',
    title: 'Your account',
    body: 'Syncs on every device and survives a cleared browser.',
  },
  {
    mode: 'device',
    title: 'This device only',
    body: 'Stays in this browser. Nothing new is sent to your account.',
  },
];

export function LearningDataSection() {
  const storage = useLearningStorage();
  const access = usePersonalizationAccess({
    source: 'profile-learning-data',
    title: 'Save your learning to your account',
    lede: PRO_LEDE,
  });
  const [announce, setAnnounce] = useState('');
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const status = statusCopy(storage);
  const selected: LearningStorageMode = storage.where === 'account' ? 'account' : 'device';
  const isPro = storage.canSaveToAccount;
  const focusIndex = Math.max(
    0,
    OPTIONS.findIndex((option) => option.mode === selected && storage.where !== 'pending'),
  );

  const choose = (mode: LearningStorageMode) => {
    if (storage.readOnly) return;
    if (mode === 'account' && !isPro) {
      access.requireAccount();
      return;
    }
    if (!isPro || mode === storage.mode) return;
    storage.setMode(mode);
    setAnnounce(
      mode === 'account'
        ? 'Saving to your account. Work kept on this device is merging in now.'
        : 'Keeping learning on this device. Your account keeps what it already has.',
    );
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !back) return;
    event.preventDefault();
    const next = (index + (forward ? 1 : OPTIONS.length - 1)) % OPTIONS.length;
    optionRefs.current[next]?.focus();
    const option = OPTIONS[next];
    // Moving onto the locked account option must not open a dialog uninvited.
    if (option && (isPro || option.mode === 'device')) choose(option.mode);
  };

  const StatusIcon = status?.icon;

  return (
    <div className="profile-app min-w-0 space-y-4 [overflow-wrap:anywhere]" data-hue="teal">
      <section
        className="pf-card"
        aria-labelledby="learning-data-title"
        aria-busy={storage.where === 'pending'}
      >
        <CardHeader
          icon={selected === 'account' ? CloudIcon : HardDriveIcon}
          title="Where your learning is saved"
          titleId="learning-data-title"
          description="Choose where progress, notes, drafts, plans, and review history live."
        />

        <div className="mt-4 space-y-4">
          {status && StatusIcon ? (
            <div className="pf-store-status" data-tone={status.tone} role="status">
              <StatusIcon
                className={
                  StatusIcon === Loader2Icon
                    ? 'mt-0.5 h-4 w-4 shrink-0 animate-spin text-ink2'
                    : 'mt-0.5 h-4 w-4 shrink-0 text-ink2'
                }
                aria-hidden
              />
              <div className="min-w-0">
                <p className="pf-store-status__title">{status.title}</p>
                <p className="pf-store-status__body">{status.body}</p>
              </div>
            </div>
          ) : (
            <div className="pf-store-status" role="status">
              <Loader2Icon className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-ink2" aria-hidden />
              <p className="pf-store-status__body">Checking where your learning is saved…</p>
            </div>
          )}

          <div
            className="pf-store-options"
            role="radiogroup"
            aria-labelledby="learning-data-title"
            aria-disabled={storage.readOnly || storage.where === 'pending' || undefined}
          >
            {OPTIONS.map((option, index) => {
              const checked = selected === option.mode && storage.where !== 'pending';
              const locked = option.mode === 'account' && !isPro;
              const disabled = storage.readOnly || storage.where === 'pending';
              return (
                <button
                  key={option.mode}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="radio"
                  aria-checked={checked}
                  aria-disabled={disabled || undefined}
                  tabIndex={index === focusIndex ? 0 : -1}
                  className="pf-store-option"
                  data-store-option={option.mode}
                  onClick={() => {
                    if (!disabled) choose(option.mode);
                  }}
                  onKeyDown={(event) => onKeyDown(event, index)}
                >
                  <span className="pf-store-option__head">
                    <span className="pf-store-option__dot" aria-hidden />
                    {option.mode === 'account' ? (
                      <CloudIcon className="h-4 w-4 text-ink2" aria-hidden />
                    ) : (
                      <HardDriveIcon className="h-4 w-4 text-ink2" aria-hidden />
                    )}
                    {option.title}
                    {locked ? <span className="pf-pill ml-auto">Pro</span> : null}
                  </span>
                  <span className="pf-store-option__body">
                    {locked
                      ? access.needsSignIn
                        ? 'Sign in and go Pro to sync on every device.'
                        : 'Go Pro to sync on every device and survive a cleared browser.'
                      : option.body}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="sr-only" role="status" aria-live="polite">
            {announce}
          </p>

          {!isPro && storage.where !== 'pending' ? (
            <div className="pf-inset flex flex-wrap items-center gap-3">
              <IconChip icon={SparklesIcon} size="sm" solid />
              <p className="min-w-0 flex-1 text-xs leading-snug text-ink2">{PRO_LEDE}</p>
              <button
                tabIndex={storage.readOnly ? -1 : 0}
                type="button"
                className="pf-solid-btn"
                disabled={storage.readOnly}
                onClick={() => access.requireAccount()}
              >
                <CloudIcon className="h-3.5 w-3.5" aria-hidden />
                {access.needsSignIn ? 'Sign in to save' : 'Save it with Pro'}
              </button>
            </div>
          ) : null}
        </div>
      </section>

      <section className="pf-card" aria-labelledby="learning-data-scope-title">
        <CardHeader
          icon={BookmarkIcon}
          title="What this covers"
          titleId="learning-data-scope-title"
          description="Signing out sets this browser's copy aside for you; it comes back when you sign in here again."
        />
        <div className="mt-3 grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))]">
          <div>
            <p className="pf-subhead">Follows your choice</p>
            <ul className="pf-store-list">
              {FOLLOWS_CHOICE.map((line) => (
                <li key={line}>
                  <CheckIcon aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="pf-subhead">Always with your account</p>
            <ul className="pf-store-list">
              {ALWAYS_ACCOUNT.map((line) => (
                <li key={line}>
                  <CloudIcon aria-hidden />
                  {line}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
