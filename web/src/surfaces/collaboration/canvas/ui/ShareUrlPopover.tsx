import { useCallback, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CopyIcon, CheckIcon, LinkIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { useAnchoredPopover } from '@/lib/hooks/useAnchoredPopover';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { chromeText } from '../../../../shell/chromeUi';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { getProjectShareUrl, type ProjectState } from '@/store/project-state';
import { isEmbedCanvasEnabled, withEmbedParams } from '@/lib/canvas/embedCanvas';

/**
 * What joins a page to a live room (as in the board's `shareUrlFor`). A canvas
 * link is a snapshot, never live access: built from the address bar, it carried
 * the room the sharer was in, and whoever opened it — or loaded the embed — was
 * joined to that room or met its interview gate.
 */
const LIVE_ROOM_KEYS = ['room', 'sessionKind', 'variant', 'guestToken', 'poker'] as const;

const isLiveRoomPart = (part: string) => LIVE_ROOM_KEYS.some((key) => part.startsWith(`${key}=`));

function withoutLiveRoom(shareUrl: string): string {
  if (!shareUrl) return shareUrl;
  try {
    const url = new URL(shareUrl);
    // `tool` picks what a room invite lands on, so it goes with the room.
    if (url.searchParams.has('room') || url.searchParams.has('poker'))
      url.searchParams.delete('tool');
    for (const key of LIVE_ROOM_KEYS) url.searchParams.delete(key);
    url.hash = url.hash
      .replace(/^#/, '')
      .split('&')
      .filter((part) => part && !isLiveRoomPart(part))
      .join('&');
    return url.toString();
  } catch {
    return shareUrl;
  }
}

/** `getState` is read when the popover opens, so the link reflects the canvas
 * at share time and the URL is not re-encoded on every host render. */
export function ShareUrlPopover({
  getState,
  dense,
}: {
  getState: () => ProjectState | null;
  dense?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<ProjectState | null>(null);
  const { copied, copy } = useCopyFeedback();
  const { copied: embedCopied, copy: copyEmbedUrl } = useCopyFeedback(1600);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  const inputId = useId();
  const embedInputId = useId();
  const close = useCallback(() => setOpen(false), []);

  const { panelRef, pos, panelStyle } = useAnchoredPopover({
    open,
    onClose: close,
    align: 'right',
    panelWidth: 288,
    anchorRef: triggerRef,
    gap: 6,
  });
  useFocusTrap(open && pos !== null, panelRef, { onEscape: close, restoreFocusRef: triggerRef });

  const url = open && state ? withoutLiveRoom(getProjectShareUrl(state)) : '';
  const embedUrl = url && isEmbedCanvasEnabled() ? withEmbedParams(url, { readOnly: true }) : null;
  // Rounded to whole KB, a small canvas reported "~0KB state URL" — which reads
  // as an empty share link. Keep one decimal below 1KB.
  const bytes = url ? new Blob([url]).size : 0;
  const kb =
    bytes < 1024 ? Math.max(0.1, Math.round((bytes / 1024) * 10) / 10) : Math.round(bytes / 1024);

  const toggle = () => {
    if (!open) setState(getState());
    setOpen(!open);
  };

  const copyEmbed = async () => {
    if (embedUrl) await copyEmbedUrl(embedUrl);
  };

  return (
    <div className="project-share relative">
      <Tooltip label="Share canvas URL">
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          onClick={toggle}
          aria-label="Share canvas URL"
          aria-haspopup="dialog"
          aria-expanded={open}
          className={cn(
            'project-action-btn project-share__trigger flex items-center gap-1 rounded-md border border-border-control bg-overlay text-foreground-light shadow-theme-sm transition hover:border-border-control-hover hover:bg-surface-200 hover:text-ink',
            dense ? 'h-7 w-7 justify-center px-0 py-0' : 'px-2 py-1',
          )}
        >
          <LinkIcon className="h-3.5 w-3.5" />
          {!dense && <span className={chromeText.sm}>Share</span>}
        </button>
      </Tooltip>
      {open &&
        url &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            style={panelStyle}
            className={cn(
              'project-popover project-share__panel fixed z-[80] overflow-hidden rounded-lg border border-border-overlay bg-overlay shadow-theme-xl',
              !pos && 'invisible',
            )}
            role="dialog"
            aria-labelledby={titleId}
          >
            <div className="border-b border-edge bg-panel/40 px-3 py-2">
              <h2 id={titleId} className={cn('font-semibold text-ink', chromeText.sm)}>
                Share canvas
              </h2>
              <p className={cn('text-ink3', chromeText.xs)}>~{kb}KB state URL</p>
            </div>
            <div className="flex flex-col gap-3 p-3">
              <div>
                <label htmlFor={inputId} className="sr-only">
                  Share URL
                </label>
                <input
                  id={inputId}
                  readOnly
                  value={url}
                  onClick={(e) => e.currentTarget.select()}
                  className="project-share__input mb-2 w-full truncate rounded-xl border border-edge bg-panel2 px-2.5 py-1.5 font-mono text-[length:var(--fs-2xs)] text-ink outline-none focus:border-accent cursor-pointer"
                />
                <button
                  tabIndex={0}
                  type="button"
                  onClick={() => void copy(url)}
                  className={cn(
                    'project-share__copy flex w-full items-center justify-center gap-1.5 rounded-full border py-1.5 shadow-theme-sm transition-all active:scale-95',
                    copied
                      ? 'border-good/40 bg-good/10 text-good font-semibold'
                      : 'border-edge bg-panel/70 text-ink2 hover:bg-panel2 hover:text-ink hover:shadow-theme-md',
                    chromeText.sm,
                  )}
                >
                  {copied ? (
                    <CheckIcon className="h-3.5 w-3.5" />
                  ) : (
                    <CopyIcon className="h-3.5 w-3.5" />
                  )}
                  {copied ? 'Copied' : 'Copy link'}
                </button>
              </div>
              {embedUrl && (
                <div>
                  <p className={cn('mb-1 font-medium text-ink2', chromeText.xs)}>
                    Embed (read-only)
                  </p>
                  <label htmlFor={embedInputId} className="sr-only">
                    Embed URL
                  </label>
                  <input
                    id={embedInputId}
                    readOnly
                    value={embedUrl}
                    onClick={(e) => e.currentTarget.select()}
                    className="project-share__input mb-2 w-full truncate rounded-xl border border-edge bg-panel2 px-2.5 py-1.5 font-mono text-[length:var(--fs-2xs)] text-ink outline-none focus:border-accent cursor-pointer"
                  />
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => void copyEmbed()}
                    className={cn(
                      'project-share__copy flex w-full items-center justify-center gap-1.5 rounded-full border py-1.5 shadow-theme-sm transition-all active:scale-95',
                      embedCopied
                        ? 'border-good/40 bg-good/10 text-good font-semibold'
                        : 'border-edge bg-panel/70 text-ink2 hover:bg-panel2 hover:text-ink hover:shadow-theme-md',
                      chromeText.sm,
                    )}
                  >
                    {embedCopied ? (
                      <CheckIcon className="h-3.5 w-3.5" />
                    ) : (
                      <CopyIcon className="h-3.5 w-3.5" />
                    )}
                    {embedCopied ? 'Copied embed' : 'Copy embed link'}
                  </button>
                </div>
              )}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
