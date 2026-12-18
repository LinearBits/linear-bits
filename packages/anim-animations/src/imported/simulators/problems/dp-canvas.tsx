import { useMemo, type ReactNode } from 'react';
import {
  ArrayCanvas,
  Cell,
  Cells,
  Hopper,
  Lane,
  Track,
  replacedAt,
  useReplacedValues,
} from '../../prepSimulators/problems/array-canvas';
import './dp-canvas.css';

export { Cell, Cells, Hopper, Lane, Track, replacedAt, useReplacedValues };

export const DP_STEPS = [
  { id: 'base', label: 'Base' },
  { id: 'fill', label: 'Fill' },
  { id: 'done', label: 'Answer' },
] as const;

export function shownGrid(dp: readonly (readonly number[])[], empty = -1): (string | number)[][] {
  return dp.map((row) => row.map((value) => (value === empty ? '·' : value)));
}

export function neighborSources(
  cur: DpCoord | null | undefined,
  kinds: readonly ('up' | 'left' | 'diag' | 'down' | 'right')[] = ['up', 'left', 'diag'],
): DpCoord[] {
  if (!cur) return [];
  const [row, col] = cur;
  const next: DpCoord[] = [];
  for (const kind of kinds) {
    if (kind === 'up' && row > 0) next.push([row - 1, col]);
    if (kind === 'left' && col > 0) next.push([row, col - 1]);
    if (kind === 'diag' && row > 0 && col > 0) next.push([row - 1, col - 1]);
    if (kind === 'down') next.push([row + 1, col]);
    if (kind === 'right') next.push([row, col + 1]);
  }
  return next;
}

export function dpPhase(type: string, done: boolean): number {
  if (done || type === 'DONE') return 2;
  if (type === 'INIT' || type === 'BASE' || type === 'EDGE') return 0;
  return 1;
}

export function DpCanvas({
  steps,
  step,
  story,
  children,
  meta,
}: {
  steps: readonly { id: string; label: string }[];
  step: number;
  story: string;
  children: ReactNode;
  meta: readonly { k: string; v: string; tone?: 'yes' | 'no' }[];
}) {
  return (
    <ArrayCanvas className="dp-canvas" steps={steps} step={step} story={story} meta={meta}>
      {children}
    </ArrayCanvas>
  );
}

export function replacedGrid<T extends string | number | null | undefined>(
  prev: readonly (readonly T[])[],
  next: readonly (readonly T[])[],
): (T | '·' | null)[][] {
  return next.map((row, rowIndex) => {
    const before = rowIndex < prev.length ? prev[rowIndex] : undefined;
    return before == null
      ? row.map((value) => (value == null ? null : '·'))
      : replacedAt(before, row);
  });
}

export function useReplacedGrid<T extends string | number | null | undefined>(
  values: readonly (readonly T[])[],
  previous?: readonly (readonly T[])[] | null,
): (T | '·' | null)[][] {
  return useMemo(
    () =>
      previous == null ? values.map((row) => row.map(() => null)) : replacedGrid(previous, values),
    [previous, values],
  );
}

export type DpCoord = readonly [number, number];

export function Choice({
  options,
}: {
  options: readonly { id: string; label: string; value: string; picked?: boolean }[];
}) {
  if (options.length === 0) return null;
  return (
    <div className="ac-chips">
      {options.map((option) => (
        <i key={option.id} className={option.picked ? 'is-good' : undefined}>
          <b>{option.label}</b>
          {option.value}
        </i>
      ))}
    </div>
  );
}

export function DpTable({
  cells,
  rowHeads,
  colHeads,
  corner = '',
  active,
  sources = [],
  prev,
  done = false,
}: {
  cells: readonly (readonly ReactNode[])[];
  rowHeads?: readonly ReactNode[];
  colHeads?: readonly ReactNode[];
  corner?: ReactNode;
  active?: DpCoord | null;
  sources?: readonly DpCoord[];
  prev?: readonly (readonly ReactNode[])[];
  done?: boolean;
}) {
  const rows = cells.length;
  const cols = cells[0]?.length ?? 0;
  const sourceAt = new Map(sources.map((coord, index) => [`${coord[0]},${coord[1]}`, index]));
  return (
    <div
      className={`dp-table${rowHeads ? ' has-rows' : ''}${colHeads ? ' has-cols' : ''}`}
      style={{
        ['--rows' as string]: rows,
        ['--cols' as string]: cols,
      }}
    >
      {colHeads ? (
        <>
          {rowHeads ? <div className="dp-head is-corner">{corner}</div> : null}
          {colHeads.map((head, index) => (
            <div key={`c${index}`} className="dp-head">
              {head}
            </div>
          ))}
        </>
      ) : null}
      {cells.map((row, rowIndex) => (
        <div key={rowIndex} className="dp-row">
          {rowHeads ? <div className="dp-head is-row">{rowHeads[rowIndex]}</div> : null}
          {row.map((value, colIndex) => {
            const empty = value === '' || value === '·' || value == null;
            const source = sourceAt.get(`${rowIndex},${colIndex}`);
            const here = active && active[0] === rowIndex && active[1] === colIndex;
            const before = prev?.[rowIndex]?.[colIndex];
            const showPrev = before != null && before !== '' && String(before) !== String(value);
            const tone = here
              ? 'is-now'
              : source !== undefined
                ? 'is-pick'
                : done && !empty
                  ? 'is-good'
                  : empty
                    ? 'is-dim'
                    : '';
            return (
              <div
                key={colIndex}
                className={`dp-cell${tone ? ` ${tone}` : ''}${showPrev ? ' has-prev' : ''}`}
              >
                {showPrev ? (
                  <s className="ac-prev" key={String(before)}>
                    {before}
                  </s>
                ) : null}
                <strong key={String(value)}>{empty ? '·' : value}</strong>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
