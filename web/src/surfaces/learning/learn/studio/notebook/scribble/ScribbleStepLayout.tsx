import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import type {
  ScribbleExplainer,
  ScribbleMethod,
  ScribbleStep,
  ScribbleTone,
} from '@/lib/memory/scribbleHost';

export type { ScribbleExplainer, ScribbleMethod, ScribbleStep, ScribbleTone };

export const ScribbleStepContext = createContext<{ index: number; total: number }>({
  index: 0,
  total: 1,
});

/** Highlighter swipe inside caption text. */
export function Hl({ tone, children }: { tone: ScribbleTone; children: ReactNode }) {
  return (
    <mark className="sx-hl" data-tone={tone}>
      {children}
    </mark>
  );
}

/** The doodle canvas for one step. */
export function Scene({
  label,
  children,
  viewBox = '0 0 640 440',
}: {
  label: string;
  children: ReactNode;
  viewBox?: string;
}) {
  return (
    <svg
      className="sx-scene"
      viewBox={viewBox}
      role="img"
      aria-label={label}
      xmlns="http://www.w3.org/2000/svg"
    >
      {children}
    </svg>
  );
}

/**
 * One page of the explainer: the doodle on the left, the handwritten caption
 * beside it, and the sticky note that sums the step up.
 */
export function ScribbleStepLayout({
  title,
  scene,
  note,
  controls,
  children,
}: {
  title: string;
  scene: ReactNode;
  note?: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
}) {
  const { index, total } = useContext(ScribbleStepContext);
  return (
    <div className="sx-step">
      <div className="sx-stage">{scene}</div>
      <div className="sx-caption">
        {total > 1 ? (
          <p className="sx-caption__count">
            <span className="sx-caption__num" aria-hidden="true">
              {index + 1}
            </span>
            <span className="sr-only">
              Step {index + 1} of {total}
            </span>
            <span aria-hidden="true">of {total}</span>
          </p>
        ) : null}
        <h3 className="sx-caption__title">{title}</h3>
        <div className="sx-caption__body">{children}</div>
        {controls ? <div className="sx-caption__controls">{controls}</div> : null}
        {note ? (
          <aside className="sx-note" aria-label="Remember">
            <span className="sx-note__tape" aria-hidden="true" />
            {note}
          </aside>
        ) : null}
      </div>
    </div>
  );
}

/**
 * One chip per solution the problem ships; the current one is pressed. The
 * doodle dialog and the board's doodle card both use it.
 */
export function MethodPicker({
  methods,
  current,
  pending,
  onPick,
  className,
}: {
  methods: readonly ScribbleMethod[];
  current: string | undefined;
  pending: string | null | undefined;
  onPick: (approachId: string | undefined) => void;
  className?: string;
}) {
  const rowRef = useRef<HTMLDivElement>(null);

  // On a phone the chips are one swipeable row: keep the current one in view.
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!row || !chip || row.scrollWidth <= row.clientWidth) return;
    const rowBox = row.getBoundingClientRect();
    const chipBox = chip.getBoundingClientRect();
    if (chipBox.left < rowBox.left || chipBox.right > rowBox.right) {
      row.scrollBy?.({ left: chipBox.left - rowBox.left - 8 });
    }
  }, [current]);

  return (
    <div
      ref={rowRef}
      className={className ? `sx-methods ${className}` : 'sx-methods'}
      role="group"
      aria-label="Ways to solve it"
    >
      {methods.map((method, i) => {
        const pressed = method.approachId === current;
        const busy = pending === (method.approachId ?? '');
        return (
          <button
            tabIndex={0}
            key={method.approachId ?? 'reference'}
            type="button"
            className="sx-method"
            aria-pressed={pressed}
            aria-busy={busy || undefined}
            title={method.label}
            onClick={() => {
              if (!pressed && !busy) onPick(method.approachId);
            }}
          >
            <span className="sx-method__n" aria-hidden="true">
              {i + 1}
            </span>
            <span className="sx-method__label">{method.label}</span>
          </button>
        );
      })}
    </div>
  );
}
