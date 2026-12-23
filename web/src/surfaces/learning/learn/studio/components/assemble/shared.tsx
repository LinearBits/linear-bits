import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  CheckIcon,
  GripVerticalIcon,
  LockIcon,
  RotateCcwIcon,
} from 'lucide-react';
import { HighlightedCode } from '@/components/code/HighlightedCode';
import { cn } from '@/lib/utils/cn';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import { shuffle } from '@/lib/utils/shuffle';
import { Btn, Chip, Label, Meter, nodeText } from '@/surfaces/collaboration/canvas';
import {
  useCodeStudioContent,
  useCodeStudioPhase,
} from '@/surfaces/learning/learn/studio/hooks/useCodeStudio';
import type { CodePiece } from '@/lib/code';
import { blockKind, BLOCK_META, dedentForDisplay } from '@/lib/code';
import { useAssembleMode } from './assembleModeContext';
import { SortableGrip, SortableRow, reorderIds } from '@/lib/dnd';

/* ----------------------------- shared helpers ----------------------------- */

/** The 6px pointer activation distance lets clicks on nested move buttons register without starting a drag. */
function useAssembleSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}

/** Shuffle that avoids returning the already-correct order for short lists. */
function scramble(ids: string[]): string[] {
  if (ids.length < 2) return ids.slice();
  let s = shuffle(ids);
  let guard = 0;
  while (s.every((id, i) => id === ids[i]) && guard++ < 8) s = shuffle(ids);
  return s;
}

/** VS Code–colored snippet for Assemble drills (lazy Shiki). */
export function AssembleCode({ code, indent = 0 }: { code: string; indent?: number }) {
  const { code: variant } = useCodeStudioContent();
  const lang = variant?.lang ?? DEFAULT_PROGRAMMING_LANGUAGE;
  const display = dedentForDisplay(code).replace(/\t/g, '  ');
  return (
    <div
      className={cn('assemble-code-wrap min-w-0', nodeText.tight)}
      style={indent ? { paddingLeft: `${indent * 10}px` } : undefined}
    >
      <HighlightedCode code={display} lang={lang} className="assemble-code" />
    </div>
  );
}

export function SolvedBanner({ label }: { label: string }) {
  const { markSolved } = useAssembleMode();
  useEffect(() => markSolved(), [markSolved]);
  return (
    <div
      className={cn(
        'assemble-solved-banner flex items-center gap-2 rounded-md border border-good/60 bg-goodbg/50 px-2.5 py-1.5 text-good',
        nodeText.tight,
      )}
    >
      <CheckIcon className="h-4 w-4" /> {label}
    </div>
  );
}

function StepBtn({
  dir,
  disabled,
  onClick,
}: {
  dir: 'up' | 'down';
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={dir === 'up' ? 'Move step up' : 'Move step down'}
      className="assemble-step-btn nodrag grid h-4 w-4 place-items-center rounded text-ink3 transition-colors hover:bg-panel2 hover:text-ink disabled:opacity-30"
    >
      {dir === 'up' ? <ArrowUpIcon className="h-3 w-3" /> : <ArrowDownIcon className="h-3 w-3" />}
    </button>
  );
}

export function OrderBoard({
  correctIds,
  byId,
  renderRow,
  resetSig,
  onSolved,
  footer,
}: {
  correctIds: string[];
  byId?: ReadonlyMap<string, CodePiece>;
  renderRow: (id: string, info: { pos: number; correct: boolean }) => ReactNode;
  /** When this string changes, the board reshuffles (e.g. problem / language switch). */
  resetSig: string;
  onSolved?: () => void;
  footer?: (info: {
    solved: boolean;
    correctCount: number;
    total: number;
    reshuffle: () => void;
  }) => ReactNode;
}) {
  const [order, setOrder] = useState<string[]>(() => scramble(correctIds));
  const prev = useRef(resetSig);
  useEffect(() => {
    if (prev.current !== resetSig) {
      prev.current = resetSig;
      setOrder(scramble(correctIds));
    }
  }, [resetSig, correctIds]);

  const sensors = useAssembleSensors();
  const move = (id: string, delta: number) =>
    setOrder((o) => {
      const i = o.indexOf(id);
      const j = i + delta;
      if (i < 0 || j < 0 || j >= o.length) return o;
      const n = o.slice();
      const left = n[i]!;
      const right = n[j]!;
      n[i] = right;
      n[j] = left;
      return n;
    });
  const onDragEnd = (event: DragEndEvent) => setOrder((o) => reorderIds(o, event));

  const isSlotCorrect = (id: string, pos: number): boolean => {
    const expectedId = correctIds[pos];
    if (expectedId === undefined) return false;
    if (expectedId === id) return true;
    const gotPiece = byId?.get(id);
    const expPiece = byId?.get(expectedId);
    return gotPiece !== undefined && expPiece !== undefined && gotPiece.code === expPiece.code;
  };

  const correctCount = order.filter((id, i) => isSlotCorrect(id, i)).length;
  const solved = correctCount === correctIds.length && correctIds.length > 0;
  const solvedRef = useRef(false);
  useEffect(() => {
    if (solved && !solvedRef.current) {
      solvedRef.current = true;
      onSolved?.();
    }
    if (!solved) solvedRef.current = false;
  }, [solved, onSolved]);

  return (
    <div className="assemble-order-board flex min-h-0 flex-1 flex-col gap-2">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <div className="assemble-order-list min-h-0 flex-1 overflow-y-auto flex flex-col gap-1">
            {order.map((id, pos) => {
              const correct = isSlotCorrect(id, pos);
              return (
                <SortableRow
                  key={id}
                  id={id}
                  handle
                  className={cn(
                    'assemble-order-row flex items-stretch gap-1.5 rounded-md border transition-colors',
                    correct
                      ? 'assemble-order-row--correct border-good/60 bg-goodbg/40'
                      : 'assemble-order-row--idle border-edge bg-panel2/50 hover:border-accent/50',
                  )}
                >
                  <SortableGrip className="assemble-order-grip flex shrink-0 cursor-grab flex-col items-center justify-center gap-0.5 rounded-l-md border-r border-edge px-1 py-1">
                    <StepBtn dir="up" disabled={pos === 0} onClick={() => move(id, -1)} />
                    <span className={cn('font-mono tabular-nums text-ink3', nodeText['2xs'])}>
                      {pos + 1}
                    </span>
                    <StepBtn
                      dir="down"
                      disabled={pos === order.length - 1}
                      onClick={() => move(id, 1)}
                    />
                  </SortableGrip>
                  <div className="assemble-order-content min-w-0 flex-1 py-1.5 pr-2">
                    {renderRow(id, { pos, correct })}
                  </div>
                  {/* Correctness was carried by icon shape and colour alone, which
                      is invisible to a screen reader and ambiguous to a learner who
                      cannot separate the green check from the grey grip. */}
                  <span className="assemble-order-status grid w-5 shrink-0 place-items-center text-ink3">
                    {correct ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5 text-good" aria-hidden />
                        <span className="sr-only">In the right place</span>
                      </>
                    ) : (
                      <>
                        <GripVerticalIcon className="h-3.5 w-3.5 opacity-40" aria-hidden />
                        <span className="sr-only">Not in place yet</span>
                      </>
                    )}
                  </span>
                </SortableRow>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>
      {footer ? (
        <div className="assemble-mode-footer shrink-0">
          {footer({
            solved,
            correctCount,
            total: correctIds.length,
            reshuffle: () => setOrder(scramble(correctIds)),
          })}
        </div>
      ) : null}
    </div>
  );
}

function PuzzleBlock({
  piece,
  pos,
  correct,
  onUp,
  onDown,
}: {
  piece: CodePiece;
  pos: number;
  correct: boolean;
  onUp?: () => void;
  onDown?: () => void;
}) {
  const meta = BLOCK_META[blockKind(piece)];
  const Icon = meta.icon;
  return (
    <div
      className={cn('assemble-puzzle-block blk', meta.shape)}
      style={
        {
          '--blk-stroke': meta.stroke,
          '--blk-face': meta.bg,
        } as CSSProperties
      }
    >
      <div className="blk-face">
        <div className="assemble-puzzle-block__head mb-1 flex items-center gap-1.5">
          <SortableGrip className="flex shrink-0 cursor-grab">
            <GripVerticalIcon className="h-3 w-3 opacity-70" style={{ color: meta.stroke }} />
          </SortableGrip>
          <span
            className={cn('font-mono tabular-nums', nodeText['2xs'])}
            style={{ color: meta.text }}
          >
            {pos + 1}
          </span>
          <Icon className="h-3 w-3 shrink-0" style={{ color: meta.text }} />
          <span
            className={cn('font-semibold uppercase tracking-[0.08em]', nodeText['2xs'])}
            style={{ color: meta.text }}
          >
            {correct ? 'locked' : meta.label}
          </span>
          <span className="flex-1" />
          {correct ? (
            <LockIcon className="h-3 w-3 shrink-0 text-good" />
          ) : (
            <span className="flex items-center gap-0.5">
              <button
                tabIndex={!onUp ? -1 : 0}
                type="button"
                disabled={!onUp}
                onClick={onUp}
                className="nodrag blk-step"
                aria-label="Move up"
              >
                <ArrowUpIcon className="h-3 w-3" />
              </button>
              <button
                tabIndex={!onDown ? -1 : 0}
                type="button"
                disabled={!onDown}
                onClick={onDown}
                className="nodrag blk-step"
                aria-label="Move down"
              >
                <ArrowDownIcon className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
        <AssembleCode code={piece.code} />
      </div>
    </div>
  );
}

export function BlocksMode() {
  const { reference } = useCodeStudioContent();
  const { pieces } = useCodeStudioPhase();
  // Non-null by parent invariant: AssembleModes renders an EmptyState and
  // never mounts this mode while `pieces` is null.
  const resolved = pieces!;
  const correctIds = useMemo(() => resolved.map((p) => p.id), [resolved]);
  const byId = useMemo(() => new Map(resolved.map((p) => [p.id, p])), [resolved]);
  // Keyed on the ids themselves, not their count: two variants can split into
  // the same number of pieces, and an order kept across them would name pieces
  // that are gone. A remount also reshuffles before the first stale render,
  // which a reset effect cannot.
  return (
    <BlocksBoard
      key={`${reference.length}:${correctIds.join('|')}`}
      correctIds={correctIds}
      byId={byId}
    />
  );
}

function BlocksBoard({
  correctIds,
  byId,
}: {
  correctIds: string[];
  byId: ReadonlyMap<string, CodePiece>;
}) {
  const [order, setOrder] = useState<string[]>(() => scramble(correctIds));

  const isBlockCorrect = (id: string, pos: number): boolean => {
    const expectedId = correctIds[pos];
    if (expectedId === undefined) return false;
    return expectedId === id || byId.get(id)?.code === byId.get(expectedId)?.code;
  };

  // A block in its source slot is shown locked, so moves and drags step over it
  // instead of swapping it out of place.
  const sensors = useAssembleSensors();
  const move = (id: string, delta: number) =>
    setOrder((o) => {
      const i = o.indexOf(id);
      if (i < 0) return o;
      let j = i + delta;
      while (j >= 0 && j < o.length && isBlockCorrect(o[j]!, j)) j += delta;
      if (j < 0 || j >= o.length) return o;
      const n = o.slice();
      const left = n[i]!;
      const right = n[j]!;
      n[i] = right;
      n[j] = left;
      return n;
    });
  const onDragEnd = (event: DragEndEvent) =>
    setOrder((o) => {
      const free = o.filter((id, i) => !isBlockCorrect(id, i));
      const next = reorderIds(free, event);
      if (next === free) return o;
      let k = 0;
      return o.map((id, i) => (isBlockCorrect(id, i) ? id : next[k++]!));
    });

  const locked = order.map((id, i) => isBlockCorrect(id, i));
  const firstFree = locked.indexOf(false);
  const lastFree = locked.lastIndexOf(false);
  const correctCount = locked.filter(Boolean).length;
  const solved = correctCount === correctIds.length && correctIds.length > 0;

  return (
    <div className="assemble-mode assemble-mode--blocks flex min-h-0 flex-1 flex-col gap-2.5">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <div className="assemble-block-board blk-board nodrag nopan min-h-0 flex-1 overflow-y-auto pt-1.5">
            {order.map((id, pos) => {
              const correct = locked[pos]!;
              return (
                <SortableRow
                  key={id}
                  id={id}
                  handle
                  className={cn('blk-row', correct && 'blk-row--correct')}
                >
                  <PuzzleBlock
                    piece={byId.get(id)!}
                    pos={pos}
                    correct={correct}
                    {...(pos > firstFree ? { onUp: () => move(id, -1) } : {})}
                    {...(pos < lastFree ? { onDown: () => move(id, 1) } : {})}
                  />
                </SortableRow>
              );
            })}
          </div>
        </SortableContext>
      </DndContext>
      <div className="assemble-mode-footer shrink-0 flex flex-col gap-1.5">
        <Meter value={correctCount} max={correctIds.length} tone={solved ? 'good' : 'accent'} />
        {solved ? (
          <SolvedBanner label="Every block locked in source order — nicely done." />
        ) : (
          <Btn
            size="xs"
            variant="ghost"
            icon={<RotateCcwIcon className="h-3.5 w-3.5" />}
            onClick={() => setOrder(scramble(correctIds))}
          >
            Shuffle
          </Btn>
        )}
      </div>
    </div>
  );
}

export function BlanksMode() {
  const { reference } = useCodeStudioContent();
  const { pieces } = useCodeStudioPhase();
  // Non-null by parent invariant: AssembleModes renders an EmptyState and
  // never mounts this mode while `pieces` is null.
  const resolved = pieces!;
  const [filled, setFilled] = useState<(string | null)[]>(() => resolved.map(() => null));
  // The tray used to list pieces in source order, and a click fills the first
  // empty slot — so taking the top tray piece every time solved the drill.
  const [trayOrder, setTrayOrder] = useState<string[]>(() => scramble(resolved.map((p) => p.id)));
  const [sel, setSel] = useState<number | null>(null);
  const [wrong, setWrong] = useState<number | null>(null);
  const wrongTimer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (wrongTimer.current !== null) window.clearTimeout(wrongTimer.current);
    },
    [],
  );
  useEffect(() => {
    setFilled(resolved.map(() => null));
    setTrayOrder(scramble(resolved.map((p) => p.id)));
    setSel(null);
  }, [reference, resolved]);

  const byId = useMemo(() => new Map(resolved.map((p) => [p.id, p])), [resolved]);
  // Until the reset effect reshuffles for a new piece set, fall back to it as given.
  const trayIds =
    trayOrder.length === resolved.length && trayOrder.every((id) => byId.has(id))
      ? trayOrder
      : resolved.map((p) => p.id);
  const tray = trayIds
    .map((id) => byId.get(id))
    .filter((piece): piece is CodePiece => piece !== undefined && !filled.includes(piece.id));
  const place = (pieceId: string) => {
    // A selected slot that is already filled cannot take another piece.
    const slot = sel !== null && filled[sel] === null ? sel : filled.findIndex((f) => f === null);
    if (slot < 0) return;
    const target = resolved[slot];
    const picked = byId.get(pieceId);
    if (!target || !picked) return;
    if (target.id === pieceId || target.code === picked.code) {
      setFilled((f) => f.map((x, i) => (i === slot ? pieceId : x)));
      setSel(null);
    } else {
      setWrong(slot);
      if (wrongTimer.current !== null) window.clearTimeout(wrongTimer.current);
      wrongTimer.current = window.setTimeout(() => setWrong(null), 350);
    }
  };
  const done = filled.filter(Boolean).length;

  return (
    <div className="assemble-mode assemble-mode--blanks flex flex-col gap-3 lg:flex-row">
      <div className="assemble-blanks-skeleton flex min-w-0 flex-1 flex-col gap-1.5">
        <Label>Skeleton</Label>
        {resolved.map((p, i) => {
          const got = filled[i];
          return (
            <button
              tabIndex={0}
              key={p.id}
              type="button"
              onClick={() => setSel(i)}
              className={cn(
                'assemble-blank-slot nodrag rounded-md border px-2 py-1.5 text-left transition-colors',
                got
                  ? 'assemble-blank-slot--filled border-good/60 bg-goodbg/40'
                  : sel === i
                    ? 'assemble-blank-slot--selected border-accent bg-accentbg/50'
                    : 'assemble-blank-slot--empty border-dashed border-edge bg-panel2/40 hover:border-accent/60',
                wrong === i && 'assemble-blank-slot--wrong animate-pulse border-bad bg-badbg/50',
              )}
            >
              <div className="mb-0.5 flex items-center gap-1.5">
                <span className={cn('font-mono text-ink3', nodeText['2xs'])}>{i + 1}</span>
                <Chip tone={got ? 'good' : 'muted'} mono>
                  {p.role}
                </Chip>
              </div>
              {got ? (
                <AssembleCode code={p.code} />
              ) : (
                <span className={cn('text-ink3', nodeText.xs)}>empty</span>
              )}
            </button>
          );
        })}
        <Meter
          value={done}
          max={resolved.length}
          tone={done === resolved.length ? 'good' : 'accent'}
        />
      </div>
      <div className="assemble-blanks-tray flex w-full shrink-0 flex-col gap-1.5 lg:w-[44%]">
        <Label>Tray</Label>
        {tray.length === 0 ? (
          <SolvedBanner label="All blocks placed." />
        ) : (
          tray.map((p) => (
            <button
              tabIndex={0}
              key={p.id}
              type="button"
              onClick={() => place(p.id)}
              className="assemble-tray-code-block nodrag rounded-md border border-edge bg-panel2/50 px-2 py-1.5 text-left transition-colors hover:border-accent"
            >
              <AssembleCode code={p.code} />
            </button>
          ))
        )}
      </div>
    </div>
  );
}
