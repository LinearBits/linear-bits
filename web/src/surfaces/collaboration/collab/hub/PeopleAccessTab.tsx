import { useState } from 'react';
import { Compass, Eye, EyeOff, Lock, Play, ShieldCheck, Unlock, Users } from 'lucide-react';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { updateInterviewSession } from '@/platform/api/interviewApi';
import type { BoardShareSettings } from '@/lib/session/types';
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

export function PeopleAccessTab({ onCloseHub }: { onCloseHub: () => void }) {
  const collab = useCanvasCollab();
  const { peers, followId, setFollowId, summonedBy } = useCanvasPresence();
  const summaryPeers = useCollabBridgeStore((s) => s.summary.peers);
  const surface = useCollabBridgeStore((s) => s.surface);

  const runtime = collab.session.interviewRuntime;
  const locked = Boolean(runtime?.locked);
  const hostFollow = Boolean(runtime?.hostFollow);
  const hostFrameFollow = Boolean(runtime?.hostFrameFollow);
  const boardShare: BoardShareSettings = {
    ...DEFAULT_SHARE,
    ...(runtime?.boardShare ?? {}),
    hiddenTools: runtime?.boardShare?.hiddenTools ?? [],
  };
  const interview = collab.session.interview ?? { hideHints: true, hideSolutions: true };

  const patchShare = (patch: Partial<BoardShareSettings>) => {
    collab.patchInterviewRuntime((prev) => ({
      ...prev,
      boardShare: {
        ...DEFAULT_SHARE,
        ...(prev.boardShare ?? {}),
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
  const others = summaryPeers.filter((p) => !p.isSelf);
  const selfSummoning =
    Boolean(selfId && peers.find((p) => p.id === selfId)?.summoning) || hostFollow;
  const currentUrl =
    surface?.url ??
    (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/');

  const toggleLock = async () => {
    const next = !locked;
    setLockError(null);
    if (collab.session.kind === 'interview' && collab.session.sessionId) {
      setLockBusy(true);
      try {
        const res = await updateInterviewSession(collab.session.sessionId, { canvasLocked: next });
        if (!res.ok) {
          setLockError(res.error || 'Could not update server lock state.');
          return;
        }
      } catch {
        setLockError('Could not update server lock state.');
        return;
      } finally {
        setLockBusy(false);
      }
    }
    collab.setLocked(next);
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Live Roster + Follow + Cross-Surface Jump */}
      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div>
            <h4 className="collab-hub__section-title">
              People (
              {Math.max(summaryPeers.length, collab.players.length + collab.spectators.length)})
            </h4>
            <p className="collab-hub__section-sub">
              Click Follow to lock onto a peer’s viewport or Jump to follow them across pages.
            </p>
          </div>
          {collab.isCollaborating && collab.isHost ? (
            <button
              type="button"
              className="collab-hub__btn-ghost"
              data-active={hostFollow || selfSummoning}
              aria-pressed={hostFollow || selfSummoning}
              disabled={others.length === 0 && !hostFollow}
              onClick={() => {
                const next = !hostFollow;
                collab.setHostFollow(next);
                collab.broadcastSummon?.(next);
              }}
            >
              <Users size={13} aria-hidden />
              {hostFollow ? 'Release follow me' : 'Pull everyone to me'}
            </button>
          ) : null}
        </div>

        {summaryPeers.length === 0 ? (
          <p className="m-0 text-xs text-ink3">
            {collab.isCollaborating
              ? 'Waiting for teammates to join…'
              : 'Start or join a room to see live peers.'}
          </p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {summaryPeers.map((peer) => {
              const isFollowing = followId === peer.id;
              const isElsewhere = Boolean(peer.location && peer.location.url !== currentUrl);
              return (
                <div
                  key={peer.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-panel2 px-2.5 py-2"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="size-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: peer.color }}
                      aria-hidden
                    />
                    <span className="truncate text-xs font-semibold text-ink">
                      {peer.name}
                      {peer.isSelf ? ' (you)' : ''}
                    </span>
                    <span className="collab-hub__tag">{peer.role}</span>
                    {peer.location ? (
                      <span className="truncate text-[11px] text-ink3">
                        · {peer.location.title}
                      </span>
                    ) : null}
                  </div>
                  {!peer.isSelf ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {isElsewhere && peer.location ? (
                        <button
                          type="button"
                          className="collab-hub__btn-ghost"
                          onClick={() => {
                            navigateToAppUrl(peer.location!.url);
                            onCloseHub();
                          }}
                        >
                          <Compass size={12} aria-hidden />
                          Jump
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="collab-hub__btn-ghost"
                        data-active={isFollowing}
                        aria-pressed={isFollowing}
                        disabled={Boolean(summonedBy && !collab.isHost)}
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
          <p className="m-0 text-xs text-accent">Host is guiding everyone’s viewport.</p>
        ) : null}
      </div>

      {/* Host Facilitation & Classroom Sync */}
      {collab.isHost && collab.isCollaborating ? (
        <div className="collab-hub__card">
          <h4 className="collab-hub__section-title">Room & board controls</h4>

          <div className="collab-hub__row">
            <button
              type="button"
              className="collab-hub__btn-ghost"
              data-active={locked}
              aria-pressed={locked}
              disabled={lockBusy}
              onClick={() => void toggleLock()}
            >
              {locked ? <Unlock size={13} aria-hidden /> : <Lock size={13} aria-hidden />}
              {locked ? 'Unlock board' : 'Lock board (view-only)'}
            </button>
            <button
              type="button"
              className="collab-hub__btn-ghost"
              data-active={hostFrameFollow}
              aria-pressed={hostFrameFollow}
              onClick={() => collab.setHostFrameFollow(!hostFrameFollow)}
            >
              <Play size={13} aria-hidden />
              {hostFrameFollow ? 'Playback sync ON' : 'Sync playback scrubber'}
            </button>
          </div>
          {lockError ? (
            <p className="m-0 text-xs text-bad" role="alert">
              {lockError}
            </p>
          ) : null}

          <div className="mt-1 flex items-center justify-between gap-2 border-t border-edge pt-2.5">
            <div>
              <div className="text-xs font-semibold text-ink">Guest access</div>
              <div className="text-[11px] text-ink3">
                Choose whether guests edit shared items or only add notes.
              </div>
            </div>
            <div className="collab-hub__row">
              {(['edit', 'comment'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className="collab-hub__btn-ghost"
                  data-active={boardShare.guestAccess === mode}
                  onClick={() => patchShare({ guestAccess: mode })}
                >
                  {mode === 'edit' ? 'Edit' : 'Comment'}
                </button>
              ))}
            </div>
          </div>

          <label className="collab-hub__toggle-row">
            <span>Share cursors & viewport presence</span>
            <input
              type="checkbox"
              checked={boardShare.presence}
              onChange={(e) => patchShare({ presence: e.target.checked })}
            />
          </label>

          <label className="collab-hub__toggle-row">
            <span>Hide private interviewer cards from guests</span>
            <input
              type="checkbox"
              checked={boardShare.hideInterviewCards}
              onChange={(e) => patchShare({ hideInterviewCards: e.target.checked })}
            />
          </label>

          {collab.session.kind === 'interview' ? (
            <>
              <label className="collab-hub__toggle-row">
                <span>Hide hints from candidate</span>
                <input
                  type="checkbox"
                  checked={interview.hideHints}
                  onChange={(e) =>
                    collab.updateInterviewSettings({ ...interview, hideHints: e.target.checked })
                  }
                />
              </label>
              <label className="collab-hub__toggle-row">
                <span>Hide solution tabs from candidate</span>
                <input
                  type="checkbox"
                  checked={interview.hideSolutions}
                  onChange={(e) =>
                    collab.updateInterviewSettings({
                      ...interview,
                      hideSolutions: e.target.checked,
                    })
                  }
                />
              </label>
            </>
          ) : null}

          <div className="border-t border-edge pt-2.5">
            <div className="mb-1.5 text-xs font-semibold text-ink">
              Hidden Session Toolkit tools
            </div>
            <div className="collab-hub__row">
              {SHAREABLE_TOOL_TOGGLES.map((t) => {
                const hidden = boardShare.hiddenTools.includes(t.id);
                return (
                  <button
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
                    {hidden ? <EyeOff size={12} aria-hidden /> : <Eye size={12} aria-hidden />}
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      ) : null}

      <div className="collab-hub__card">
        <div className="flex items-start gap-2 text-xs text-ink2">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-good" aria-hidden />
          <div>
            <strong className="text-ink">Audience & relay enforcement:</strong> Board locks and
            interview access are enforced at the server and relay; interviewer scorecards, question
            banks, private cards, and comment-only access rules are enforced in the client.
          </div>
        </div>
      </div>
    </div>
  );
}
