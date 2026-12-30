import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckIcon,
  CompassIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileJsonIcon,
  FileTextIcon,
  LogOutIcon,
  PlayIcon,
  QrCodeIcon,
  SparklesIcon,
  UserPlusIcon,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { normalizeRoomCode } from '@linearbits/realtime';
import { isAnonymousHost, openGoLiveSignIn } from '@/hooks/anonymousHost';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { copyText } from '@/platform/clipboard';
import { useAuth } from '@/platform/session/authContext';
import { useToast } from '@/shell/ToastProvider';
import { useCollabBridgeStore } from '@/store/collab';
import { buildInviteUrl, buildShareUrl, readShareFromUrl } from '@/store/navigation/shareState';
import { downloadText } from '@/lib/utils/downloadBlob';
import { useWorkspaceNavigation } from '@/store/workspace';
import { publicSessionMeta } from '@/surfaces/collaboration/realtime/roomState';
import { useCanvasCollab } from '../canvasCollabContext';
import { useInterviewInviteUrl } from '../useInterviewInviteUrl';

export function RoomShareTab({ onCloseHub }: { onCloseHub: () => void }) {
  const collab = useCanvasCollab();
  const auth = useAuth();
  const toast = useToast();
  const { activeItemId } = useWorkspaceNavigation();
  const surface = useCollabBridgeStore((s) => s.surface);
  const peers = useCollabBridgeStore((s) => s.summary.peers);
  const toolkitPanelLoader = useCollabBridgeStore((s) => s.toolkitPanelLoader);
  const quickActionError = useCollabBridgeStore((s) => s.quickActionError);

  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState<'collab' | 'interview' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<'code' | 'invite' | 'snapshot' | null>(null);
  const [showQr, setShowQr] = useState(false);

  const LazyAdmissionQueue = useMemo(() => {
    if (!toolkitPanelLoader) return null;
    return lazy(async () => {
      const mod = await toolkitPanelLoader();
      return { default: mod.AdmissionQueue ?? (() => null) };
    });
  }, [toolkitPanelLoader]);

  const hasDurableHost = Boolean(
    collab.isCollaborating && collab.isHost && collab.session.sessionId && LazyAdmissionQueue,
  );

  const anonymousHost = isAnonymousHost(auth);
  const boardInvite = useInterviewInviteUrl();
  const copyTimerRef = useRef<number | null>(null);
  useEffect(() => {
    setShowQr(false);
    setCopiedKey(null);
  }, [collab.room]);
  useEffect(
    () => () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    },
    [],
  );

  const genericInvite =
    collab.room && typeof window !== 'undefined'
      ? (() => {
          const base = readShareFromUrl();
          if (surface?.url && surface.url.startsWith('/') && !surface.url.startsWith('//')) {
            const url = new URL(surface.url, window.location.origin);
            url.searchParams.set('room', collab.room);
            return url.toString();
          }
          return buildInviteUrl(base ?? { item: activeItemId }, collab.room);
        })()
      : '';
  // Never fall back to a tokenless URL for durable interviews (candidates would hit "closed").
  const inviteUrl =
    surface?.surface === 'interview'
      ? boardInvite
      : surface?.surface === 'study-board' || surface?.surface === 'canvas'
        ? boardInvite || genericInvite
        : genericInvite || boardInvite;

  const copyWithFeedback = async (
    key: 'code' | 'invite' | 'snapshot',
    text: string,
    label: string,
  ) => {
    const ok = await copyText(text);
    if (ok) {
      setCopiedKey(key);
      toast.push(`${label} copied`, 'good');
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setCopiedKey((c) => (c === key ? null : c));
      }, 1600);
    } else {
      toast.push('Could not copy to clipboard', 'error');
    }
  };

  const startLiveCollab = async () => {
    if (anonymousHost) {
      onCloseHub();
      openGoLiveSignIn();
      return;
    }
    setBusy('collab');
    setError(null);
    try {
      await collab.startSession();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start collaboration.');
    } finally {
      setBusy(null);
    }
  };

  const startLiveInterview = async () => {
    if (anonymousHost) {
      onCloseHub();
      openGoLiveSignIn();
      return;
    }
    setBusy('interview');
    setError(null);
    try {
      await collab.startInterviewSession(surface?.itemId ?? activeItemId, undefined, undefined, {
        purpose: 'interview',
        title: surface?.title ? `${surface.title} Interview` : 'Live Interview',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start interview.');
    } finally {
      setBusy(null);
    }
  };

  const handleJoin = (e: React.FormEvent) => {
    e.preventDefault();
    const value = joinCode.trim();
    let code = value;
    if (value.includes('/') || value.includes('?') || value.includes('#')) {
      let invite: URL | undefined;
      try {
        invite = new URL(value, window.location.origin);
      } catch {
        invite = undefined;
      }
      if (!invite || invite.origin !== window.location.origin) {
        setError('Use an invite link from this site or enter the room code.');
        return;
      }
      const params = new URLSearchParams(invite.hash.slice(1));
      if (params.has('guestToken') || invite.searchParams.has('guestToken')) {
        setError('Open the interview invite in your browser to join with its guest token.');
        return;
      }
      code = invite.searchParams.get('room') ?? params.get('room') ?? '';
    }
    const cleaned = normalizeRoomCode(code);
    if (cleaned.length < 4) {
      setError('Enter a valid room code (letters and numbers, at least 4 characters).');
      return;
    }
    setError(null);
    try {
      collab.joinSession(cleaned);
      setJoinCode('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not join room.');
    }
  };

  const exportMarkdown = () => {
    const title = surface?.title || collab.session.boardTitle || 'LinearBits Collaboration';
    const lines = [
      `# ${title}`,
      collab.room ? `Room: ${collab.room}` : 'Solo snapshot',
      `Exported: ${new Date().toISOString()}`,
      '',
    ];
    if (collab.comments.length) {
      lines.push('## Comments', '');
      for (const c of collab.comments) {
        lines.push(`- **${c.authorName}** (${c.resolved ? 'Resolved' : 'Open'}): ${c.text}`);
        for (const r of c.replies ?? []) {
          lines.push(`  - *${r.authorName}*: ${r.text}`);
        }
      }
      lines.push('');
    }
    if (collab.comms?.messages.length) {
      lines.push('## Room Chat', '');
      for (const m of collab.comms.messages) {
        lines.push(`- **${m.name}**: ${m.text}`);
      }
      lines.push('');
    }
    downloadText(
      `${(collab.room || 'session').toLowerCase()}-notes.md`,
      lines.join('\n'),
      'text/markdown',
    );
  };

  const exportJson = () => {
    const payload = {
      room: collab.room,
      surface: surface
        ? { surface: surface.surface, title: surface.title, url: surface.url }
        : null,
      // Strip live capability tokens (guestToken) from exported JSON snapshots.
      session: publicSessionMeta(collab.session),
      comments: collab.comments,
      messages: collab.comms?.messages ?? [],
      exportedAt: new Date().toISOString(),
    };
    downloadText(
      `${(collab.room || 'session').toLowerCase()}-snapshot.json`,
      JSON.stringify(payload, null, 2),
      'application/json',
    );
  };

  const snapshotUrl =
    typeof window !== 'undefined'
      ? buildShareUrl(readShareFromUrl() ?? { item: activeItemId })
      : '';

  const currentUrl =
    surface?.url ??
    (typeof window !== 'undefined' ? `${window.location.pathname}${window.location.search}` : '/');
  const peerWithLocation = peers.find(
    (p) => !p.isSelf && p.location && p.location.url !== currentUrl,
  );

  return (
    <div className="flex flex-col gap-2.5">
      {!collab.isCollaborating ? (
        <div className="collab-hub__room-grid">
          <div className="collab-hub__card">
            <div>
              <h4 className="collab-hub__section-title">Start a live session</h4>
              <p className="collab-hub__section-sub">
                Sync cursors, edits, comments, and chat across boards, problems, articles, and
                scratchpad.
              </p>
            </div>
            <div className="collab-hub__row">
              <button
                type="button"
                tabIndex={busy !== null ? -1 : 0}
                className="collab-hub__btn-primary"
                disabled={busy !== null}
                onClick={() => void startLiveCollab()}
              >
                <PlayIcon size={13} aria-hidden />
                {busy === 'collab' ? 'Starting…' : 'Start collab session'}
              </button>
              <button
                type="button"
                tabIndex={busy !== null ? -1 : 0}
                className="collab-hub__btn-ghost"
                disabled={busy !== null}
                onClick={() => void startLiveInterview()}
              >
                <SparklesIcon size={13} aria-hidden />
                {busy === 'interview' ? 'Starting…' : 'Start interview room'}
              </button>
              {surface?.onAddToBoard ? (
                <button
                  type="button"
                  tabIndex={0}
                  className="collab-hub__btn-ghost"
                  onClick={() => {
                    onCloseHub();
                    surface.onAddToBoard?.();
                  }}
                >
                  <ExternalLinkIcon size={13} aria-hidden />
                  {surface.addToBoardLabel ?? 'Open on board'}
                </button>
              ) : null}
            </div>
          </div>

          <form onSubmit={handleJoin} className="collab-hub__card">
            <div>
              <h4 className="collab-hub__section-title">Join an existing room</h4>
              <p className="collab-hub__section-sub">
                Enter a room code or paste a room invite link.
              </p>
            </div>
            <div className="collab-hub__row">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => {
                  setJoinCode(e.target.value);
                  setError(null);
                }}
                placeholder="Room code or invite link"
                aria-label="Room code"
                className="collab-hub__input flex-1 font-mono"
              />
              <button
                type="submit"
                tabIndex={0}
                disabled={!joinCode.trim()}
                className="collab-hub__btn-primary"
              >
                <UserPlusIcon size={13} aria-hidden />
                Join room
              </button>
            </div>
          </form>

          {error || quickActionError || collab.error ? (
            <p className="col-span-full m-0 text-xs text-bad" role="alert">
              {error || quickActionError || collab.error}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="collab-hub__room-hero">
          <div className="collab-hub__section-head">
            <div className="flex flex-col gap-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="collab-hub__live-dot" aria-hidden />
                <h4 className="collab-hub__section-title">Live room</h4>
                <span className="collab-hub__tag">
                  {collab.role === 'host'
                    ? 'Host'
                    : collab.role === 'spectator'
                      ? 'Viewer'
                      : 'Guest'}
                </span>
              </div>
              <p className="collab-hub__section-sub">
                {collab.session.kind === 'interview'
                  ? collab.session.boardPurpose === 'study'
                    ? 'Shared study board with continuous Yjs sync'
                    : 'Structured interview session with continuous Yjs sync'
                  : 'Real-time collaborative session'}
              </p>
            </div>
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-danger"
              onClick={() => {
                if (collab.isHost) {
                  void requestConfirm({
                    title: 'Leave live room?',
                    body: 'Leaving disconnects you from this session. Other participants may lose host controls until you return.',
                    confirmLabel: 'Leave room',
                    tone: 'danger',
                  }).then((confirmed) => {
                    if (confirmed) collab.leaveSession();
                  });
                  return;
                }
                collab.leaveSession();
              }}
            >
              <LogOutIcon size={13} aria-hidden />
              Leave room
            </button>
          </div>

          {error || quickActionError || collab.error ? (
            <p className="m-0 text-xs text-bad" role="alert">
              {error || quickActionError || collab.error}
            </p>
          ) : null}

          <div className="collab-hub__row">
            {collab.room ? (
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__code-pill"
                title="Copy room code"
                onClick={() => void copyWithFeedback('code', collab.room!, 'Room code')}
              >
                <span>{collab.room}</span>
                {copiedKey === 'code' ? (
                  <CheckIcon size={14} className="text-good" aria-hidden />
                ) : (
                  <CopyIcon size={14} className="text-ink3" aria-hidden />
                )}
              </button>
            ) : null}
            {inviteUrl ? (
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__btn-primary"
                onClick={() => void copyWithFeedback('invite', inviteUrl, 'Invite link')}
              >
                {copiedKey === 'invite' ? (
                  <CheckIcon size={13} aria-hidden />
                ) : (
                  <CopyIcon size={13} aria-hidden />
                )}
                {copiedKey === 'invite' ? 'Copied invite link' : 'Copy invite link'}
              </button>
            ) : null}
            {inviteUrl ? (
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__btn-ghost"
                data-active={showQr}
                aria-expanded={showQr}
                onClick={() => setShowQr((v) => !v)}
              >
                <QrCodeIcon size={13} aria-hidden />
                {showQr ? 'Hide QR code' : 'QR code'}
              </button>
            ) : null}
            {surface?.onAddToBoard ? (
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__btn-ghost"
                onClick={() => {
                  onCloseHub();
                  surface.onAddToBoard?.();
                }}
              >
                <ExternalLinkIcon size={13} aria-hidden />
                {surface.addToBoardLabel ?? 'Open on board'}
              </button>
            ) : null}
          </div>

          {showQr && inviteUrl ? (
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-edge bg-panel p-3.5">
              <div className="rounded-lg bg-white p-2 shadow-sm">
                <QRCodeSVG value={inviteUrl} size={96} />
              </div>
              <div className="min-w-0 flex-1 text-xs text-ink2">
                <p className="m-0 font-semibold text-ink">Scan to join on another device</p>
                <p className="mt-1 break-all font-mono text-[11px] text-ink3">{inviteUrl}</p>
              </div>
            </div>
          ) : null}

          {peerWithLocation?.location ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-edge bg-panel px-3 py-2 text-xs">
              <span className="truncate text-ink2">
                <strong className="text-ink">{peerWithLocation.name}</strong> is on{' '}
                <strong className="text-ink">{peerWithLocation.location.title}</strong>
              </span>
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__btn-ghost"
                onClick={() => {
                  navigateToAppUrl(peerWithLocation.location!.url);
                  onCloseHub();
                }}
              >
                <CompassIcon size={13} aria-hidden />
                Jump there
              </button>
            </div>
          ) : null}
        </div>
      )}

      {hasDurableHost && LazyAdmissionQueue ? (
        <div className="collab-hub__card">
          <h4 className="collab-hub__section-title">Guest admission</h4>
          <Suspense fallback={null}>
            <LazyAdmissionQueue />
          </Suspense>
        </div>
      ) : null}

      <div className="collab-hub__card">
        <div className="collab-hub__section-head">
          <div>
            <h4 className="collab-hub__section-title">Snapshot &amp; export</h4>
            <p className="collab-hub__section-sub">
              Copy a static view link or export comments and room chat.
            </p>
          </div>
          <div className="collab-hub__row">
            {snapshotUrl ? (
              <button
                type="button"
                tabIndex={0}
                className="collab-hub__btn-ghost"
                onClick={() => void copyWithFeedback('snapshot', snapshotUrl, 'Snapshot URL')}
              >
                {copiedKey === 'snapshot' ? (
                  <CheckIcon size={13} aria-hidden />
                ) : (
                  <CopyIcon size={13} aria-hidden />
                )}
                Snapshot URL
              </button>
            ) : null}
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-ghost"
              onClick={exportMarkdown}
            >
              <FileTextIcon size={13} aria-hidden />
              Markdown
            </button>
            <button
              type="button"
              tabIndex={0}
              className="collab-hub__btn-ghost"
              onClick={exportJson}
            >
              <FileJsonIcon size={13} aria-hidden />
              JSON
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
