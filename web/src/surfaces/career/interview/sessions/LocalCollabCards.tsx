import { LayoutGridIcon, WrenchIcon } from 'lucide-react';

/**
 * What a visitor without an account can open right now: the collaboration
 * board kept in this browser and the Session Toolkit's in-memory rooms. Shown
 * above the sign-in showcase on the Collaboration page so the tool is never a
 * wall first.
 */
export function LocalCollabCards({
  onOpenBoard,
  onOpenTools,
}: {
  onOpenBoard: () => void;
  onOpenTools: () => void;
}) {
  const card =
    'flex flex-col items-start gap-2 rounded-theme border border-edge bg-panel p-4 text-left shadow-theme-sm transition-colors hover:border-accent';
  return (
    <section aria-label="Open without an account" className="grid gap-3 sm:grid-cols-2">
      <button
        tabIndex={0}
        type="button"
        onClick={onOpenBoard}
        className={card}
        data-testid="local-board-card"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink3">
          <LayoutGridIcon className="h-3.5 w-3.5" aria-hidden /> This device
        </span>
        <span className="text-base font-semibold text-ink">Your board on this device</span>
        <span className="text-sm text-ink3">
          Cards, code, notes and diagrams on one canvas. Saved in this browser; sign in free to keep
          it and go live with others.
        </span>
      </button>
      <button
        tabIndex={0}
        type="button"
        onClick={onOpenTools}
        className={card}
        data-testid="local-tools-card"
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink3">
          <WrenchIcon className="h-3.5 w-3.5" aria-hidden /> Live room, no account
        </span>
        <span className="text-base font-semibold text-ink">Session Toolkit</span>
        <span className="text-sm text-ink3">
          Timer, polls, planning poker, retro and more. Start a room and share the code; it lives
          only while the session does.
        </span>
      </button>
    </section>
  );
}
