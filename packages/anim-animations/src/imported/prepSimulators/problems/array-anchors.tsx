import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';

export type RowMetrics = {
  left: number;
  width: number;
  centers: number[];
  widths: number[];
};

const EMPTY: RowMetrics = { left: 0, width: 0, centers: [], widths: [] };

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

/** Measure layout left offsets across multiple elements in two non-thrashing phases. */
function measureLayoutLefts(
  elements: readonly { el: HTMLElement; origin: HTMLElement }[],
): number[] {
  const results = new Array<number>(elements.length);
  const fallbackIndices: number[] = [];
  const savedTransforms: string[] = [];

  for (let i = 0; i < elements.length; i++) {
    const { el, origin } = elements[i]!;
    const parent = el.offsetParent as HTMLElement | null;
    if (parent && parent === origin) {
      results[i] = el.offsetLeft;
    } else if (parent && parent === origin.offsetParent) {
      results[i] = el.offsetLeft - origin.offsetLeft;
    } else {
      fallbackIndices.push(i);
      savedTransforms.push(el.style.transform);
    }
  }

  if (fallbackIndices.length > 0) {
    // Write phase: clear transforms together before any getBoundingClientRect read.
    for (let k = 0; k < fallbackIndices.length; k++) {
      elements[fallbackIndices[k]!]!.el.style.transform = 'none';
    }
    // Read phase: single synchronous layout computation across all fallbacks.
    const originLefts = new Map<HTMLElement, number>();
    for (let k = 0; k < fallbackIndices.length; k++) {
      const idx = fallbackIndices[k]!;
      const { el, origin } = elements[idx]!;
      let originLeft = originLefts.get(origin);
      if (originLeft === undefined) {
        originLeft = origin.getBoundingClientRect().left;
        originLefts.set(origin, originLeft);
      }
      results[idx] = el.getBoundingClientRect().left - originLeft;
    }
    // Restore phase.
    for (let k = 0; k < fallbackIndices.length; k++) {
      elements[fallbackIndices[k]!]!.el.style.transform = savedTransforms[k]!;
    }
  }

  return results;
}

export function useRowMetrics(count: number): {
  ref: RefObject<HTMLDivElement | null>;
  metrics: RowMetrics;
} {
  const ref = useRef<HTMLDivElement>(null!);
  const [metrics, setMetrics] = useState<RowMetrics>(EMPTY);

  useLayoutEffect(() => {
    const row = ref.current;
    const host = row?.parentElement;
    if (!row || !host) return;
    const read = () => {
      const children = Array.from(row.children) as HTMLElement[];
      const widths = children.map((cell) => cell.offsetWidth);
      const targets: { el: HTMLElement; origin: HTMLElement }[] = children.map((cell) => ({
        el: cell,
        origin: row,
      }));
      targets.push({ el: row, origin: host });
      const rowWidth = row.offsetWidth;
      const lefts = measureLayoutLefts(targets);
      const centers = children.map((_, i) => round((lefts[i] ?? 0) + (widths[i] ?? 0) / 2));
      const next = {
        left: round(lefts[children.length] ?? 0),
        width: rowWidth,
        centers,
        widths,
      };
      setMetrics((prev) => (sameMetrics(prev, next) ? prev : next));
    };
    read();
    const observer = new ResizeObserver(read);
    observer.observe(row);
    for (const child of row.children) observer.observe(child);
    return () => observer.disconnect();
  }, [count]);

  return { ref, metrics };
}

function sameMetrics(prev: RowMetrics, next: RowMetrics): boolean {
  return (
    prev.left === next.left &&
    prev.width === next.width &&
    prev.centers.length === next.centers.length &&
    prev.centers.every(
      (value, index) => value === next.centers[index] && prev.widths[index] === next.widths[index],
    )
  );
}

/** The row's `index`-th cell: a bar row's area band is a leading child but not a cell. */
export function cellAt(row: Element, index: number): HTMLElement | null {
  const cells = Array.from(row.children).filter((el) => !el.classList.contains('ac-band'));
  return (cells[index] as HTMLElement | undefined) ?? null;
}

/** Pixel center of a cell, measured from the marker's parent (the track). */
export function useSiblingCenter(index: number | null, rowSelector: string) {
  const ref = useRef<HTMLSpanElement>(null!);
  const [left, setLeft] = useState<number | null>(null);

  useLayoutEffect(() => {
    const marker = ref.current;
    const host = marker?.parentElement;
    if (!marker || !host || index == null) return;
    const read = () => {
      const row = host.querySelector(rowSelector);
      const cell = row ? cellAt(row, index) : null;
      if (!cell) return;
      const [cellLeft] = measureLayoutLefts([{ el: cell, origin: host }]);
      const next = round((cellLeft ?? 0) + cell.offsetWidth / 2);
      setLeft((prev) => (prev === next ? prev : next));
    };
    read();
    const observer = new ResizeObserver(read);
    const row = host.querySelector(rowSelector);
    if (row) {
      observer.observe(row);
      for (const child of row.children) observer.observe(child);
    }
    observer.observe(host);
    return () => observer.disconnect();
  }, [index, rowSelector]);

  return { ref, left };
}

export function TrackMark({
  at,
  className,
  row,
  children,
}: {
  at: number;
  className: string;
  row: string;
  children: ReactNode;
}) {
  const { ref, left } = useSiblingCenter(at, row);
  return (
    <span
      ref={ref}
      className={className}
      style={{ ['--at' as string]: at, ...(left != null ? { left: `${left}px` } : {}) }}
    >
      {children}
    </span>
  );
}

/** Arc in the cell row's pixel space. `y` is the baseline at the bottom of the arc box. */
export function arcBetween(x0: number, x1: number, y: number): string {
  if (Math.abs(x0 - x1) < 1) {
    return `M ${x0} ${y} C ${x0 - 22} ${y - 76}, ${x0 + 22} ${y - 76}, ${x0} ${y}`;
  }
  const mid = (x0 + x1) / 2;
  const lift = Math.min(y - 8, 24 + Math.abs(x1 - x0) * 0.16);
  return `M ${x0} ${y} Q ${mid} ${y - lift} ${x1} ${y}`;
}

export function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

/** Replays a marker hop from `from` to `at`: pin at `from`, then fly on the next frames. */
export function useHop(from: number | null, at: number | null) {
  const [shown, setShown] = useState(at);
  const [air, setAir] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    if (at == null || from == null || from === at || prefersReducedMotion()) {
      setShown(at);
      setAir(0);
      setStill(false);
      return;
    }
    let cancelled = false;
    const run = async () => {
      setStill(true);
      setAir(0);
      setShown(from);
      await nextFrame();
      if (cancelled) return;
      setStill(false);
      await nextFrame();
      if (cancelled) return;
      setAir((count) => count + 1);
      setShown(at);
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [from, at]);

  return { shown, air, still };
}
