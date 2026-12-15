import { createContext, useMemo, type ReactNode, type Ref } from 'react';
import { Sparkles } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { DojoStep } from './DojoControlDock';
import { DojoShortcutsPopover } from './DojoShortcutsPopover';
import { DojoKeyboardHUD } from './DojoKeyboardHUD';

export interface DojoGuidedAction {
  key: string;
  label: string;
  action: string;
}

export interface DojoGuidedActionContextValue {
  guidedAction?: DojoGuidedAction | null | undefined;
  onExecuteGuidedAction?: ((key: string) => void) | undefined;
}

export const DojoGuidedActionContext = createContext<DojoGuidedActionContextValue>({});

function DojoGuidedActionChip({
  guidedAction,
  onExecuteGuidedAction,
  className,
}: {
  guidedAction: DojoGuidedAction;
  onExecuteGuidedAction: (key: string) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      className={cn(
        'dojo-guided-action inline-flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/15 px-3 py-1 text-xs font-semibold text-accent-ink hover:bg-accent/25 transition-all shadow-[0_0_12px_rgba(0,240,255,0.2)]',
        className,
      )}
      onClick={() => onExecuteGuidedAction(guidedAction.key)}
      aria-label={`Next Action: ${guidedAction.action} (${guidedAction.label || guidedAction.key})`}
      title={`Next Action: ${guidedAction.action} (${guidedAction.label || guidedAction.key})`}
    >
      <span className="flex items-center gap-1 font-mono uppercase tracking-wider text-[0.7rem] text-accent">
        <Sparkles className="h-3 w-3 shrink-0 animate-pulse text-accent" />
        Next Action
      </span>
      <span className="text-ink truncate max-w-[14rem]">{guidedAction.action}</span>
      <kbd className="rounded border border-accent/30 bg-surface/80 px-1.5 py-0.5 text-[0.65rem] font-mono font-bold text-accent">
        {guidedAction.label || guidedAction.key}
      </kbd>
    </button>
  );
}

/** Standard feedback line for a game's stage message slot — reserves height so
 *  the board never shifts when text appears/disappears. */
export function DojoMessage({
  children,
  tone = 'neutral',
  className,
}: {
  children?: ReactNode;
  tone?: 'neutral' | 'good' | 'bad' | 'accent';
  className?: string;
}) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={cn(
        'flex min-h-[1.75rem] w-full max-w-[var(--dojo-board-max,50rem)] items-center justify-center px-3 text-center text-xs sm:text-sm leading-snug',
        tone === 'bad' && 'text-bad',
        tone === 'good' && 'text-good',
        tone === 'accent' && 'text-accent-ink',
        tone === 'neutral' && 'text-ink2',
        className,
      )}
    >
      {children ?? ''}
    </p>
  );
}

export interface DojoStageProps {
  /** Compact level brief anchored at the top of the play column. */
  brief?: ReactNode;
  /** Chips / status row, anchored at the top of the stage. */
  status?: ReactNode;
  /** The board visualization — centered in an elevated surface card (default). */
  board: ReactNode;
  /** Status/feedback line below the board. */
  message?: ReactNode;
  /** Keyboard shortcuts — rendered in the compact shortcuts popover. */
  controlsSteps?: DojoStep[];
  /** On-screen keys; sits under the board in the play column. */
  touchPad?: ReactNode;
  /** Recommended next move / action to guide the player. */
  guidedAction?: DojoGuidedAction | null | undefined;
  /** Explicit callback when the guided action button is activated. */
  onExecuteGuidedAction?: ((key: string) => void) | undefined;
  /**
   * `surface` (default) wraps the board in the elevated `.dojo-board-surface`
   * card. `canvas` renders the board edge-to-edge with no card — for full-bleed
   * boards like the Vim xyflow canvas.
   */
  variant?: 'surface' | 'canvas';
  className?: string;
  /** The stage root; a game shell's `shakeRef` finds its shake markers under it. */
  rootRef?: Ref<HTMLDivElement>;
}

/**
 * The shared game stage: full-width play column (brief / status / board / message / touch pad)
 * with compact shortcuts popover and live keyboard HUD.
 */
export function DojoStage({
  brief,
  status,
  board,
  message,
  controlsSteps,
  touchPad,
  guidedAction,
  onExecuteGuidedAction,
  variant = 'surface',
  className,
  rootRef,
}: DojoStageProps) {
  const canvas = variant === 'canvas';
  const hasControls = (controlsSteps?.length ?? 0) > 0;

  const guidedContextValue = useMemo(
    () => ({ guidedAction, onExecuteGuidedAction }),
    [guidedAction, onExecuteGuidedAction],
  );

  return (
    <div ref={rootRef} className="dojo-stage-stack flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="dojo-stage-stack__play">
        <div
          className={cn(
            'dojo-stage grid min-h-0 min-w-0 flex-1 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto]',
            className,
          )}
        >
          <div className="dojo-stage__top dojo-stage__compact-header row-start-1 flex w-full min-w-0 shrink-0 items-center justify-between gap-2 px-3 py-1.5 empty:hidden">
            <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
              {brief}
              {status ? (
                <div className="dojo-stage__status flex min-w-0 flex-wrap items-center gap-1.5 empty:hidden">
                  {status}
                </div>
              ) : null}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {guidedAction && onExecuteGuidedAction ? (
                <DojoGuidedActionChip
                  guidedAction={guidedAction}
                  onExecuteGuidedAction={onExecuteGuidedAction}
                />
              ) : null}
              {hasControls ? (
                <DojoShortcutsPopover
                  steps={controlsSteps!}
                  guidedKey={guidedAction?.key}
                  className="shrink-0"
                />
              ) : null}
            </div>
          </div>
          <div
            data-dojo-scroll-region
            tabIndex={0}
            role="region"
            aria-label="Dojo playfield"
            onKeyDown={(event) => {
              if (event.target !== event.currentTarget) return;
              if ([' ', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) {
                event.stopPropagation();
              }
            }}
            className={cn(
              'dojo-stage__playfield row-start-2 relative grid min-h-0 place-items-center focus-visible:outline-none',
              canvas ? 'overflow-hidden p-1 min-[880px]:p-2' : 'overflow-auto px-2 py-2',
            )}
          >
            <DojoGuidedActionContext.Provider value={guidedContextValue}>
              {canvas ? (
                <div className="dojo-board-canvas relative h-full w-full min-h-0 min-w-0">
                  {board}
                </div>
              ) : (
                <div className="dojo-board-surface">{board}</div>
              )}
            </DojoGuidedActionContext.Provider>
          </div>
          <div className="dojo-stage__footer row-start-3 min-w-0 shrink-0 empty:hidden flex items-center justify-between px-3">
            <div className="dojo-stage__message flex-1">{message}</div>
            <DojoKeyboardHUD className="ml-auto" />
          </div>
        </div>
        {touchPad}
      </div>
    </div>
  );
}

export type { DojoStep };
