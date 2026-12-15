import { memo, useId, type CSSProperties, type ReactNode } from 'react';
import { flipKeys } from './flipKeys';

export interface ArrayPointer {
  /** Index the pointer sits under/over. -1 hides it (e.g. lo > hi). */
  i: number;
  label: string;
  /** Colour key → `.ptr-<tone>` (accent | good | bad | warn). */
  tone?: 'accent' | 'good' | 'bad' | 'warn';
  /** 'above' floats over the cells, 'below' under them. Default 'below'. */
  place?: 'above' | 'below';
}

export interface ArrayRowProps {
  values: (number | string)[];
  /** Per-cell class suffix → `.arow-cell.<tone>`. */
  cellTone?: (i: number) => string;
  pointers?: ArrayPointer[];
  /** Inclusive [start,end] range tinted as the active window. */
  windowRange?: [number, number] | null;
  label?: (i: number) => ReactNode;
  /** Cell width in px. Defaults to `--viz-arow-cell` (34px). */
  cellSize?: number;
  /**
   * Reserve the pointer bands above and below the cells (default), so a pointer
   * appearing never shifts the row. A row that never carries pointers passes
   * false: stacked, those empty bands are most of the board's height.
   */
  pointerSpace?: boolean;
}

/** Same face and size as `.arow-val`, so a column's `ch` width matches the values in it. */
const ROW_FONT = { fontFamily: 'var(--mono)', fontSize: 'var(--fs-sm, 13px)' } as const;

/**
 * Edge pointers must stay inside the row, which clips (it scrolls when wide).
 * The first slot centres a label that fits and starts one that does not; the
 * last slot ends a label too long for its cell, which centring would cut off.
 */
const FIRST_SLOT: CSSProperties = { alignItems: 'safe center' };
const LAST_SLOT_LONG: CSSProperties = { alignItems: 'flex-end' };
/** A pointer label's width in row `ch` (its 2xs mono face is ~0.7 of the values'), arrow included. */
const markerCh = (p: ArrayPointer) => (p.label.length + 2) * 0.7;
/** Approximate px per row `ch` (13px mono), to compare a label against a px cell size. */
const ROW_CH_PX = 7.8;
/**
 * A row wider than WRAP_PX wraps onto balanced lines no wider than LINE_PX
 * (and never more than WRAP_LINE cells): a 64-bit carry, a 30-digit sum or a
 * row of "FizzBuzz" cells on one line fits a board only at an unreadable
 * scale. Narrower rows keep their single-line layout untouched.
 */
const WRAP_PX = 760;
const LINE_PX = 640;
const WRAP_LINE = 16;
/** Column gap of `.arow`, in px. */
const ROW_GAP_PX = 4;

/** `trailing` puts the arrow after the label, so an end-aligned label still points at its own cell. */
function Marker({ p, trailing = false }: { p: ArrayPointer; trailing?: boolean }) {
  const arrow = p.place === 'above' ? '▼' : '▲';
  return (
    <span
      className={`arow-ptr ptr-${p.tone ?? 'accent'} ${p.place === 'above' ? 'above' : 'below'}`}
    >
      {trailing ? `${p.label} ${arrow}` : `${arrow} ${p.label}`}
    </span>
  );
}

function codePointCount(v: unknown): number {
  const str = String(v);
  let count = 0;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        i++;
      }
    }
    count++;
  }
  return count;
}

const EMPTY_POINTERS: ArrayPointer[] = [];

/**
 * A single array laid out as fixed columns so pointer pills line up exactly
 * under their index — for binary search, two-pointers and sliding windows.
 */
export const ArrayRow = memo(function ArrayRow({
  values,
  cellTone,
  pointers = EMPTY_POINTERS,
  windowRange,
  label,
  cellSize,
  pointerSpace = true,
}: ArrayRowProps) {
  const fid = useId();
  const n = values.length;
  const pointersByBand = {
    above: new Map<number, ArrayPointer[]>(),
    below: new Map<number, ArrayPointer[]>(),
  };
  let longestMarker = 0;
  pointers.forEach((pointer) => {
    longestMarker = Math.max(longestMarker, markerCh(pointer));
    if (!(pointer.i >= 0)) return;
    const band = pointersByBand[pointer.place === 'above' ? 'above' : 'below'];
    const markers = band.get(pointer.i);
    if (markers) markers.push(pointer);
    else band.set(pointer.i, [pointer]);
  });
  const cell = cellSize != null ? `${cellSize}px` : 'var(--viz-arow-cell, 34px)';
  // Long values (intervals, times, big numbers) widen every column to the
  // longest one instead of spilling into the neighbouring cells. `ch` resolves
  // against the row's font, which is pinned to the values' mono face below.
  const longest = values.reduce<number>((max, v) => Math.max(max, codePointCount(v)), 0);
  // Custom index captions ("Million") are set in the 2xs face, ~0.7 of a value `ch`.
  const longestIdx = label
    ? values.reduce<number>((max, _, i) => {
        const text = label(i);
        return typeof text === 'string' || typeof text === 'number'
          ? Math.max(max, codePointCount(text) * 0.7)
          : max;
      }, 0)
    : 0;
  const widest = Math.max(longest, longestIdx);
  // The row must be at least as wide as its widest pointer label — an edge
  // label runs across the neighbouring cells, but never past the row's end (a
  // lone cell has to hold it alone).
  const labelFloor = n > 0 ? longestMarker / n : 0;
  const cellPx = cellSize ?? 34;
  const colPx = Math.max(cellPx, widest * ROW_CH_PX + 10) + ROW_GAP_PX;
  const lineCap = Math.max(4, Math.min(WRAP_LINE, Math.floor(LINE_PX / colPx)));
  const lines = n * colPx > WRAP_PX ? Math.ceil(n / lineCap) : 1;
  const perLine = Math.ceil(n / lines);
  const cols = `repeat(${perLine}, max(${cell}, calc(${+widest.toFixed(1)}ch + 10px)${
    labelFloor > 0 ? `, calc(${labelFloor.toFixed(1)}ch + 4px)` : ''
  }))`;
  // Each line is three grid rows (pointers above, cells, pointers below), or
  // the cells alone without pointer space.
  const place = (i: number, band: 0 | 1 | 2): CSSProperties | undefined =>
    lines === 1
      ? undefined
      : pointerSpace
        ? { gridRow: Math.floor(i / perLine) * 3 + band + 1, gridColumn: (i % perLine) + 1 }
        : { gridRow: Math.floor(i / perLine) + 1, gridColumn: (i % perLine) + 1 };

  const renderPointerBand = (position: 'above' | 'below') =>
    values.map((_, i) => {
      const markers = pointersByBand[position].get(i) ?? EMPTY_POINTERS;
      const column = i % perLine;
      // A long label in a line's last column ends at its cell's right edge.
      const trailing =
        column !== 0 &&
        (column === perLine - 1 || i === n - 1) &&
        markers.some((p) => markerCh(p) * ROW_CH_PX > cellPx);
      const edge = column === 0 ? FIRST_SLOT : trailing ? LAST_SLOT_LONG : undefined;
      const at = place(i, position === 'above' ? 0 : 2);
      const style = edge && at ? { ...at, ...edge } : (edge ?? at);
      return (
        <div key={`${position[0]}${i}`} className={`arow-slot ${position}`} style={style}>
          {markers.map((p, k) => (
            <Marker key={k} p={p} trailing={trailing} />
          ))}
        </div>
      );
    });
  const keys = flipKeys(values, fid);

  return (
    <div className="arow" style={{ gridTemplateColumns: cols, ...ROW_FONT }}>
      {pointerSpace && renderPointerBand('above')}
      {values.map((v, i) => {
        const inWin = windowRange && i >= windowRange[0] && i <= windowRange[1];
        return (
          <div
            key={`c${i}`}
            data-flip={keys[i]}
            className={`arow-cell ${cellTone?.(i) ?? ''} ${inWin ? 'in-window' : ''}`}
            style={place(i, 1)}
          >
            <span className="arow-val">{v}</span>
            <span className="arow-idx">{label ? label(i) : i}</span>
          </div>
        );
      })}
      {pointerSpace && renderPointerBand('below')}
    </div>
  );
});
