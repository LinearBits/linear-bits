import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  ExternalLink,
  FileJson,
  FileText,
  LogOut,
  Play,
  QrCode,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { normalizeRoomCode } from '@linearbits/realtime';
import { requestConfirm } from '@/lib/chrome/confirmDialogStore';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { publicSessionMeta } from '@/surfaces/collaboration/realtime/roomState';
import { useAuth } from '@/platform/session/authContext';
import { copyText } from '@/platform/clipboard';
import { useToast } from '@/shell/ToastProvider';
import { useCollabBridgeStore } from '@/store/collab';
import { buildInviteUrl, buildShareUrl, readShareFromUrl } from '@/store/navigation/shareState';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useCanvasCollab } from '../canvasCollabContext';
import { useInterviewInviteUrl } from '../useInterviewInviteUrl';
import { isAnonymousHost, openGoLiveSignIn } from '@/hooks/anonymousHost';

function downloadText(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Defer revocation so Safari and large downloads finish reading the blob.
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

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
    const cleaned = normalizeRoomCode(joinCode);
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
    <div className="flex flex-col gap-3">
      {!collab.isCollaborating ? (
        <div className="collab-hub__card">
          <div className="collab-hub__section-head">
            <div>
              <h4 className="collab-hub__section-title">Start a live session</h4>
              <p className="collab-hub__section-sub">
                Work together in real time across boards, problems, articles, 3D rooms, and
                scratchpad.
              </p>
            </div>
          </div>
          <div className="collab-hub__row">
            <button
              type="button"
              className="collab-hub__btn-primary"
              disabled={busy !== null}
              onClick={() => void startLiveCollab()}
            >
              <Play size={13} aria-hidden />
              {busy === 'collab' ? 'Starting…' : 'Start Collab Session'}
            </button>
            <button
              type="button"
              className="collab-hub__btn-ghost"
              disabled={busy !== null}
              onClick={() => void startLiveInterview()}
            >
              <Sparkles size={13} aria-hidden />
              {busy === 'interview' ? 'Starting…' : 'Start Interview Room'}
            </button>
            {surface?.onAddToBoard ? (
              <button
                type="button"
                className="collab-hub__btn-ghost"
                onClick={() => {
                  onCloseHub();
                  surface.onAddToBoard?.();
                }}
              >
                <ExternalLink size={13} aria-hidden />
                {surface.addToBoardLabel ?? 'Open on Board'}
              </button>
            ) : null}
          </div>

          <form onSubmit={handleJoin} className="collab-hub__row pt-1">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="Enter room code to join…"
              aria-label="Room code"
              className="collab-hub__input flex-1"
            />
            <button type="submit" className="collab-hub__btn-ghost">
              <UserPlus size={13} aria-hidden />
              Join room
            </button>
          </form>

          {error || quickActionError || collab.error ? (
            <p className="m-0 text-xs text-bad" role="alert">
              {error || quickActionError || collab.error}
            </p>
          ) : null}
        </div>
      ) : (
        <div className="collab-hub__card">
          <div className="collab-hub__section-head">
            <div>
              <h4 className="collab-hub__section-title">Live room {collab.room}</h4>
              <p className="collab-hub__section-sub">
                {collab.session.kind === 'interview'
                  ? collab.session.boardPurpose === 'study'
                    ? 'Shared study board · continuous Yjs sync'
                    : 'Interview session · continuous Yjs sync'
                  : 'Collaborative session'}
              </p>
            </div>
            <button
              type="button"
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
              <LogOut size={13} aria-hidden />
              Leave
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
                className="collab-hub__btn-ghost"
                onClick={() => void copyWithFeedback('code', collab.room!, 'Room code')}
              >
                {copiedKey === 'code' ? (
                  <Check size={13} aria-hidden />
                ) : (
                  <Copy size={13} aria-hidden />
                )}
                Code: <strong>{collab.room}</strong>
              </button>
            ) : null}
            {inviteUrl ? (
              <button
                type="button"
                className="collab-hub__btn-primary"
                onClick={() => void copyWithFeedback('invite', inviteUrl, 'Invite link')}
              >
                {copiedKey === 'invite' ? (
                  <Check size={13} aria-hidden />
                ) : (
                  <Copy size={13} aria-hidden />
                )}
                {copiedKey === 'invite' ? 'Copied invite link' : 'Copy invite link'}
              </button>
            ) : null}
            {inviteUrl ? (
              <button
                type="button"
                className="collab-hub__btn-ghost"
                data-active={showQr}
                onClick={() => setShowQr((v) => !v)}
              >
                <QrCode size={13} aria-hidden />
                QR
              </button>
            ) : null}
            {surface?.onAddToBoard ? (
              <button
                type="button"
                className="collab-hub__btn-ghost"
                onClick={() => {
                  onCloseHub();
                  surface.onAddToBoard?.();
                }}
              >
                <ExternalLink size={13} aria-hidden />
                {surface.addToBoardLabel ?? 'Open on Board'}
              </button>
            ) : null}
          </div>

          {showQr && inviteUrl ? (
            <div className="flex items-center gap-3 rounded-lg border border-edge bg-panel2 p-3">
              <div className="rounded bg-white p-1.5">
                <QRCodeSVG value={inviteUrl} size={92} />
              </div>
              <div className="min-w-0 flex-1 text-xs text-ink2">
                <p className="m-0 font-semibold text-ink">Scan to join on another device</p>
                <p className="mt-1 break-all text-[11px] text-ink3">{inviteUrl}</p>
              </div>
            </div>
          ) : null}

          {peerWithLocation?.location ? (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-edge bg-panel2 px-3 py-2 text-xs">
              <span className="truncate text-ink2">
                <strong className="text-ink">{peerWithLocation.name}</strong> is on{' '}
                <strong className="text-ink">{peerWithLocation.location.title}</strong>
              </span>
              <button
                type="button"
                className="collab-hub__btn-ghost"
                onClick={() => {
                  navigateToAppUrl(peerWithLocation.location!.url);
                  onCloseHub();
                }}
              >
                <Compass size={13} aria-hidden />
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
            <h4 className="collab-hub__section-title">Static snapshot & export</h4>
            <p className="collab-hub__section-sub">
              Share a static view URL or download session comments & chat transcript.
            </p>
          </div>
        </div>
        <div className="collab-hub__row">
          {snapshotUrl ? (
            <button
              type="button"
              className="collab-hub__btn-ghost"
              onClick={() => void copyWithFeedback('snapshot', snapshotUrl, 'Snapshot URL')}
            >
              {copiedKey === 'snapshot' ? (
                <Check size={13} aria-hidden />
              ) : (
                <Copy size={13} aria-hidden />
              )}
              Copy snapshot URL
            </button>
          ) : null}
          <button type="button" className="collab-hub__btn-ghost" onClick={exportMarkdown}>
            <FileText size={13} aria-hidden />
            Export Markdown
          </button>
          <button type="button" className="collab-hub__btn-ghost" onClick={exportJson}>
            <FileJson size={13} aria-hidden />
            Export JSON
          </button>
        </div>
      </div>
    </div>
  );
}
