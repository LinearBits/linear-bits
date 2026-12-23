import { useEffect, useId, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  CheckIcon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  LockOpenIcon,
  LogOutIcon,
  MonitorIcon,
  NavigationIcon,
  Settings2Icon,
} from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { DEFAULT_INTERVIEW_SETTINGS, type InterviewSettings } from '@/lib/session';
import { chromeText } from '@/shell/chromeUi';
import { useCanvasCollab } from '@/surfaces/collaboration/collab/CanvasCollabProvider';
import {
  canEditSubDoc,
  canMoveCanvasNodes,
} from '@/surfaces/collaboration/collab/protocol/subdocPermissions';
import {
  getInterviewSession,
  readInterviewSettingsMirror,
  saveInterviewSettings,
} from '@/platform/api/interviewApi';
import { useInterviewInviteUrl } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';
import { copyTextToClipboard } from '../interviewControls';
import { GUEST_ACCESS_OPTIONS, LOCK_FOR_VIEW_HINT } from '../board/boardSharePolicy';
import {
  applyBoardShare,
  currentBoardShare,
  setBoardLock,
  setFollowMe,
} from '../board/boardShareActions';
import { ConsolePopover } from './overlays';
import { EndInterviewDialog } from './EndInterviewDialog';
import { StudioToggle } from '@/shell/studioPrimitives';
import { endInterviewToDebrief } from './endInterviewFlow';
import { recordEvent } from './sessionTimeline';
import { setStageMode, setStudioOverlay, useStudioField } from './studioStore';
import {
  useHasStudioSessionProvider,
  useStudioSessionData,
  useStudioSessionMeta,
} from './StudioSessionProvider';
import { useTransientValue } from '@/hooks/useTransientValue';
import { humanizeRequestError } from '@/shell/auth/humanizeRequestError';

const BTN =
  'studio-action grid h-8 w-8 shrink-0 place-items-center rounded-theme text-muted-foreground transition-colors hover:bg-muted hover:text-ink';

/**
 * Resolved candidate permissions, derived from the same protocol predicates
 * that enforce them (canEditSubDoc/canMoveCanvasNodes treat an undefined
 * guestCanEditCode as allowed and guestCanMoveNodes as denied) — so the popover
 * can never disagree with enforcement. The synthesized session is unlocked on
 * purpose: the toggles show the settings, not the transient board lock. The
 * board's shared surfaces are always editable here (Lock is their freeze).
 */
export function effectiveCandidatePermissions(
  settings: InterviewSettings | undefined,
): Required<InterviewSettings> {
  const guestCtx = {
    role: 'guest' as const,
    isCollaborating: true,
    session: { kind: 'interview' as const, ...(settings ? { interview: settings } : {}) },
  };
  return {
    guestCanEditBoard: canEditSubDoc(guestCtx, 'whiteboard'),
    guestCanEditCode: canEditSubDoc(guestCtx, 'collab-code'),
    guestCanMoveNodes: canMoveCanvasNodes(guestCtx, { graphSync: true }),
    hideHints: settings?.hideHints ?? DEFAULT_INTERVIEW_SETTINGS.hideHints,
    hideSolutions: settings?.hideSolutions ?? DEFAULT_INTERVIEW_SETTINGS.hideSolutions,
  };
}

/**
 * Shared Studio session actions: room code, lock, follow, stage, permissions,
 * end. Used by the Transport bar and the thin InterviewHud wrapper. A collab
 * room gets the room code, lock and follow (the rest are the interview's).
 * Guest board access is the Share panel's setting, changed through the same
 * `applyBoardShare`, so the two controls never disagree or persist apart.
 */
export function SessionActions({
  compact = false,
  showRoomCode = true,
  confirmEnd = true,
  collaborationOnly = false,
}: {
  compact?: boolean;
  showRoomCode?: boolean;
  confirmEnd?: boolean;
  collaborationOnly?: boolean;
}) {
  const runtimeCtx = useAppRuntime();
  const collab = useCanvasCollab();
  const inviteUrl = useInterviewInviteUrl();
  const studio = { stageMode: useStudioField('stageMode') };
  const [copyState, flashCopyState] = useTransientValue<'idle' | 'copied' | 'failed'>('idle');
  const [permsOpen, setPermsOpen] = useState(false);
  const [endError, setEndError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const boardAccessId = useId();

  const live = collab.isCollaborating && collab.session.kind !== 'solo';
  const interview = live && collab.session.kind === 'interview' && !collaborationOnly;
  const host = collab.isHost;
  const runtime = collab.session.interviewRuntime;
  const locked = !!runtime?.locked;
  const following = !!runtime?.hostFollow;
  const settings = collab.session.interview;
  const sessionId = collab.session.sessionId;

  // Resume rehydrate: the collab envelope rebuilds with default settings, so
  // pull the host's saved permission choices back in once per durable
  // session. The session provider has already read the row (settings
  // included) — refetching it here cost a second full-session GET per resume.
  // Only the HUD, mounted outside the provider, still fetches for itself;
  // the local mirror is the fallback either way.
  const rehydratedFor = useRef<string | null>(null);
  const updateInterviewSettings = collab.updateInterviewSettings;
  const provided = useHasStudioSessionProvider();
  const { settings: durableSettings } = useStudioSessionData();
  const { hydrated, loadError } = useStudioSessionMeta();
  const remoteSettingsQuery = useQuery(
    {
      queryKey: ['account', 'interview-session-settings', sessionId],
      enabled: Boolean(interview && host && sessionId && !provided),
      staleTime: 0,
      queryFn: async () => {
        const remote = await getInterviewSession(sessionId!);
        return {
          forSession: sessionId,
          settings: remote.ok ? (remote.data?.settings ?? null) : null,
        };
      },
    },
    runtimeCtx.queryClient,
  );
  useEffect(() => {
    if (!interview || !host || !sessionId) return;
    if (provided && !hydrated && !loadError) return;
    if (rehydratedFor.current === sessionId) return;
    if (provided) {
      rehydratedFor.current = sessionId;
      const saved = durableSettings ?? readInterviewSettingsMirror(sessionId);
      if (saved) updateInterviewSettings(saved);
      return;
    }
    if (
      remoteSettingsQuery.isFetching ||
      (!remoteSettingsQuery.isError && !remoteSettingsQuery.isSuccess)
    )
      return;
    if (remoteSettingsQuery.data && remoteSettingsQuery.data.forSession !== sessionId) return;
    rehydratedFor.current = sessionId;
    const saved =
      (remoteSettingsQuery.isSuccess ? remoteSettingsQuery.data.settings : null) ??
      readInterviewSettingsMirror(sessionId);
    if (saved) updateInterviewSettings(saved);
  }, [
    interview,
    host,
    sessionId,
    provided,
    hydrated,
    loadError,
    durableSettings,
    updateInterviewSettings,
    remoteSettingsQuery.data,
    remoteSettingsQuery.isError,
    remoteSettingsQuery.isFetching,
    remoteSettingsQuery.isSuccess,
  ]);

  if (!live) return null;

  const copyInvite = async () => {
    if (!inviteUrl) return;
    flashCopyState((await copyTextToClipboard(inviteUrl)) ? 'copied' : 'failed', 2400);
  };

  const onEnd = () => {
    if (confirmEnd) {
      setStudioOverlay('end', runtimeCtx);
      return;
    }
    if (ending) return;
    setEndError(null);
    setEnding(true);
    void endInterviewToDebrief(collab, runtimeCtx)
      .then((result) => {
        if (!result.ok) setEndError(humanizeRequestError(result, 'Could not end the interview.'));
      })
      .catch(() => setEndError('Something went wrong finishing the interview.'))
      .finally(() => setEnding(false));
  };

  const toggleLock = () => setBoardLock(collab, !locked, runtimeCtx);

  const toggleFollow = () => setFollowMe(collab, !following, runtimeCtx);

  const toggleStage = () => {
    if (!host) return;
    setStageMode(!studio.stageMode, runtimeCtx);
    recordEvent('layout', studio.stageMode ? 'Stage off' : 'Stage mode', undefined, runtimeCtx);
  };

  const perms = effectiveCandidatePermissions(settings);
  const guestAccess = currentBoardShare(collab).guestAccess;

  const patchSetting = (
    key: Exclude<keyof InterviewSettings, 'guestCanEditBoard'>,
    value: boolean,
  ) => {
    if (!host) return;
    collab.updateInterviewSettings({ [key]: value });
    // Durable: REST when the backend accepts it, localStorage mirror always.
    if (sessionId) void saveInterviewSettings(sessionId, { ...perms, [key]: value });
  };

  return (
    <div
      className="studio-session-actions flex items-center gap-1"
      data-testid="studio-session-actions"
    >
      {showRoomCode && collab.room ? (
        <Tooltip
          label={
            copyState === 'copied'
              ? 'Invite link copied'
              : copyState === 'failed'
                ? 'Copy failed — share the room code instead, or try again'
                : 'Copy invite link'
          }
        >
          <button
            tabIndex={0}
            type="button"
            onClick={() => void copyInvite()}
            aria-label={
              copyState === 'failed'
                ? 'Copy invite link — copy failed, share the room code instead, or try again'
                : 'Copy invite link'
            }
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-theme border border-dashed border-border px-2 font-mono transition-colors hover:border-primary/50 hover:bg-muted',
              chromeText.xs,
            )}
          >
            <span
              role="status"
              className={cn(
                'uppercase tracking-[0.12em]',
                copyState === 'failed' ? 'text-bad' : 'text-muted-foreground',
              )}
            >
              {copyState === 'copied' ? 'Copied' : copyState === 'failed' ? 'Copy failed' : 'Room'}
            </span>
            <b className="tracking-[0.14em] text-ink">{collab.room}</b>
            {copyState === 'copied' ? (
              <CheckIcon className="h-3 w-3 text-good" />
            ) : (
              <CopyIcon
                className={cn(
                  'h-3 w-3',
                  copyState === 'failed' ? 'text-bad' : 'text-muted-foreground',
                )}
              />
            )}
          </button>
        </Tooltip>
      ) : null}

      {host ? (
        <>
          <Tooltip label={locked ? 'Unlock board' : 'Lock board'}>
            <button
              tabIndex={0}
              type="button"
              aria-label={locked ? 'Unlock board' : 'Lock board'}
              aria-pressed={locked}
              onClick={toggleLock}
              className={cn(BTN, locked && 'bg-warn/15 text-warn hover:bg-warn/20 hover:text-warn')}
            >
              {locked ? (
                <LockIcon className="h-3.5 w-3.5" />
              ) : (
                <LockOpenIcon className="h-3.5 w-3.5" />
              )}
            </button>
          </Tooltip>
          <Tooltip label={following ? 'Stop follow me' : 'Follow me'}>
            <button
              tabIndex={0}
              type="button"
              aria-label={following ? 'Stop follow me' : 'Follow me'}
              aria-pressed={following}
              onClick={toggleFollow}
              className={cn(BTN, following && 'bg-muted text-primary')}
            >
              <NavigationIcon className="h-3.5 w-3.5" />
            </button>
          </Tooltip>
          {interview ? (
            <>
              <Tooltip
                label={
                  studio.stageMode
                    ? 'Exit stage mode'
                    : 'Stage mode — hide your interviewer tools while you share'
                }
              >
                <button
                  tabIndex={0}
                  type="button"
                  aria-label={
                    studio.stageMode
                      ? 'Exit stage mode'
                      : 'Enter stage mode — hide your interviewer tools while you share'
                  }
                  aria-pressed={studio.stageMode}
                  onClick={toggleStage}
                  className={cn(BTN, studio.stageMode && 'bg-muted text-primary')}
                >
                  <MonitorIcon className="h-3.5 w-3.5" />
                </button>
              </Tooltip>

              <div className="relative">
                <Tooltip label="Candidate permissions">
                  <button
                    tabIndex={0}
                    type="button"
                    aria-label="Candidate permissions"
                    aria-expanded={permsOpen}
                    aria-haspopup="dialog"
                    onClick={() => setPermsOpen((o) => !o)}
                    className={cn(BTN, permsOpen && 'bg-muted text-ink')}
                  >
                    <Settings2Icon className="h-3.5 w-3.5" />
                  </button>
                </Tooltip>
                <ConsolePopover
                  open={permsOpen}
                  onClose={() => setPermsOpen(false)}
                  align="right"
                  width="w-60"
                  label="Candidate permissions"
                >
                  <div className="flex flex-col gap-0.5">
                    <div className="interview-toggle flex items-center justify-between gap-2 py-0.5">
                      <span id={boardAccessId} className={cn('text-ink2', chromeText.sm)}>
                        <span className="inline-flex items-center gap-1.5">
                          <EyeIcon className="h-3 w-3 text-muted-foreground" /> Board
                        </span>
                      </span>
                      <span
                        role="radiogroup"
                        aria-labelledby={boardAccessId}
                        className="inline-flex shrink-0 rounded-theme border border-border p-0.5"
                      >
                        {GUEST_ACCESS_OPTIONS.map((option) => (
                          <button
                            tabIndex={0}
                            key={option.id}
                            type="button"
                            role="radio"
                            aria-checked={guestAccess === option.id}
                            title={option.hint}
                            onClick={() => applyBoardShare(collab, { guestAccess: option.id })}
                            className={cn(
                              'rounded-theme px-1.5 py-0.5 font-medium transition-colors',
                              chromeText.xs,
                              guestAccess === option.id
                                ? 'bg-muted text-ink'
                                : 'text-muted-foreground hover:text-ink',
                            )}
                          >
                            {option.label}
                          </button>
                        ))}
                      </span>
                    </div>
                    <p className={cn('pb-0.5 text-muted-foreground', chromeText['2xs'])}>
                      {LOCK_FOR_VIEW_HINT}
                    </p>
                    {(
                      [
                        ['guestCanEditCode', 'Edit code', EyeIcon],
                        ['hideHints', 'Hide hints', EyeOffIcon],
                        ['hideSolutions', 'Hide solutions', EyeOffIcon],
                      ] as const
                    ).map(([key, label, Icon]) => {
                      const on = perms[key];
                      return (
                        <StudioToggle
                          key={key}
                          label={
                            <span className="inline-flex items-center gap-1.5">
                              <Icon className="h-3 w-3 text-muted-foreground" /> {label}
                            </span>
                          }
                          checked={on}
                          onChange={(v) => patchSetting(key, v)}
                        />
                      );
                    })}
                  </div>
                </ConsolePopover>
              </div>

              {endError ? (
                <span role="alert" className={cn('max-w-[10rem] truncate text-bad', chromeText.xs)}>
                  {endError}
                </span>
              ) : null}
              <button
                tabIndex={ending ? -1 : 0}
                type="button"
                aria-label="End interview"
                aria-haspopup={confirmEnd ? 'dialog' : undefined}
                disabled={ending}
                onClick={onEnd}
                data-testid="studio-end-button"
                className={cn(
                  'inline-flex h-8 shrink-0 items-center gap-1 rounded-theme px-2 font-medium text-bad transition-colors hover:bg-badbg disabled:opacity-60',
                  chromeText.xs,
                )}
              >
                <LogOutIcon className="h-3.5 w-3.5" />
                {!compact && <span>{ending ? 'Ending…' : 'End'}</span>}
              </button>
              {confirmEnd ? <EndInterviewDialog /> : null}
            </>
          ) : null}
        </>
      ) : following ? (
        <span
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-theme bg-muted px-2 font-medium text-primary',
            chromeText.xs,
          )}
        >
          <NavigationIcon className="h-3 w-3" />
          Following
        </span>
      ) : locked ? (
        <span
          className={cn(
            'inline-flex h-8 items-center gap-1 rounded-theme bg-warn/10 px-2 font-medium text-warn',
            chromeText.xs,
          )}
        >
          <LockIcon className="h-3 w-3" />
          Board locked
        </span>
      ) : null}
    </div>
  );
}
