import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useSiblingCenter } from './array-anchors';
import { useBoardFit } from './board-fit';
import './array-canvas.css';

const ArrayCanvasChromeContext = createContext(true);

export function ArrayCanvasChromeProvider({
  showChrome,
  children,
}: {
  showChrome: boolean;
  children: ReactNode;
}) {
  return (
    <ArrayCanvasChromeContext.Provider value={showChrome}>
      {children}
    </ArrayCanvasChromeContext.Provider>
  );
}

export function ArrayCanvas({
  steps,
  step,
  story,
  children,
  meta,
  className,
}: {
  steps: readonly (string | { id: string; label: string })[];
  step: number;
  story: string;
  children: ReactNode;
  meta: readonly {
    k: string;
    v: string | number;
    tone?: 'yes' | 'no' | 'now' | 'look' | 'mem' | 'good' | 'bad' | 'idle';
  }[];
  className?: string;
}) {
  const showChrome = useContext(ArrayCanvasChromeContext);
  const boardRef = useBoardFit<HTMLDivElement>();
  return (
    <div
      ref={boardRef}
      className={`array-canvas board-area${className ? ` ${className}` : ''}`}
      data-react-canvas="true"
    >
      <div className="array-canvas__body">
        {showChrome && (
          <>
            <ol className="ac-steps">
              {steps.map((item, index) => (
                <li
                  key={typeof item === 'string' ? `${index}-${item}` : item.id}
                  className={
                    index === step ? 'is-active' : index < step ? 'is-complete' : undefined
                  }
                >
                  <span>{String(index + 1).padStart(2, '0')}</span>
                  <strong>{typeof item === 'string' ? item : item.label}</strong>
                </li>
              ))}
            </ol>
            <p className="ac-story">{story}</p>
          </>
        )}
        <div className="ac-stage">{children}</div>
        {showChrome && (
          <div className="ac-meta" style={{ ['--cols' as string]: meta.length }}>
            {meta.map((item) => (
              <div
                key={item.k}
                className={
                  item.tone === 'yes' || item.tone === 'good'
                    ? 'is-yes'
                    : item.tone === 'no' || item.tone === 'bad'
                      ? 'is-no'
                      : undefined
                }
              >
                <span>{item.k}</span>
                <strong key={item.v}>{item.v}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function Track({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="ac-track" style={{ ['--n' as string]: Math.max(n, 1) }}>
      {children}
    </div>
  );
}

export function Cells({ n, children }: { n: number; children: ReactNode }) {
  return (
    <div className="ac-cells" style={{ ['--n' as string]: Math.max(n, 1) }}>
      {children}
    </div>
  );
}

export function replacedAt<T extends string | number | null | undefined>(
  prev: readonly T[],
  next: readonly T[],
): (T | '·' | null)[] {
  return next.map((value, index) => {
    const before = index < prev.length ? prev[index] : undefined;
    if (Object.is(before, value)) return null;
    if (before == null) return value == null ? null : '·';
    return before;
  });
}

/**
 * Previous entry at each index, taken from the timeline frame before this one.
 * Seeking backward still shows the value that this frame replaced.
 */
export function useReplacedValues<T extends string | number | null | undefined>(
  values: readonly T[],
  previous?: readonly T[] | null,
): (T | '·' | null)[] {
  return useMemo(
    () => (previous == null ? values.map(() => null) : replacedAt(previous, values)),
    [previous, values],
  );
}

export function Cell({
  i,
  value,
  tone,
  prev,
  indexOutside = false,
}: {
  i: number;
  value: ReactNode;
  tone?: string;
  prev?: ReactNode;
  indexOutside?: boolean;
}) {
  const showPrev = prev != null && prev !== '' && String(prev) !== String(value);
  const body = (
    <div className={`${tone ? `ac-cell ${tone}` : 'ac-cell'}${showPrev ? ' has-prev' : ''}`}>
      {showPrev ? (
        <s className="ac-prev" key={String(prev)}>
          {prev}
        </s>
      ) : null}
      {indexOutside ? null : <span>{i}</span>}
      <strong key={indexOutside ? String(value) : undefined}>{value}</strong>
    </div>
  );
  if (!indexOutside) return body;
  return (
    <div className="ac-slot">
      {body}
      <small className="ac-index">{i}</small>
    </div>
  );
}

export function Lane({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ac-lane">
      <em>{label}</em>
      {children}
    </div>
  );
}

function prefersReducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function useFollow(at: number | null) {
  const fromRef = useRef(at);
  const [shown, setShown] = useState(at);
  const [air, setAir] = useState(0);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const from = fromRef.current;
    if (at == null || from == null || from === at || prefersReducedMotion()) {
      setShown(at);
      setAir(0);
      setStill(false);
      fromRef.current = at;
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
      fromRef.current = at;
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [at]);

  return { shown, air, still };
}

export function Hopper({
  at,
  label,
  tone = 'accent',
  side,
}: {
  at: number | null;
  label: string;
  tone?: 'accent' | 'good' | 'bad';
  side?: 'left' | 'right';
}) {
  const { shown, air, still } = useFollow(at);
  const { ref, left } = useSiblingCenter(shown, '.ac-cells, .ac-bars');
  if (shown == null) return null;
  const toneClass = tone === 'good' ? ' is-good' : tone === 'bad' ? ' is-bad' : '';
  const sideClass = side === 'left' ? ' is-left' : side === 'right' ? ' is-right' : '';
  return (
    <span
      ref={ref}
      className={`ac-runner${toneClass}${sideClass}${still ? ' is-still' : ''}${air ? ' is-air' : ''}`}
      style={{ ['--at' as string]: shown, ...(left != null ? { left: `${left}px` } : {}) }}
    >
      <span key={air} className="ac-runner__pill">
        {label}
      </span>
    </span>
  );
}
