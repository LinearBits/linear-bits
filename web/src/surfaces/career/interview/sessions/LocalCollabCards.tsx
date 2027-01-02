import { ArrowRightIcon, LayoutGridIcon, NetworkIcon, WrenchIcon } from 'lucide-react';

/**
 * What a visitor without an account can open right now: the collaboration
 * board kept in this browser, the System Design canvas, and the Session
 * Toolkit's in-memory rooms. Shown above the sign-in showcase on the
 * Collaboration page so the tool is never a wall first.
 */
export function LocalCollabCards({
  onOpenBoard,
  onOpenDesign,
  onOpenTools,
}: {
  onOpenBoard: () => void;
  onOpenDesign?: () => void;
  onOpenTools: () => void;
}) {
  const card =
    'group flex flex-col items-start gap-2 rounded-theme border border-edge bg-panel p-4 text-left shadow-theme-sm transition-[border-color,background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:border-accent active:scale-[0.985]';
  return (
    <section
      aria-label="Open without an account"
      className={onOpenDesign ? 'grid gap-3 sm:grid-cols-3' : 'grid gap-3 sm:grid-cols-2'}
    >
      <button
        tabIndex={0}
        type="button"
        onClick={onOpenBoard}
        className={card}
        data-testid="local-board-card"
      >
        <span className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink3">
          <span className="inline-flex items-center gap-1.5">
            <LayoutGridIcon className="h-3.5 w-3.5 text-accent" aria-hidden /> This device
          </span>
          <ArrowRightIcon
            className="h-3.5 w-3.5 text-ink3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
            aria-hidden
          />
        </span>
        <span className="text-sm font-semibold text-ink">Your board on this device</span>
        <span className="text-xs leading-relaxed text-ink3">
          Cards, code, notes and diagrams on one canvas. Saved in this browser; sign in to go live
          with others.
        </span>
      </button>
      {onOpenDesign ? (
        <button
          tabIndex={0}
          type="button"
          onClick={onOpenDesign}
          className={card}
          data-testid="local-design-card"
        >
          <span className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink3">
            <span className="inline-flex items-center gap-1.5">
              <NetworkIcon className="h-3.5 w-3.5 text-[#8b5cf6]" aria-hidden /> Architecture
            </span>
            <ArrowRightIcon
              className="h-3.5 w-3.5 text-ink3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
              aria-hidden
            />
          </span>
          <span className="text-sm font-semibold text-ink">System Design Studio</span>
          <span className="text-xs leading-relaxed text-ink3">
            40 cloud primitives, 16 architecture templates, SPOF health linter, traffic simulation
            and live sync.
          </span>
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        onClick={onOpenTools}
        className={card}
        data-testid="local-tools-card"
      >
        <span className="flex w-full items-center justify-between text-xs font-semibold uppercase tracking-wider text-ink3">
          <span className="inline-flex items-center gap-1.5">
            <WrenchIcon className="h-3.5 w-3.5 text-good" aria-hidden /> Live room, no account
          </span>
          <ArrowRightIcon
            className="h-3.5 w-3.5 text-ink3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent"
            aria-hidden
          />
        </span>
        <span className="text-sm font-semibold text-ink">Session Toolkit</span>
        <span className="text-xs leading-relaxed text-ink3">
          Timer, polls, planning poker, retro and more. Start a room and share the code; it lives
          only while the session does.
        </span>
      </button>
    </section>
  );
}
