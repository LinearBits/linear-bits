import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { DndContext, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { KeyboardIcon, LightbulbIcon, RotateCcwIcon, ScanEyeIcon } from 'lucide-react';
import './reassemble-puzzle.css';
import type { CodePiece } from './code/index';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@linearbits/design/ui/cn';
// The leaf, not the `@/lib/editor` barrel: the barrel re-exports editorSetup and
// with it every CodeMirror package (~237 KB gzip) for this one boolean.
import { pieceHasEntrySignature } from './internal/snippetMeta';
import { CodeBlueprintOverlay } from './CodeBlueprintOverlay';
import { CodeBlueprintPanel } from './CodeBlueprintPanel';
import { PuzzlePieceShell } from './PuzzlePieceShell';
import { DraggableTrayPiece } from './DraggableTrayPiece';
import { AssembledDropZone } from './AssembledDropZone';
import { useReassembleLogic } from './hooks/useReassembleLogic';
import { useTrayPointerDrag } from './hooks/useTrayPointerDrag';
import { useTrayFitScale } from './hooks/useTrayFitScale';
import { countLabel } from './internal/plural';

export interface ReassemblePaneProps {
  pieces: CodePiece[];
  lang?: string;
  variant?: 'default' | 'mobile';
  initialPlacedIds?: string[];
  initialTrayIds?: string[];
  initialMistakes?: number;
  /** Open the solution blueprint on mount — study the assembled code first. */
  initialBlueprint?: boolean;
  onComplete: (placed: CodePiece[], mistakes: number) => void;
  onProgress?: (placedIds: string[], trayIds: string[], mistakes: number) => void;
  /** Wrong piece clears the assembled area and reshuffles the tray (mobile rebuild step). */
  resetOnWrong?: boolean;
  /**
   * Solution and tray sit in two columns with their own heads. The stacked
   * layout stays the default for the canvas assemble panel and mobile.
   */
  columns?: boolean;
  className?: string;
}

function BarIconButton({
  title,
  active,
  ariaExpanded,
  ariaHasPopup,
  onClick,
  children,
}: {
  title: string;
  active?: boolean;
  ariaExpanded?: boolean;
  ariaHasPopup?: 'dialog' | 'menu' | 'listbox' | 'tree' | 'grid' | true;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Tooltip label={title}>
      <button
        tabIndex={0}
        type="button"
        aria-label={title}
        aria-pressed={ariaHasPopup ? undefined : active}
        aria-expanded={ariaExpanded}
        aria-haspopup={ariaHasPopup}
        className={cn(
          'nodrag reassemble-bar-btn grid h-6 w-6 shrink-0 place-items-center rounded-md transition-colors',
          active ? 'bg-accentbg text-accent' : 'text-ink3 hover:bg-panel2 hover:text-ink',
        )}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
      >
        {children}
      </button>
    </Tooltip>
  );
}

export function ReassemblePane({
  pieces,
  lang = 'go',
  variant = 'default',
  initialPlacedIds,
  initialTrayIds,
  initialMistakes = 0,
  initialBlueprint = false,
  onComplete,
  onProgress,
  resetOnWrong = false,
  columns = false,
  className,
}: ReassemblePaneProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const assembledRef = useRef<HTMLDivElement>(null);
  const cheatRef = useRef<HTMLDivElement>(null);
  const [showCheatSheet, setShowCheatSheet] = useState(false);

  const {
    placed,
    tray,
    mistakes,
    wrongId,
    showHint,
    setShowHint,
    showOverview,
    setShowOverview,
    selectedIdx,
    setSelectedIdx,
    dragOver,
    setDragOver,
    completing,
    lastPlacedId,
    liveMessage,
    expected,
    done,
    progressPct,
    mobileWrap,
    mobileTrayColumns,
    reset,
    tryPlace,
    onDndDragStart,
    onDndDragOver,
    onDndDragEnd,
    onDndDragCancel,
  } = useReassembleLogic({
    pieces,
    variant,
    initialMistakes,
    initialBlueprint,
    onComplete,
    resetOnWrong,
    rootRef,
    assembledRef,
    ...(initialPlacedIds ? { initialPlacedIds } : {}),
    ...(initialTrayIds ? { initialTrayIds } : {}),
    ...(onProgress ? { onProgress } : {}),
  });

  const {
    pointerGhost,
    ghostElRef,
    onTrayPointerDown,
    onTrayPointerMove,
    finishTrayPointer,
    cancelTrayPointer,
    isDraggingPiece,
  } = useTrayPointerDrag({
    variant,
    assembledRef,
    onPlace: tryPlace,
    setDragOver,
  });

  // A mobile tray drag re-renders the pane on every pointer sample; the
  // per-line signature scan only depends on the pieces, so run it once.
  const signatureIds = useMemo(
    () => new Set(pieces.filter((p) => pieceHasEntrySignature(p.code, lang)).map((p) => p.id)),
    [pieces, lang],
  );

  useEffect(() => {
    if (!showCheatSheet) return;
    const onDoc = (e: MouseEvent) => {
      const target = e.target;
      if (target instanceof Node && cheatRef.current && !cheatRef.current.contains(target)) {
        setShowCheatSheet(false);
      }
    };
    // Escape closes the popover (the pane's own Escape only owns the blueprint).
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowCheatSheet(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [showCheatSheet]);

  const trayRef = useRef<HTMLDivElement>(null);
  const trayKey = `${tray.map((p) => p.id).join('|')}:${showHint ? 1 : 0}:${done ? 1 : 0}`;
  // The Run stage fits its own columns (one tray column, scaled to the pane).
  // The canvas tray still shrinks with --tray-fit, and stops before the pieces
  // collapse into an unreadable grid.
  useTrayFitScale(trayRef, !mobileWrap && !(columns && variant !== 'mobile'), trayKey);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const renderTrayPiece = (p: CodePiece, i: number) => {
    const optionLabel = `Block ${i + 1} of ${tray.length}: ${p.role}`;
    const shell = (
      <div
        role="option"
        aria-label={optionLabel}
        aria-selected={selectedIdx === i}
        tabIndex={0}
        onPointerDown={variant === 'mobile' ? (e) => onTrayPointerDown(e, p, i) : undefined}
        onPointerMove={variant === 'mobile' ? onTrayPointerMove : undefined}
        onPointerUp={variant === 'mobile' ? (e) => finishTrayPointer(e, p, i) : undefined}
        onPointerCancel={variant === 'mobile' ? cancelTrayPointer : undefined}
        // Enter is owned by the pane-root native keydown listener, which React
        // delegation runs *before* this handler — handling it here too placed
        // twice and charged two mistakes for one keypress.
        onKeyDown={(e) => {
          if (e.key !== ' ') return;
          e.preventDefault();
          setSelectedIdx(i);
          tryPlace(p);
        }}
        className={cn(
          'piece tray-piece nodrag',
          wrongId === p.id && 'shake-wrong',
          selectedIdx === i && 'tray-piece-selected',
          isDraggingPiece(p.id) && 'tray-piece-dragging',
          signatureIds.has(p.id) && 'tray-piece-signature-entry',
          !mobileWrap && tray.length % 2 === 1 && i === tray.length - 1 && 'tray-piece-span',
        )}
        onClick={variant === 'mobile' ? undefined : () => tryPlace(p)}
        onFocus={() => setSelectedIdx(i)}
      >
        {variant !== 'mobile' && (
          <span className="tray-piece-key" aria-hidden>
            {i < 9 ? i + 1 : '·'}
          </span>
        )}
        <PuzzlePieceShell piece={p} lang={lang} wrap={!mobileWrap} mode="tray" />
      </div>
    );

    if (variant === 'mobile') return <div key={p.id}>{shell}</div>;
    return (
      <DraggableTrayPiece key={p.id} id={p.id}>
        {shell}
      </DraggableTrayPiece>
    );
  };

  const splitColumns = columns && variant !== 'mobile';

  const assembledZone = (
    <AssembledDropZone
      innerRef={assembledRef}
      active={dragOver}
      className={cn(
        'assembled nodrag',
        placed.length > 0 && 'blk-board',
        placed.length === 0 && !done && 'assembled-has-empty',
        completing && 'assembled-complete-flash',
      )}
    >
      {placed.length === 0 && !done && (
        <div className="assembled-empty">
          {!splitColumns && (
            <span className="assembled-empty-chevron" aria-hidden>
              ↑
            </span>
          )}
          <span>Drop blocks here in source order</span>
        </div>
      )}
      {placed.map((p) => (
        <div
          key={p.id}
          className={cn('blk-row piece placed', lastPlacedId === p.id && 'placed-enter')}
        >
          <PuzzlePieceShell piece={p} lang={lang} wrap={!mobileWrap} mode="placed" />
        </div>
      ))}
      {!done && expected && (
        <div className="next-slot" aria-hidden>
          <span className="next-slot-text">next block…</span>
        </div>
      )}
      {done && (
        <div className="assembled-done">
          Rebuilt the full solution with {mistakes} mistake{mistakes === 1 ? '' : 's'}.
        </div>
      )}
    </AssembledDropZone>
  );

  const trayZone = (
    <div className="reassemble-tray-wrap">
      {showHint && expected && (
        <div role="status" className="hint-line">
          next: {expected.role}
        </div>
      )}
      <div
        ref={trayRef}
        className={cn('tray tray-grid', mobileWrap && 'tray-grid-balanced')}
        role="listbox"
        aria-label="Code block tray"
      >
        {mobileTrayColumns
          ? mobileTrayColumns.map((col, ci) => (
              <div key={ci} className="tray-column">
                {col.map(({ piece, index }) => renderTrayPiece(piece, index))}
              </div>
            ))
          : tray.map((p, i) => renderTrayPiece(p, i))}
      </div>
    </div>
  );

  const content = (
    <>
      <div className="reassemble-sr-only" aria-live="assertive" aria-atomic="true">
        {liveMessage}
      </div>
      <div className="reassemble-bar" aria-live="polite" data-noswipe>
        <div className="reassemble-progress-wrap">
          <div
            role="progressbar"
            aria-label="Puzzle assembly progress"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="reassemble-progress-track"
          >
            <div
              className={cn('reassemble-progress-fill', done && 'reassemble-progress-done')}
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="progress-count">
            {placed.length}/{pieces.length}
          </span>
        </div>
        <Tooltip label="Mistakes in this rebuild">
          <span
            className="mistakes-pill"
            aria-label={`${countLabel(mistakes, 'mistake')} in this rebuild`}
          >
            {mistakes} err
          </span>
        </Tooltip>
        <BarIconButton
          title={showOverview ? 'Hide blueprint (B)' : 'Show blueprint (B)'}
          active={showOverview}
          onClick={() => setShowOverview((v) => !v)}
        >
          <ScanEyeIcon className="h-3.5 w-3.5" />
        </BarIconButton>
        {!done && (
          <>
            <BarIconButton
              title={showHint ? 'Hide hint (H)' : 'Hint (H)'}
              active={showHint}
              onClick={() => setShowHint((h) => !h)}
            >
              <LightbulbIcon className="h-3.5 w-3.5" />
            </BarIconButton>
            <BarIconButton title="Start over with a new shuffle (R)" onClick={reset}>
              <RotateCcwIcon className="h-3.5 w-3.5" />
            </BarIconButton>
            {variant !== 'mobile' && (
              <div ref={cheatRef} className="relative">
                <BarIconButton
                  title="Keyboard shortcuts"
                  active={showCheatSheet}
                  ariaExpanded={showCheatSheet}
                  ariaHasPopup="dialog"
                  onClick={() => setShowCheatSheet((v) => !v)}
                >
                  <KeyboardIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </BarIconButton>
                {showCheatSheet && (
                  <div
                    className="cheat-sheet nodrag"
                    role="dialog"
                    aria-modal="false"
                    aria-label="Keyboard shortcuts"
                  >
                    <div className="cheat-row">
                      <kbd>1–9</kbd> select block
                    </div>
                    <div className="cheat-row">
                      <kbd>Enter</kbd> place selected
                    </div>
                    <div className="cheat-row">
                      <kbd>H</kbd> toggle hint
                    </div>
                    <div className="cheat-row">
                      <kbd>B</kbd> blueprint overlay
                    </div>
                    <div className="cheat-row">
                      <kbd>Esc</kbd> close blueprint
                    </div>
                    <div className="cheat-row">
                      <kbd>R</kbd> start over
                    </div>
                    <div className="cheat-row">Click or drag to place</div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div
        className={cn(
          'reassemble-body flex min-h-0 flex-1 flex-col',
          mobileWrap && 'reassemble-body--scroll',
          splitColumns && 'reassemble-body--columns',
        )}
      >
        {splitColumns ? (
          <section className="reassemble-col reassemble-col--solution" aria-label="Solution">
            <div className="reassemble-col-head">Solution</div>
            {assembledZone}
          </section>
        ) : (
          assembledZone
        )}

        {!done &&
          (splitColumns ? (
            <section className="reassemble-col reassemble-col--tray" aria-label="Tray">
              <div className="reassemble-col-head">Tray</div>
              {trayZone}
            </section>
          ) : (
            trayZone
          ))}
      </div>

      {pointerGhost &&
        createPortal(
          <div
            ref={ghostElRef}
            className="piece piece-drag-ghost"
            style={{
              left: 0,
              top: 0,
              width: pointerGhost.width,
              transform: `translate3d(${pointerGhost.initialX}px, ${pointerGhost.initialY}px, 0) translate(-50%, -50%) scale(1.03)`,
            }}
            aria-hidden
          >
            <PuzzlePieceShell
              piece={pointerGhost.piece}
              lang={lang}
              wrap={!mobileWrap}
              mode="ghost"
            />
          </div>,
          document.body,
        )}

      {/* Mobile deals the blueprint as an in-card panel (the CSS shrinks the
          tray around it); the full-page modal stays desktop-only. */}
      {showOverview && variant === 'mobile' && (
        <CodeBlueprintPanel
          pieces={pieces}
          lang={lang}
          wrap
          inline
          onClose={() => setShowOverview(false)}
        />
      )}
      {showOverview && variant !== 'mobile' && (
        <CodeBlueprintOverlay
          pieces={pieces}
          lang={lang}
          wrap={false}
          onClose={() => setShowOverview(false)}
        />
      )}
    </>
  );

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      className={cn(
        'code-studio-reassemble flex min-h-0 flex-1 flex-col outline-none',
        mobileWrap && 'code-studio-reassemble--mobile',
        className,
      )}
      aria-label="Reassemble code blocks in source order"
    >
      {variant === 'mobile' ? (
        content
      ) : (
        <DndContext
          sensors={sensors}
          onDragStart={onDndDragStart}
          onDragOver={onDndDragOver}
          onDragEnd={onDndDragEnd}
          onDragCancel={onDndDragCancel}
        >
          {content}
        </DndContext>
      )}
    </div>
  );
}
