import { DownloadIcon, RotateCcwIcon, UploadIcon, UserRoundIcon } from 'lucide-react';
import { memo, useCallback, useRef, useState } from 'react';
import { CheckIcon, MonitorIcon, MoonIcon, SunIcon, Volume2Icon, VolumeXIcon } from 'lucide-react';
import { buildAppUrl } from '@/lib/navigation/appRoute';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { setDojoMuted, useDojoMuted } from '@/store/dojo/dojoAudio';
import { applyImportedProgress, exportProgress } from '@/store/dojo/dojoProgressExport';
import { countLabel } from '@/lib/utils/plural';
import { DOJO_ACCENTS, useDojoShell, type DojoThemePref } from '@/store/dojo/dojoShell';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useDojoProgressHome } from '../useDojoProgressHome';
import { eraseDojoProgress } from './dojoProgressReset';

const THEME_OPTIONS: { id: DojoThemePref; label: string; icon: typeof SunIcon }[] = [
  { id: 'light', label: 'Light', icon: SunIcon },
  { id: 'dark', label: 'Dark', icon: MoonIcon },
  { id: 'system', label: 'Auto', icon: MonitorIcon },
];

const ACCOUNT_ROW_CLASS =
  'flex w-full items-center gap-2 rounded-lg border border-edge bg-panel2/50 px-3 py-2 text-left text-xs text-ink2 transition hover:bg-panel2 hover:text-ink';

/** Same row either way: a link to the account, or the sign-in panel trigger. */
const AccountRow = memo(function AccountRow({
  href,
  onClick,
  children,
}: {
  href?: string;
  onClick?: () => void;
  children: React.ReactNode;
}) {
  if (href) {
    return (
      <a href={href} className={ACCOUNT_ROW_CLASS}>
        {children}
      </a>
    );
  }
  return (
    <button tabIndex={0} type="button" onClick={onClick} className={ACCOUNT_ROW_CLASS}>
      {children}
    </button>
  );
});

const SectionLabel = memo(function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 px-1 text-[length:var(--fs-2xs)] font-bold uppercase tracking-wide text-ink3">
      {children}
    </p>
  );
});

export const DojoSettings = memo(function DojoSettings() {
  const runtime = useAppRuntime();
  const { theme, setTheme, accentId, setAccent } = useDojoShell();
  const muted = useDojoMuted();
  const auth = useAuthOptional();
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetState, setResetState] = useState<'idle' | 'erasing' | 'failed'>('idle');
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const accountUrl = buildAppUrl('profile');
  const signedIn = Boolean(auth && !auth.loading && auth.userId && !auth.isAnonymous);
  // An account still loading is an account: its server progress must go too.
  const accountReset = Boolean(auth?.userId && !auth.isAnonymous);
  const progressHome = useDojoProgressHome();

  const onImportFile = async (file: File | null) => {
    if (!file) return;
    setImportMsg(null);
    try {
      if (file.size > 5 * 1024 * 1024) {
        setImportMsg('File exceeds 5MB limit.');
        return;
      }
      const text = await file.text();
      const parsed = JSON.parse(text) as { entries?: Record<string, unknown> };
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        !parsed.entries ||
        typeof parsed.entries !== 'object' ||
        Array.isArray(parsed.entries)
      ) {
        setImportMsg('That file is not a dojo progress export.');
        return;
      }
      const n = applyImportedProgress(parsed.entries);
      setImportMsg(
        n ? `Imported ${countLabel(n, 'key')} — reloading…` : 'No progress keys found in file.',
      );
      if (n) window.setTimeout(() => location.reload(), 600);
    } catch {
      setImportMsg('Could not read that JSON file.');
    }
  };
  const handleToggleSound = useCallback(() => setDojoMuted(!muted), [muted]);
  const handleSetConfirmReset = useCallback(() => setConfirmReset(true), []);
  const handleCancelReset = useCallback(() => {
    setConfirmReset(false);
    setResetState('idle');
  }, []);
  const handleErase = useCallback(async () => {
    setResetState('erasing');
    // On success the page reloads, so only a failure comes back here.
    try {
      if (!(await eraseDojoProgress(accountReset, runtime))) setResetState('failed');
    } catch {
      setResetState('failed');
    }
  }, [accountReset, runtime]);

  return (
    <div className="dojo-settings flex flex-col gap-4 px-1 py-1">
      <section>
        <SectionLabel>Theme</SectionLabel>
        <div className="grid grid-cols-3 gap-1 rounded-lg border border-edge bg-panel2/60 p-1">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = theme === opt.id;
            return (
              <button
                tabIndex={0}
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                aria-pressed={active}
                className={cn(
                  'flex flex-col items-center gap-1 rounded-md px-1 py-1.5 text-[length:var(--fs-2xs)] font-medium transition',
                  active
                    ? 'bg-panel text-ink shadow-theme-sm ring-1 ring-accent/40'
                    : 'text-ink3 hover:text-ink',
                )}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      <section>
        <SectionLabel>Accent</SectionLabel>
        <div className="flex flex-wrap gap-2 px-1">
          {DOJO_ACCENTS.map((accent) => {
            const active = accent.id === accentId;
            return (
              <Tooltip key={accent.id} label={accent.label}>
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => setAccent(accent.id)}
                  aria-label={accent.label}
                  aria-pressed={active}
                  className={cn(
                    'dojo-settings__accent grid h-7 w-7 place-items-center rounded-full transition',
                    active
                      ? 'ring-2 ring-offset-2 ring-offset-panel'
                      : 'ring-1 ring-edge hover:scale-110',
                  )}
                  style={{
                    background: accent.color,
                    ...(active ? { boxShadow: `0 0 0 2px ${accent.color}` } : {}),
                  }}
                >
                  {active ? (
                    <CheckIcon
                      className="h-3.5 w-3.5"
                      style={{ color: accent.contrast }}
                      aria-hidden
                    />
                  ) : null}
                </button>
              </Tooltip>
            );
          })}
        </div>
      </section>

      <section>
        <SectionLabel>Sound</SectionLabel>
        <button
          tabIndex={0}
          type="button"
          onClick={handleToggleSound}
          className="flex w-full items-center justify-between rounded-lg border border-edge bg-panel2/50 px-3 py-2 text-left text-xs text-ink2 transition hover:bg-panel2"
        >
          <span className="flex items-center gap-2">
            {muted ? (
              <VolumeXIcon className="h-4 w-4 text-ink3" aria-hidden />
            ) : (
              <Volume2Icon className="h-4 w-4 text-accent" aria-hidden />
            )}
            {muted ? 'Sound off' : 'Sound on'}
          </span>
          <span
            className={cn(
              'relative h-4 w-7 rounded-full transition-colors',
              muted ? 'bg-edge' : 'bg-accent',
            )}
            aria-hidden
          >
            <span
              className={cn(
                'absolute top-0.5 h-3 w-3 rounded-full bg-bg shadow-theme-xs transition-all',
                muted ? 'left-0.5' : 'left-3.5',
              )}
            />
          </span>
        </button>
      </section>

      <section>
        <SectionLabel>Account</SectionLabel>
        <AccountRow
          {...(signedIn
            ? { href: accountUrl }
            : // Signed out, /profile only reaches the guest preview: open the
              // app's sign-in panel here instead.
              { onClick: () => openAuthDialog({ tab: 'signup', source: 'dojo-settings' }) })}
        >
          <UserRoundIcon className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          <span>
            <span className="block font-semibold text-ink">
              {signedIn ? auth?.profile?.display_name?.trim() || 'Manage account' : 'Sign in free'}
            </span>
            <span className="block text-[length:var(--fs-2xs)] text-ink3">
              {!signedIn
                ? 'Dojo progress stays on this device. With Pro, it syncs to your LinearBits account and feeds learning streaks.'
                : progressHome === 'account'
                  ? 'Syncing to your LinearBits account — dojo mastery feeds learning streaks. Manage your account any time.'
                  : progressHome === 'chosen'
                    ? 'Kept on this device, as you chose in Profile → Saved learning. Manage your account any time.'
                    : 'On Free, Dojo progress stays on this device. Pro syncs it to your account. Manage your account any time.'}
            </span>
          </span>
        </AccountRow>
      </section>

      <section>
        <SectionLabel>Data</SectionLabel>
        <p className="mb-2 px-1 text-[length:var(--fs-2xs)] text-ink3">
          Stars and level detail stay in this browser (export/import anytime).{' '}
          {progressHome === 'account'
            ? 'Module mastery also syncs to your LinearBits account.'
            : 'On Free, nothing leaves this device; Pro syncs module mastery to your account.'}
        </p>
        <div className="mb-1.5 flex gap-1.5">
          <button
            tabIndex={0}
            type="button"
            onClick={exportProgress}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-edge px-2 py-2 text-[length:var(--fs-2xs)] font-medium text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            <DownloadIcon className="h-3.5 w-3.5" aria-hidden />
            Export
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-edge px-2 py-2 text-[length:var(--fs-2xs)] font-medium text-ink2 transition hover:bg-panel2 hover:text-ink"
          >
            <UploadIcon className="h-3.5 w-3.5" aria-hidden />
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              void onImportFile(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>
        {importMsg ? (
          <p className="mb-2 px-1 text-[length:var(--fs-2xs)] text-ink2">{importMsg}</p>
        ) : null}
        {confirmReset ? (
          <div className="rounded-lg border border-bad/40 bg-badbg/60 p-2">
            <p className="mb-2 px-1 text-[length:var(--fs-2xs)] text-ink2">
              Erase every level&rsquo;s stars and progress? This can&rsquo;t be undone.
            </p>
            {resetState === 'failed' ? (
              <p role="alert" className="mb-2 px-1 text-[length:var(--fs-2xs)] text-bad">
                Your account&rsquo;s progress could not be erased, so nothing was. Try again.
              </p>
            ) : null}
            <div className="flex gap-1.5">
              <button
                tabIndex={0}
                type="button"
                onClick={() => void handleErase()}
                disabled={resetState === 'erasing'}
                className="flex-1 rounded-md bg-bad px-2 py-1.5 text-[length:var(--fs-2xs)] font-semibold text-accent-contrast transition hover:opacity-90 disabled:opacity-60"
              >
                {resetState === 'erasing' ? 'Erasing…' : 'Erase all'}
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={handleCancelReset}
                disabled={resetState === 'erasing'}
                className="flex-1 rounded-md border border-edge px-2 py-1.5 text-[length:var(--fs-2xs)] font-medium text-ink2 transition hover:bg-panel2 disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            tabIndex={0}
            type="button"
            onClick={handleSetConfirmReset}
            className="flex w-full items-center gap-2 rounded-lg border border-edge px-3 py-2 text-left text-xs text-ink2 transition hover:border-bad/40 hover:text-bad"
          >
            <RotateCcwIcon className="h-4 w-4" aria-hidden />
            Reset all progress
          </button>
        )}
      </section>
    </div>
  );
});
