import { useLayoutEffect, type PointerEvent, type RefObject } from 'react';
import { useResizeSplit } from '@/lib/hooks/useResizeSplit';
import type { RunSplitLimits } from './runWorkspaceLayout';

/**
 * One draggable divider of the run workspace.
 *
 * The position goes straight onto the workspace as a custom property while the
 * pointer moves, and to React only when the drag settles: re-rendering the stage
 * per frame would drag the editor and every console pane along with it.
 */
export function RunSplitHandle({
  workspaceRef,
  split,
  direction,
  label,
  pct,
  limits,
  onCommit,
}: {
  workspaceRef: RefObject<HTMLDivElement | null>;
  split: 'problem' | 'console';
  direction: 'horizontal' | 'vertical';
  label: string;
  pct: number;
  limits: RunSplitLimits;
  onCommit: (pct: number) => void;
}) {
  const { containerRef, splitPct, handleProps } = useResizeSplit({
    direction,
    splitPct: pct,
    onSplitPctChange: onCommit,
    minPct: limits.min,
    maxPct: limits.max,
    defaultPct: limits.default,
  });

  useLayoutEffect(() => {
    workspaceRef.current?.style.setProperty(`--run-split-${split}`, String(splitPct));
  }, [split, splitPct, workspaceRef]);

  return (
    <div
      {...handleProps}
      aria-label={label}
      className="tal-run__split nodrag"
      data-split={split}
      data-direction={direction}
      onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
        containerRef.current = workspaceRef.current;
        handleProps.onPointerDown(event);
      }}
    />
  );
}
