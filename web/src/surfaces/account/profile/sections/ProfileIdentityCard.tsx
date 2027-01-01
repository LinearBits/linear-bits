import { useEffect, useRef, useState } from 'react';
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronRightIcon,
  Loader2Icon,
  PencilIcon,
  ShieldIcon,
  SparklesIcon,
  TrendingUpIcon,
  XIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { resolveAdminRole } from '@linearbits/shared';
import { Meter } from '@linearbits/design/components';
import { focusRing } from '@linearbits/design/ui/typography';
import { cn } from '@/lib/utils/cn';
import { isImeComposing } from '@/lib/utils/keyboard';
import { serverLevelProgress } from '@/lib/progression/serverLevelProgress';
import { useAuth } from '@/platform/session/authContext';
import { chromeText } from '@/shell/chromeUi';
import { ProfileCharacterAvatar } from '@/shell/ProfileCharacterAvatar';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';
import { type ActiveProductMode } from '@/lib/navigation/productMode';
import { IconChip, type ProfileHue } from '@/components/shared/profileUi';
import { formatMemberSince } from './profileSectionsConfig';

export function ProfileIdentityCard({
  onOpenToolkit,
  readOnly,
  mode = 'learn',
}: {
  readonly onOpenToolkit: () => void;
  readonly readOnly: boolean;
  readonly mode?: ActiveProductMode;
}) {
  const { profile, updateMyProfile } = useAuth();
  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const editNameTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreEditFocusRef = useRef(false);

  useEffect(() => {
    if (editing || !restoreEditFocusRef.current) return;
    restoreEditFocusRef.current = false;
    editNameTriggerRef.current?.focus();
  }, [editing]);

  if (!profile) return null;

  const staffRole = resolveAdminRole(profile);
  const memberSince = formatMemberSince(profile.created_at);
  const totalXp = Math.max(0, Math.round(Number.isFinite(profile.xp) ? profile.xp : 0));
  const currentLevel = Math.max(1, Math.round(Number.isFinite(profile.level) ? profile.level : 1));
  const { into: xpIntoLevel, span: xpLevelSpan } = serverLevelProgress(totalXp, currentLevel);
  const xpToNextLevel = xpLevelSpan - xpIntoLevel;

  const closeNameEditor = () => {
    setIdentityError(null);
    restoreEditFocusRef.current = true;
    setEditing(false);
  };

  const startEdit = () => {
    if (readOnly) return;
    setIdentityError(null);
    setNameDraft(profile.display_name);
    setEditing(true);
  };

  const saveName = async () => {
    if (readOnly || savingName) return;
    const next = nameDraft.trim();
    if (!next) {
      setIdentityError('Display name cannot be empty.');
      return;
    }
    if (next === profile.display_name) {
      closeNameEditor();
      return;
    }
    setSavingName(true);
    setIdentityError(null);
    try {
      const result = await updateMyProfile({ display_name: next });
      if (result.error) {
        setIdentityError('Could not update your display name. Try again, or try a different name.');
        return;
      }
      closeNameEditor();
    } catch {
      setIdentityError('Could not update your display name — check your connection and try again.');
    } finally {
      setSavingName(false);
    }
  };

  const showLearnStats = mode === 'learn';
  const stats: { label: string; value: string; icon: LucideIcon; hue: ProfileHue }[] =
    showLearnStats
      ? [
          { label: 'Level', value: String(currentLevel), icon: TrendingUpIcon, hue: 'teal' },
          { label: 'Total XP', value: totalXp.toLocaleString(), icon: SparklesIcon, hue: 'amber' },
          ...(memberSince
            ? [
                {
                  label: 'Member since',
                  value: memberSince,
                  icon: CalendarDaysIcon,
                  hue: 'sky',
                } as const,
              ]
            : []),
        ]
      : memberSince
        ? [
            {
              label: 'Member since',
              value: memberSince,
              icon: CalendarDaysIcon,
              hue: 'sky',
            } as const,
          ]
        : [];
  const eyebrowLabel =
    mode === 'erp' ? 'ERP account' : mode === 'jobs' ? 'Jobs profile' : 'Learning profile';

  return (
    <div className="grid min-w-0 gap-4 @4xl/profile-stage:grid-cols-3">
      <section
        className={cn(
          'profile-identity pf-card min-w-0',
          showLearnStats ? '@4xl/profile-stage:col-span-2' : '@4xl/profile-stage:col-span-3',
        )}
        aria-label="Account overview"
        aria-busy={savingName}
        {...tourAnchor(TOUR_ANCHORS.profileIdentity)}
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="relative shrink-0">
            <ProfileCharacterAvatar
              seed={profile.avatar_seed}
              name={profile.display_name}
              size={80}
              ring="color-mix(in srgb, var(--ph, var(--accent)) 55%, transparent)"
              editable={!readOnly}
            />
          </div>

          <div className="min-w-[min(14rem,100%)] flex-1">
            <p className="pf-eyebrow heading-meta text-foreground-lighter">{eyebrowLabel}</p>
            {editing ? (
              <div className="mt-1.5 flex max-w-md items-center gap-2">
                <input
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !isImeComposing(e)) void saveName();
                    if (e.key === 'Escape') closeNameEditor();
                  }}
                  autoFocus
                  maxLength={60}
                  disabled={readOnly}
                  aria-label="Display name"
                  className="pf-input min-w-0 flex-1 border-border-control bg-field !text-base font-semibold"
                />
                <button
                  tabIndex={savingName || readOnly ? -1 : 0}
                  type="button"
                  onClick={() => void saveName()}
                  disabled={savingName || readOnly}
                  className={cn(
                    'grid h-10 w-10 shrink-0 place-items-center rounded-[var(--pf-radius-ctl)] border border-border-brand bg-primary-solid text-primary-solid-foreground shadow-theme-sm transition hover:bg-primary-solid-hover disabled:opacity-50',
                    focusRing,
                  )}
                  aria-label="Save name"
                >
                  {savingName ? (
                    <Loader2Icon className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckIcon className="h-4 w-4" />
                  )}
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={closeNameEditor}
                  className={cn(
                    'grid h-10 w-10 shrink-0 place-items-center rounded-[var(--pf-radius-ctl)] border border-border-control bg-control text-foreground-light transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink',
                    focusRing,
                  )}
                  aria-label="Cancel"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 text-xl font-semibold tracking-tight text-ink [overflow-wrap:anywhere]">
                  {profile.display_name}
                </h2>
                <button
                  tabIndex={readOnly ? -1 : 0}
                  ref={editNameTriggerRef}
                  type="button"
                  onClick={startEdit}
                  disabled={readOnly}
                  aria-label="Edit display name"
                  className={cn(
                    'grid h-11 w-11 place-items-center rounded-md border border-border-control bg-control text-foreground-lighter transition hover:border-border-control-hover hover:text-ink disabled:opacity-50 sm:h-7 sm:w-7 pointer-coarse:h-11 pointer-coarse:w-11',
                    focusRing,
                  )}
                >
                  <PencilIcon className="h-3.5 w-3.5" />
                </button>
                {staffRole ? (
                  <span aria-label={`Staff role: ${staffRole}`} className="pf-pill capitalize">
                    <ShieldIcon className="h-3 w-3" /> {staffRole}
                  </span>
                ) : null}
                {readOnly ? (
                  <span className="pf-pill" data-tone="muted">
                    <ShieldIcon className="h-3 w-3" /> Read-only view
                  </span>
                ) : null}
              </div>
            )}

            {profile.email ? (
              <p className={cn('mt-1 text-ink3 [overflow-wrap:anywhere]', chromeText.sm)}>
                {profile.email}
              </p>
            ) : null}
            {identityError ? (
              <p role="alert" className="mt-2 text-xs leading-relaxed text-bad">
                {identityError}
              </p>
            ) : null}
          </div>
        </div>

        {stats.length > 0 ? (
          <dl className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(min(8rem,100%),1fr))] gap-2">
            {stats.map((stat) => (
              <div className="pf-stat" data-hue={stat.hue} key={stat.label}>
                <dt>
                  <IconChip icon={stat.icon} size="xs" />
                  {stat.label}
                </dt>
                <dd>{stat.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </section>

      {showLearnStats ? (
        <aside
          aria-label="Learning momentum"
          className="pf-card flex min-w-0 flex-col"
          {...tourAnchor(TOUR_ANCHORS.profileMomentum)}
        >
          <div className="pf-card__head">
            <IconChip icon={ZapIcon} solid />
            <div className="min-w-0 flex-1">
              <p className="pf-card__title">Learning momentum</p>
              <p className="pf-card__desc">
                Walk a room, then write it back. Reviews earn the next level.
              </p>
            </div>
          </div>
          <p className="mt-4 text-lg font-semibold leading-snug tracking-tight tabular-nums text-ink">
            {xpToNextLevel} XP to Level {currentLevel + 1}
          </p>
          <div className="mb-4 mt-3">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-xs font-medium tabular-nums text-ink3">
              <span>{xpIntoLevel} earned</span>
              <span>{xpLevelSpan} XP</span>
            </div>
            <Meter
              value={xpIntoLevel}
              max={xpLevelSpan}
              tone="good"
              height={8}
              label={`${xpIntoLevel} of ${xpLevelSpan} XP toward Level ${currentLevel + 1}`}
            />
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={onOpenToolkit}
            className={cn(
              'mt-auto flex w-full items-center justify-center gap-1.5 rounded-[var(--pf-radius-ctl)] border border-border-brand bg-primary-solid px-3 py-2.5 text-sm font-semibold text-primary-solid-foreground shadow-theme-sm transition-colors duration-150 hover:bg-primary-solid-hover active:scale-[0.98] touch-manipulation',
              focusRing,
            )}
          >
            Continue practicing
            <ChevronRightIcon className="h-3.5 w-3.5" aria-hidden />
          </button>
        </aside>
      ) : null}
    </div>
  );
}
