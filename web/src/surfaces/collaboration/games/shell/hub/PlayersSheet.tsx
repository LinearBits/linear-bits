/**
 * Mobile bottom sheet: full roster + session standings, opened from the
 * avatar stack in the top bar (the wrapping chip roster doesn't fit phones).
 */
import { useRef } from 'react';
import { XIcon } from 'lucide-react';
import { focusRing, useFocusTrap } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';
import { Roster } from '../room/Roster';
import { SessionStandings } from './StageDock';

export function PlayersSheet({ onClose }: { onClose: () => void }) {
  const t = useArcadeStrings();
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(true, dialogRef, { onEscape: onClose, initialFocusSelector: '[data-autofocus]' });

  return (
    <div
      ref={dialogRef}
      className="absolute inset-0 z-40 flex flex-col justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={t.hub.playersSheet}
    >
      <button
        type="button"
        tabIndex={-1}
        aria-label={t.hub.closePlayersSheet}
        onClick={onClose}
        className="absolute inset-0 bg-black/35 backdrop-blur-[2px]"
      />
      <div className="gn-fadein relative max-h-[70%] overflow-hidden rounded-t-[1.75rem] border-t border-edge bg-panel shadow-[0_-24px_70px_rgba(15,23,42,0.3)] [padding-bottom:max(0.75rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-2 px-4 pt-3">
          <h2 className="m-0 text-xs font-black uppercase tracking-[0.18em] text-ink3">
            {t.hub.playersSheet}
          </h2>
          <button
            tabIndex={0}
            type="button"
            data-autofocus
            aria-label={t.hub.closePlayersSheet}
            onClick={onClose}
            className={cn(
              focusRing,
              'grid h-9 w-9 touch-manipulation place-items-center rounded-xl text-ink3 transition hover:bg-panelup hover:text-ink motion-reduce:transition-none',
            )}
          >
            <XIcon aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
        <div className="ws-scroll flex max-h-[55vh] flex-col gap-3 overflow-y-auto px-4 py-3">
          <Roster />
          <SessionStandings />
        </div>
      </div>
    </div>
  );
}
