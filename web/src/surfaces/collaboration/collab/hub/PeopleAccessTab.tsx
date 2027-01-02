import { useEffect, useId, useRef, useState } from 'react';
import {
  ChevronDownIcon,
  CompassIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  PlayIcon,
  ShieldCheckIcon,
  UnlockIcon,
  UsersIcon,
} from 'lucide-react';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import type { BoardShareSettings } from '@/lib/session/types';
import { ProfileImage } from '@linearbits/design/ui/ProfileImage';
import { updateInterviewSession } from '@/platform/api/interviewApi';
import { useCollabBridgeStore } from '@/store/collab';
import { useCanvasCollab, useCanvasPresence } from '../canvasCollabContext';

const SHAREABLE_TOOL_TOGGLES: readonly { id: string; label: string }[] = [
  { id: 'polls', label: 'Live Polls' },
  { id: 'retro', label: 'Retrospective' },
  { id: 'poker', label: 'Planning Poker' },
  { id: 'notes', label: 'Session Notes' },
  { id: 'questions', label: 'Questions' },
  { id: 'pulse', label: 'Team Pulse' },
  { id: 'picker', label: 'Random Picker' },
  { id: 'timer', label: 'Session Timer' },
];

const DEFAULT_SHARE: BoardShareSettings = {
  guestAccess: 'edit',
  presence: true,
  hideInterviewCards: true,
  hiddenTools: [],
};

function HubSwitch({
  label,
  hint,
  checked,
  onToggle,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onToggle: () => void;
}) {
  const id = useId();
  return (
    <div className="collab-hub__switch-row">
      <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
        <span className="block text-xs font-medium text-ink">{label}</span>
        {hint ? <span className="block text-[11px] text-ink3">{hint}</span> : null}
      </label>
      <button
        tabIndex={0}
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        className="collab-hub__switch"
        onClick={onToggle}
      >
        <span className="collab-hub__switch-thumb" aria-hidden />
      </button>
    </div>
  );
}

export function PeopleAccessTab({ onCloseHub }: { onCloseHub: () => void }) {
  const collab = useCanvasCollab();
  const { peers, followId, setFollowId, summonedBy } = useCanvasPresence();
  const summaryPeers = useCollabBridgeStore((s) => s.summary.peers);
  const surface = useCollabBridgeStore((s) => s.surface);
  const setHubTab = useCollabBridgeStore((s) => s.setHubTab);

  const runtime = collab.session.interviewRuntime;
  const locked = Boolean(runtime?.locked);
  const hostFollow = Boolean(runtime?.hostFollow);
  const hostFrameFollow = Boolean(runtime?.hostFrameFollow);
  const boardShare: BoardShareSettings = {
    ...DEFAULT_SHARE,
    ...runtime?.boardShare,
    hiddenTools: runtime?.boardShare?.hiddenTools ?? [],
  };
  const interview = collab.session.interview ?? { hideHints: true, hideSolutions: true };

  const patchShare = (patch: Partial<BoardShareSettings>) => {
    collab.patchInterviewRuntime((prev) => ({
      ...prev,
      boardShare: {
        ...DEFAULT_SHARE,
        ...prev.boardShare,
        ...patch,
      },
    }));
  };

  const toggleHiddenTool = (toolId: string) => {
    const next = boardShare.hiddenTools.includes(toolId)
      ? boardShare.hiddenTools.filter((id) => id !== toolId)
      : [...boardShare.hiddenTools, toolId];
    patchShare({ hiddenTools: next });
  };

  const selfId = collab.self?.id;
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  const [query, setQuery] = useState('');
  const [elsewhereOnly, setElsewhereOnly] = useState(false);
  useEffect(() => {
    setQuery('');
    setElsewhereOnly(false);
  }, [collab.room, selfId]);
  const others = summaryPeers.filter((p) => !p.isSelf);
  const selfSummoning =
    Boolean(selfId && peers.find((p) => p.id === selfId)?.summoning) || hostFollow;
  const currentUrl =
    surface?.url ??
    (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/');
  const search = query.trim().toLowerCase();
  const visiblePeers = summaryPeers.filter((peer) => {
    if (elsewhereOnly && (!peer.location || peer.location.url === currentUrl)) return false;
    return (
      !search ||
      [peer.name, peer.role, peer.location?.title].some((field) =>
        field?.toLowerCase().includes(search),
      )
    );
  });
  const followed = others.find((peer) => peer.id === followId);
  const forcedFollow = Boolean(summonedBy && !collab.isHost);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);
  const lockContextRef = useRef({
    room: collab.room,
    sessionId: collab.session.sessionId,
    isHost: collab.isHost,
  });
  lockContextRef.current = {
    room: collab.room,
    sessionId: collab.session.sessionId,
    isHost: collab.isHost,
  };

  const toggleLock = async () => {
    if (!collab.isHost) return;
    const targetRoom = collab.room;
    const targetSessionId = collab.session.sessionId;
    const isSameHostContext = () =>
      mountedRef.current &&
      lockContextRef.current.room === targetRoom &&
      lockContextRef.current.sessionId === targetSessionId &&
      lockContextRef.current.isHost;
    const next = !locked;
    setLockError(null);
    if (collab.session.kind === 'interview' && targetSessionId) {
      setLockBusy(true);
      try {
        const res = await updateInterviewSession(targetSessionId, { canvasLocked: next });
        if (!isSameHostContext()) return;
        if (!res.ok) {
          setLockError(res.error || 'Could not update server lock state.');
          return;
        }
      } catch {
        if (isSameHostContext()) setLockError('Could not update server lock state.');
        return;
      } finally {
        if (mountedRef.current) setLockBusy(false);
      }
    }
    if (!isSameHostContext()) return;
    collab.setLocked(next);
  };

  const totalCount = Math.max(
    summaryPeers.length,
    collab.players.length + collab.spectators.length,
  );

  return (
    <div className="flex flex-col gap-2.5">
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div>
            <h4 className="collab-hub__section-title">People in room ({totalCount})</h4>
            <p className="collab-hub__section-sub">
              Follow a teammate’s viewport or jump directly to the page they have open.
            </p>
          </div>
          {collab.isCollaborating && collab.isHost ? (
            <button
              tabIndex={0}
              type="button"
              className="collab-hub__btn-ghost"
              data-active={selfSummoning}
              aria-pressed={selfSummoning}
              disabled={others.length === 0 && !selfSummoning}
              onClick={() => {
                const next = !selfSummoning;
                collab.setHostFollow(next);
                collab.broadcastSummon?.(next);
              }}
            >
              <UsersIcon size={13} aria-hidden />
              {selfSummoning ? 'Release follow me' : 'Pull everyone to me'}
            </button>
          ) : null}
        </div>

        {followed && !forcedFollow ? (
          <div className="collab-hub__section-head">
            <span className="min-w-0 truncate text-xs text-ink">Following {followed.name}</span>
            <button
              tabIndex={0}
              type="button"
              className="collab-hub__btn-ghost"
              onClick={() => setFollowId(null)}
            >
              Stop following
            </button>
          </div>
        ) : null}
        {summaryPeers.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-edge bg-surface-75 px-3 py-3 text-xs text-ink3">
            <span>
              {collab.isCollaborating
                ? 'Waiting for teammates to join this room…'
                : 'Start or join a room to see live participants and access controls.'}
            </span>
            {!collab.isCollaborating ? (
              <button
                tabIndex={0}
                type="button"
                className="collab-hub__btn-ghost"
                onClick={() => setHubTab('room')}
              >
                Open room &amp; share
              </button>
            ) : null}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {summaryPeers.length > 1 ? (
              <div className="collab-hub__row">
                <input
                  type="search"
                  aria-label="Search participants"
                  placeholder="Name, role or page"
                  className="collab-hub__input flex-1"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                <button
                  tabIndex={0}
                  type="button"
                  aria-pressed={elsewhereOnly}
                  data-active={elsewhereOnly}
                  className="collab-hub__btn-ghost"
                  onClick={() => setElsewhereOnly(!elsewhereOnly)}
                >
                  Other pages
                </button>
              </div>
            ) : null}
            {visiblePeers.length === 0 ? (
              <p role="status" className="m-0 py-2 text-xs text-ink3">
                No matching participants.
              </p>
            ) : null}
            {visiblePeers.map((peer) => {
              const isFollowing = followId === peer.id;
              const isElsewhere = Boolean(peer.location && peer.location.url !== currentUrl);
              return (
                <div
                  key={peer.id}
                  className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-edge bg-surface-75 px-3 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ProfileImage name={peer.name} color={peer.color} />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-ink">
                          {peer.name}
                          {peer.isSelf ? ' (you)' : ''}
                        </span>
                        <span className="collab-hub__tag">
                          {peer.role
                            ? `${peer.role.charAt(0).toUpperCase()}${peer.role.slice(1)}`
                            : ''}
                        </span>
                      </div>
                      {peer.location ? (
                        <span className="block truncate text-[11px] text-ink3">
                          On {peer.location.title}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {!peer.isSelf ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isElsewhere && peer.location ? (
                        <button
                          tabIndex={0}
                          type="button"
                          className="collab-hub__btn-ghost"
                          onClick={() => {
                            navigateToAppUrl(peer.location!.url);
                            onCloseHub();
                          }}
                        >
                          <CompassIcon size={12} aria-hidden />
                          Jump
                        </button>
                      ) : null}
                      <button
                        tabIndex={0}
                        type="button"
                        className="collab-hub__btn-ghost"
                        data-active={isFollowing}
                        aria-pressed={isFollowing}
                        disabled={forcedFollow}
                        onClick={() => setFollowId(isFollowing ? null : peer.id)}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}

        {summonedBy ? (
          <p className="m-0 text-xs font-medium text-accent">
            Host is guiding everyone’s viewport.
          </p>
        ) : null}
      </div>

      {collab.isHost && collab.isCollaborating ? (
        <div className="collab-hub__card">
          <div className="collab-hub__section-head">
            <h4 className="collab-hub__section-title">Room &amp; board controls</h4>
            <div className="collab-hub__row">
              <button
                tabIndex={0}
                type="button"
                className="collab-hub__btn-ghost"
                data-active={locked}
                aria-pressed={locked}
                disabled={lockBusy}
                onClick={() => void toggleLock()}
              >
                {locked ? <UnlockIcon size={13} aria-hidden /> : <LockIcon size={13} aria-hidden />}
                {locked ? 'Unlock board' : 'Lock board'}
              </button>
              <button
                tabIndex={0}
                type="button"
                className="collab-hub__btn-ghost"
                data-active={hostFrameFollow}
                aria-pressed={hostFrameFollow}
                onClick={() => collab.setHostFrameFollow(!hostFrameFollow)}
              >
                <PlayIcon size={13} aria-hidden />
                {hostFrameFollow ? 'Playback sync on' : 'Sync playback'}
              </button>
            </div>
          </div>

          {lockError ? (
            <p className="m-0 text-xs text-bad" role="alert">
              {lockError}
            </p>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-muted pt-3">
            <div>
              <div className="text-xs font-semibold text-ink">Guest access</div>
              <div className="text-[11px] text-ink3">
                Choose whether guests edit shared items or only add notes.
              </div>
            </div>
            <div className="collab-hub__segmented" role="group" aria-label="Guest access">
              {(['edit', 'comment'] as const).map((mode) => (
                <button
                  tabIndex={0}
                  key={mode}
                  type="button"
                  className="collab-hub__seg-btn"
                  data-active={boardShare.guestAccess === mode}
                  aria-pressed={boardShare.guestAccess === mode}
                  onClick={() => patchShare({ guestAccess: mode })}
                >
                  {mode === 'edit' ? 'Edit' : 'Comment'}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-border-muted border-t border-border-muted pt-1">
            <HubSwitch
              label="Share cursors & viewport presence"
              hint="Broadcast live cursor pointers and active page location."
              checked={boardShare.presence}
              onToggle={() => patchShare({ presence: !boardShare.presence })}
            />
            <HubSwitch
              label="Hide private interviewer cards from guests"
              hint="Scorecards, rubrics, and host-only sections stay on your device."
              checked={boardShare.hideInterviewCards}
              onToggle={() => patchShare({ hideInterviewCards: !boardShare.hideInterviewCards })}
            />
            {collab.session.kind === 'interview' ? (
              <>
                <HubSwitch
                  label="Hide hints from candidate"
                  checked={interview.hideHints}
                  onToggle={() =>
                    collab.updateInterviewSettings({
                      ...interview,
                      hideHints: !interview.hideHints,
                    })
                  }
                />
                <HubSwitch
                  label="Hide solution tabs from candidate"
                  checked={interview.hideSolutions}
                  onToggle={() =>
                    collab.updateInterviewSettings({
                      ...interview,
                      hideSolutions: !interview.hideSolutions,
                    })
                  }
                />
              </>
            ) : null}
          </div>

          <div className="border-t border-border-muted pt-3">
            <div className="mb-2 text-xs font-semibold text-ink">Hidden Session Toolkit tools</div>
            <div className="collab-hub__row">
              {SHAREABLE_TOOL_TOGGLES.map((t) => {
                const hidden = boardShare.hiddenTools.includes(t.id);
                return (
                  <button
                    tabIndex={0}
                    key={t.id}
                    type="button"
                    className="collab-hub__btn-ghost"
                    data-active={hidden}
                    aria-pressed={hidden}
                    aria-label={
                      hidden ? `Show ${t.label} to guests` : `Hide ${t.label} from guests`
                    }
                    onClick={() => toggleHiddenTool(t.id)}
                  >
                    {hidden ? (
                      <EyeOffIcon size={12} aria-hidden />
                    ) : (
                      <EyeIcon size={12} aria-hidden />
                    )}
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <details className="collab-hub__enforcement-note">
        <summary>
          <ShieldCheckIcon size={14} className="shrink-0 text-good" aria-hidden />
          <span>Access enforcement model</span>
          <ChevronDownIcon
            size={14}
            className="collab-hub__enforcement-chevron shrink-0"
            aria-hidden
          />
        </summary>
        <p>
          Board locks and interview access are server- and relay-enforced; scorecards, private
          cards, and comment-only rules are client-enforced.
        </p>
      </details>
    </div>
  );
}
