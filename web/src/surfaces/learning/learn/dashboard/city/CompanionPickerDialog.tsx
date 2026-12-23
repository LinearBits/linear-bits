import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { XIcon } from 'lucide-react';
import { useBodyScrollLock } from '@/lib/utils/useBodyScrollLock';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { BIGO_CITY_CAST, BIGO_CITY_CAST_BY_ID } from '@/surfaces/marketing/home/city/bigOCityCast';
import { CharacterAvatarPopover } from '@/components/shared/CharacterAvatarPopover';
import { CityGuideMark } from '@/components/shared/CityGuideMark';
import {
  COMPANION_VOICE_OPTIONS,
  companionLine,
  companionSignature,
  normalizeLearnerName,
  type CompanionId,
  type CompanionSettings,
  type CompanionSignals,
  type CompanionVoice,
} from './learnCompanion';
import './dashboard-companion.css';

const CAST_LAST_INDEX = BIGO_CITY_CAST.length - 1;

function nextIndex(current: number, key: string): number | null {
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
      return current >= CAST_LAST_INDEX ? 0 : current + 1;
    case 'ArrowLeft':
    case 'ArrowUp':
      return current <= 0 ? CAST_LAST_INDEX : current - 1;
    case 'Home':
      return 0;
    case 'End':
      return CAST_LAST_INDEX;
    default:
      return null;
  }
}

/**
 * "Your guide" — the cast picker plus the handful of options that decide how
 * loud the guide is.
 *
 * Edits are drafted inside the dialog and committed on Save, so a learner can
 * try three characters against the live sample line without their dashboard
 * changing under them (and Cancel really cancels). Selection follows the
 * radiogroup pattern: one tab stop, arrows move and choose.
 */
export function CompanionPickerDialog({
  open,
  settings,
  signals,
  onClose,
  onSave,
}: Readonly<{
  open: boolean;
  settings: CompanionSettings;
  signals: CompanionSignals;
  onClose: () => void;
  onSave: (next: CompanionSettings) => void;
}>) {
  const [draft, setDraft] = useState<CompanionSettings>(settings);
  const panelRef = useRef<HTMLDivElement>(null);
  const castRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const nameId = useId();

  // Re-seed from the saved settings on each OPEN, never on a re-render: the
  // dashboard rebuilds this object every minute tick, and depending on it
  // directly would wipe a half-finished draft under the learner's hands.
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  useEffect(() => {
    if (open) setDraft(settingsRef.current);
  }, [open]);

  // Declared before useFocusTrap so this cleanup (which clears `inert`) runs
  // first: restoring focus to a trigger still inside an inert subtree is a
  // no-op. Same ordering contract as MemoryRoomDialogShell.
  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const appRoot = document.getElementById('root');
    const previousAriaHidden = appRoot?.getAttribute('aria-hidden') ?? null;
    const wasInert = appRoot?.hasAttribute('inert') ?? false;
    appRoot?.setAttribute('aria-hidden', 'true');
    appRoot?.setAttribute('inert', '');
    return () => {
      if (previousAriaHidden === null) appRoot?.removeAttribute('aria-hidden');
      else appRoot?.setAttribute('aria-hidden', previousAriaHidden);
      if (!wasInert) appRoot?.removeAttribute('inert');
    };
  }, [open]);
  useBodyScrollLock(open);

  useFocusTrap(open, panelRef, {
    onEscape: onClose,
    initialFocusSelector: '[data-companion-selected="true"]',
  });

  if (!open || typeof document === 'undefined') return null;

  const guide = BIGO_CITY_CAST_BY_ID[draft.guideId];
  const sample = companionLine(draft.guideId, draft.guideVoice, signals);

  const pick = (guideId: CompanionId) => setDraft((current) => ({ ...current, guideId }));

  const onCastKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const index = BIGO_CITY_CAST.findIndex((member) => member.id === draft.guideId);
    const next = nextIndex(index, event.key);
    if (next === null) return;
    event.preventDefault();
    const target = BIGO_CITY_CAST[next]!;
    pick(target.id);
    castRef.current
      ?.querySelector<HTMLButtonElement>(`[data-companion-id="${target.id}"]`)
      ?.focus();
  };

  return createPortal(
    <div
      className="companion-picker__scrim"
      data-testid="companion-picker-scrim"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        className="companion-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descriptionId}
      >
        <header className="companion-picker__chrome">
          <div>
            <p className="companion-picker__eyebrow">BigO City</p>
            <h2 id={titleId}>Choose your guide</h2>
            <p id={descriptionId} className="companion-picker__sub">
              One character walks your prep with you. They only ever say what your numbers say.
            </p>
          </div>
          <button
            tabIndex={0}
            type="button"
            className="companion-picker__close"
            aria-label="Close guide picker"
            onClick={onClose}
          >
            <XIcon aria-hidden="true" />
          </button>
        </header>

        <div className="companion-picker__scroll">
          <div className="companion-picker__body">
            <div
              ref={castRef}
              className="companion-picker__cast"
              role="radiogroup"
              aria-label="BigO City guides"
              onKeyDown={onCastKeyDown}
            >
              {BIGO_CITY_CAST.map((member) => {
                const selected = member.id === draft.guideId;
                return (
                  <CharacterAvatarPopover
                    key={member.id}
                    name={member.name}
                    subtitle={member.title}
                    description={member.description}
                  >
                    <button
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      tabIndex={selected ? 0 : -1}
                      className="companion-choice"
                      data-companion-id={member.id}
                      data-companion-selected={selected ? 'true' : undefined}
                      onClick={() => pick(member.id)}
                    >
                      <CityGuideMark guideId={member.id} size="lg" hint={false} />
                      <b>{member.name}</b>
                      <span>{member.district}</span>
                    </button>
                  </CharacterAvatarPopover>
                );
              })}
            </div>

            <div className="companion-picker__preview">
              <CityGuideMark
                guideId={guide.id}
                size="xl"
                portraitUrl={guide.portrait}
                hint={false}
              />
              <p className="companion-picker__preview-name">
                {guide.name} <span>· {guide.title}</span>
              </p>
              <p className="companion-picker__preview-place">
                {guide.district} · {guide.room.pattern}
              </p>
              <p className="companion-picker__preview-bio">{guide.description}</p>
              <p className="companion-picker__preview-signature">
                “{companionSignature(guide.id)}”
              </p>
              {/* Only the sample is live: the radio announces the guide's own
                  name, so announcing the whole preview would repeat it and
                  read the bio out on every arrow key. */}
              <p
                className="companion-picker__preview-sample"
                aria-live="polite"
                data-empty={sample ? undefined : 'true'}
              >
                {sample ?? 'Quiet: your guide shows their face and says nothing.'}
              </p>
            </div>
          </div>

          <div className="companion-picker__options">
            <fieldset className="companion-picker__field">
              <legend>How much they talk</legend>
              <div className="companion-picker__voices">
                {COMPANION_VOICE_OPTIONS.map((option) => (
                  <label key={option.id} className="companion-picker__voice">
                    <input
                      type="radio"
                      name="companion-voice"
                      value={option.id}
                      checked={draft.guideVoice === option.id}
                      onChange={() =>
                        setDraft((current) => ({
                          ...current,
                          guideVoice: option.id as CompanionVoice,
                        }))
                      }
                    />
                    <b>{option.label}</b>
                    <span>{option.detail}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="companion-picker__field companion-picker__field--stack">
              <label htmlFor={nameId}>What should they call you?</label>
              <input
                id={nameId}
                className="ph-no-capture"
                data-analytics-sensitive="true"
                value={draft.learnerName}
                maxLength={24}
                placeholder="Optional"
                onChange={(event) =>
                  setDraft((current) => ({ ...current, learnerName: event.target.value }))
                }
              />
              <label className="companion-picker__toggle">
                <input
                  type="checkbox"
                  checked={draft.guideChips}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, guideChips: event.target.checked }))
                  }
                />
                Show guide badges beside each step in today’s queue
              </label>
            </div>
          </div>
        </div>

        <footer className="companion-picker__actions">
          <button tabIndex={0} type="button" className="companion-picker__quiet" onClick={onClose}>
            Cancel
          </button>
          <button
            tabIndex={0}
            type="button"
            className="companion-picker__save"
            onClick={() => {
              onSave({ ...draft, learnerName: normalizeLearnerName(draft.learnerName) });
              onClose();
            }}
          >
            Save guide
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
