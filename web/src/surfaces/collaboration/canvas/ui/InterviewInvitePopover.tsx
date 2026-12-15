import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, QrCode, UserCheck } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@/lib/hooks/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { chromeText } from '../../../../shell/chromeUi';
import { RADIUS_CTRL, RADIUS_SHELL } from '@/components/shared/nodeui';
import { useCanvasCollab } from '@/surfaces/collaboration/collab';
import { useInterviewInviteUrl } from '@/surfaces/collaboration/collab/useInterviewInviteUrl';

/** Compact invite controls for the canvas toolbar during interview sessions. */
export function InterviewInvitePopover({
  btnClass,
  autoOpen = false,
  onAutoOpenHandled,
}: {
  btnClass: string;
  /** Open the panel as soon as the interview session is live (post-start CTA). */
  autoOpen?: boolean;
  onAutoOpenHandled?: () => void;
}) {
  const { room, session, isCollaborating, isHost } = useCanvasCollab();
  // 'auto' is the post-start open: it must not pull focus from whatever the host is doing.
  const [openedBy, setOpenedBy] = useState<'user' | 'auto' | null>(null);
  const open = openedBy !== null;
  const panelId = useId();
  const close = useCallback(() => setOpenedBy(null), []);
  const [showQr, setShowQr] = useState(false);
  const { copied, copy } = useCopyFeedback();
  const inviteUrl = useInterviewInviteUrl();
  const triggerRef = useRef<HTMLButtonElement>(null);

  // Only the host may share the candidate invite link (it carries the join token).
  const isInterview = isCollaborating && session.kind === 'interview' && !!room && isHost;

  useEffect(() => {
    if (!autoOpen || !isInterview) return;
    setOpenedBy((current) => current ?? 'auto');
    onAutoOpenHandled?.();
  }, [autoOpen, isInterview, onAutoOpenHandled]);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open: open && isInterview,
    onClose: close,
    align: 'right',
    panelWidth: 288,
    anchorRef: triggerRef,
    gap: 4,
  });
  useFocusTrap(openedBy === 'user' && isInterview && pos !== null, panelRef, {
    onEscape: close,
    restoreFocusRef: triggerRef,
  });

  if (!isInterview) return null;

  return (
    <div className="interview-invite relative">
      <Tooltip label="Interview invite">
        <button
          ref={triggerRef}
          type="button"
          aria-label="Interview invite"
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          onClick={() => setOpenedBy((current) => (current ? null : 'user'))}
          className={cn(btnClass, open && 'canvas-toolbar__button--active bg-accentbg text-accent')}
        >
          <UserCheck className="h-4 w-4" />
        </button>
      </Tooltip>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            style={panelStyle}
            id={panelId}
            role="dialog"
            aria-label="Invite candidate"
            className={cn(
              'interview-invite__panel project-popover fixed z-[80] w-72 max-w-[calc(100vw-1rem)] max-h-[min(32rem,75dvh)] overflow-y-auto overscroll-contain border border-edge bg-panel p-3 shadow-[var(--shadow-lg)]',
              RADIUS_SHELL,
              !pos && 'invisible',
            )}
          >
            <div className="interview-invite__head mb-2 flex flex-wrap items-center justify-between gap-2 border-b border-edge pb-2">
              <p className={cn('interview-invite__title font-medium text-ink2', chromeText.sm)}>
                Invite candidate
              </p>
              <Tooltip label="Room code">
                <span
                  dir="ltr"
                  aria-label={`Room code ${room}`}
                  className={cn(
                    'interview-invite__room-code break-all rounded-md border border-edge bg-panel2 px-1.5 py-0.5 font-mono font-semibold tracking-[0.12em] text-ink',
                    chromeText.xs,
                  )}
                >
                  {room}
                </span>
              </Tooltip>
            </div>
            <div className="interview-invite__url-row mb-1.5 flex items-center gap-1">
              <input
                readOnly
                dir="ltr"
                value={inviteUrl}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Interview invite link"
                className={cn(
                  'interview-invite__url min-h-9 min-w-0 flex-1 border border-edge bg-panel2 px-2 py-1 text-ink2 outline-none focus:border-accent focus:ring-2 focus:ring-accent/20 pointer-coarse:min-h-11',
                  RADIUS_CTRL,
                  chromeText.xs,
                )}
              />
              <Tooltip label="Copy invite link">
                <button
                  type="button"
                  aria-label="Copy invite link"
                  onClick={() => void copy(inviteUrl)}
                  className={cn(
                    'interview-invite__copy grid size-9 shrink-0 place-items-center focus-visible:outline-accent pointer-coarse:size-11 border border-edge bg-panel2 text-ink2 hover:text-ink',
                    RADIUS_CTRL,
                  )}
                >
                  {copied ? (
                    <Check className="h-3.5 w-3.5 text-good" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </Tooltip>
              <Tooltip label="Show QR">
                <button
                  type="button"
                  aria-label="Show QR code"
                  aria-controls={showQr ? `${panelId}-qr` : undefined}
                  aria-pressed={showQr}
                  onClick={() => setShowQr((v) => !v)}
                  className={cn(
                    'interview-invite__qr-toggle grid size-9 shrink-0 place-items-center focus-visible:outline-accent pointer-coarse:size-11 border border-edge bg-panel2 text-ink3 hover:text-ink',
                    RADIUS_CTRL,
                    showQr && 'text-accent',
                  )}
                >
                  <QrCode className="h-3.5 w-3.5" />
                </button>
              </Tooltip>
            </div>
            {session.guestToken ? (
              <p className={cn('interview-invite__hint mb-1 text-ink3', chromeText.xs)}>
                Guest link enabled — the URL carries a secure join token, no room code needed.
              </p>
            ) : (
              <p className={cn('interview-invite__warning mb-1 text-warn', chromeText.xs)}>
                Cloud persistence off — guests can join with the room code only.
              </p>
            )}
            <span role="status" className="sr-only">
              {copied ? 'Invite link copied' : ''}
            </span>
            {showQr && inviteUrl ? (
              <div
                id={`${panelId}-qr`}
                className="interview-invite__qr flex flex-col items-center gap-1 border-t border-edge pt-2"
              >
                <QRCodeSVG
                  value={inviteUrl}
                  size={112}
                  bgColor="transparent"
                  fgColor="currentColor"
                  className="text-ink"
                />
                <span className={cn('text-ink3', chromeText.xs)}>Scan to join</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void copy(inviteUrl)}
                className={cn(
                  'interview-invite__copy-full flex min-h-11 w-full items-center justify-center gap-1 border border-edge bg-panel2 px-2 py-1 text-ink2 hover:text-ink',
                  RADIUS_CTRL,
                  chromeText.sm,
                )}
              >
                {copied ? <Check className="h-3 w-3 text-good" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Link copied' : 'Copy invite link'}
              </button>
            )}
            <button
              type="button"
              className="mt-1 min-h-9 w-full rounded-md text-xs text-ink2 hover:bg-panel2 hover:text-ink focus-visible:outline-accent pointer-coarse:min-h-11"
              onClick={close}
            >
              Close invite
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}
