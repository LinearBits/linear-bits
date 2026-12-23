import { memo, type PointerEventHandler, type ReactNode, type RefObject } from 'react';
import { LockIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { GuestNameGate } from '@/surfaces/career/interview';
import { PrepLinearFallback } from '@/surfaces/career/interview/console/panels/prep/PrepLinearFallback';
import { CanvasCommandMenu, ContextMenu, LaserPointer, TracePreviewPanel } from './ui';
import type { useCanvasCommandPalette } from './hooks';
import type { useCanvasStageEditing } from './useCanvasStageEditing';
import type { useInterviewConsoleEffects } from './hooks';

type CommandPalette = ReturnType<typeof useCanvasCommandPalette>;
type StageEditing = ReturnType<typeof useCanvasStageEditing>;

// The stage re-renders on every drag/resize pointermove; these read their own
// contexts/stores, so memo lets those frames stop here.
const MemoTracePreviewPanel = memo(TracePreviewPanel);
const MemoGuestNameGate = memo(GuestNameGate);

/** Shown in place of the stage when a non-standalone canvas was wired without a plugin/item. */
export function CanvasStageWiringError() {
  return (
    <div
      role="alert"
      className="grid h-full w-full place-items-center bg-bg p-6 text-center text-sm text-ink2"
    >
      <div className="max-w-sm space-y-2">
        <p className="font-medium text-ink">This canvas could not load its problem.</p>
        <p>Reopen the problem from the library to retry.</p>
      </div>
    </div>
  );
}

/**
 * Console dock drop target — the cell a dragged panel will snap into. Viewport
 * is pinned to identity, so flow coords == px.
 */
function CanvasStageDropTarget({ cell }: { cell: NonNullable<StageEditing['consoleDropCell']> }) {
  return (
    <div
      className="canvas-console__drop-target"
      style={{
        transform: `translate(${cell.x}px, ${cell.y}px)`,
        width: cell.w,
        height: cell.h,
      }}
      aria-hidden
    />
  );
}

function CanvasStageLockOverlay({ onUnlock }: { onUnlock: () => void }) {
  return (
    <>
      <div
        // Tint only: a full-viewport backdrop-filter re-blurred the
        // whole canvas on every pan/zoom frame while locked.
        className="pointer-events-none absolute inset-0 z-[5] bg-bg/20"
        aria-hidden
      />
      <div className="pointer-events-none absolute inset-x-0 top-3 z-[6] flex justify-center">
        <div
          role="status"
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-border-overlay bg-overlay px-3 py-1.5 shadow-theme-md"
        >
          <LockIcon className="h-3.5 w-3.5 text-ink3" aria-hidden />
          <span className={cn('font-medium text-ink2', chromeText.xs)}>Canvas locked</span>
          <button
            tabIndex={0}
            type="button"
            onClick={onUnlock}
            className="rounded-full bg-accent px-2.5 py-0.5 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)] transition hover:opacity-90"
          >
            Unlock
          </button>
        </div>
      </div>
    </>
  );
}

interface CanvasStageMenusProps {
  consoleMode: boolean;
  menu: CommandPalette['menu'];
  setMenu: CommandPalette['setMenu'];
  cmdMenu: CommandPalette['cmdMenu'];
  setCmdMenu: CommandPalette['setCmdMenu'];
  commandSections: CommandPalette['commandSections'];
}

/** Right-click context menu and the on-canvas command palette. */
function CanvasStageMenus({
  consoleMode,
  menu,
  setMenu,
  cmdMenu,
  setCmdMenu,
  commandSections,
}: CanvasStageMenusProps) {
  return (
    <>
      {menu && (
        <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />
      )}
      {cmdMenu && (
        <CanvasCommandMenu
          anchor={cmdMenu.anchor}
          align={cmdMenu.align}
          flow={cmdMenu.flow}
          extraSections={commandSections}
          hideEffects={consoleMode}
          placeholder={
            consoleMode ? 'Search panels and problems…' : 'Search panels, effects, problems…'
          }
          onClose={() => setCmdMenu(null)}
        />
      )}
    </>
  );
}

interface CanvasStageEmptyStateProps {
  consoleMode: boolean;
  /** Offer "Restore starter panels" (problem canvases in visualize mode). */
  canRestoreStarters: boolean;
  onRestoreStarters: () => void;
}

function CanvasStageEmptyState({
  consoleMode,
  canRestoreStarters,
  onRestoreStarters,
}: CanvasStageEmptyStateProps) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <div
        className={cn(
          'flex flex-col items-center gap-2 rounded-lg border border-border-default bg-overlay px-4 py-3 text-foreground-light shadow-theme-md',
          chromeText.base,
        )}
      >
        <p>
          {consoleMode
            ? 'Empty studio — double-click anywhere (or press A) to add panels and problems.'
            : 'Empty canvas — double-click anywhere to add panels, effects, and problems.'}
        </p>
        {canRestoreStarters && (
          <button
            tabIndex={0}
            type="button"
            onClick={onRestoreStarters}
            className="pointer-events-auto rounded-full bg-accent px-3 py-1 text-[length:var(--fs-xs)] font-semibold text-[var(--accent-contrast)]"
          >
            Restore starter panels
          </button>
        )}
      </div>
    </div>
  );
}

interface CanvasStageBoardProps {
  stageRef: RefObject<HTMLDivElement | null>;
  consoleMode: boolean;
  present: boolean;
  /** A palette/library item is being dragged over the board. */
  dragOver: boolean;
  onPointerMove: PointerEventHandler<HTMLDivElement>;
  onDoubleClick: StageEditing['onPaneDoubleClick'];
  onDropCapture: ReturnType<typeof useInterviewConsoleEffects>['onPrepDropCapture'];
  consoleDropCell: StageEditing['consoleDropCell'];
  lock: boolean;
  onUnlock: () => void;
  menu: CommandPalette['menu'];
  setMenu: CommandPalette['setMenu'];
  cmdMenu: CommandPalette['cmdMenu'];
  setCmdMenu: CommandPalette['setCmdMenu'];
  commandSections: CommandPalette['commandSections'];
  /** Narrow prep viewport: the linear prep fallback replaces the docked board. */
  showPrepFallback: boolean;
  isEmpty: boolean;
  canRestoreStarters: boolean;
  onRestoreStarters: () => void;
  /** The React Flow instance. */
  children: ReactNode;
}

/** The board surface: the flow instance plus every overlay positioned over it. */
export function CanvasStageBoard({
  stageRef,
  consoleMode,
  present,
  dragOver,
  onPointerMove,
  onDoubleClick,
  onDropCapture,
  consoleDropCell,
  lock,
  onUnlock,
  menu,
  setMenu,
  cmdMenu,
  setCmdMenu,
  commandSections,
  showPrepFallback,
  isEmpty,
  canRestoreStarters,
  onRestoreStarters,
  children,
}: CanvasStageBoardProps) {
  return (
    <div
      ref={stageRef}
      // The console is a docked dashboard of forms and lists, not a
      // keyboard-driven graph — role="application" there would strip the
      // screen-reader virtual cursor off every panel's prose.
      role={consoleMode ? 'group' : 'application'}
      aria-label={consoleMode ? 'Collaboration board' : 'Algorithm visualization canvas'}
      onPointerMove={onPointerMove}
      onDoubleClick={onDoubleClick}
      onDropCapture={onDropCapture}
      data-present={present || undefined}
      className={cn(
        'relative min-h-0 flex-1 bg-bg',
        present && 'canvas-stage--present',
        consoleMode && 'canvas-console',
        dragOver && 'ring-2 ring-inset ring-good/40',
      )}
    >
      {children}

      {consoleMode && consoleDropCell && <CanvasStageDropTarget cell={consoleDropCell} />}

      {lock && <CanvasStageLockOverlay onUnlock={onUnlock} />}

      <MemoTracePreviewPanel />

      {!present && (
        <CanvasStageMenus
          consoleMode={consoleMode}
          menu={menu}
          setMenu={setMenu}
          cmdMenu={cmdMenu}
          setCmdMenu={setCmdMenu}
          commandSections={commandSections}
        />
      )}

      {present && <LaserPointer host={stageRef} />}

      {showPrepFallback && <PrepLinearFallback />}

      <MemoGuestNameGate />

      {isEmpty && (
        <CanvasStageEmptyState
          consoleMode={consoleMode}
          canRestoreStarters={canRestoreStarters}
          onRestoreStarters={onRestoreStarters}
        />
      )}
    </div>
  );
}
