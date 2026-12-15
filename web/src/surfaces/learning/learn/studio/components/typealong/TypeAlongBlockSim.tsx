/**
 * Block simulation node — a small, self-contained animation of what a code block
 * *does*, keyed by the block's concept (swap arcs, converging pointers, a
 * binary-search halving, a frontier conveyor) with a generic scan for the rest.
 * Reinforces "this block is the swap pattern" visually. Respects reduced-motion
 * (the CSS disables the keyframes; the static schematic stays legible).
 */
import type { SectionKind } from '@linearbits/typealong/typeAlongSections';
import type { ReactNode } from 'react';

const CELLS = [5, 2, 8, 1, 9, 4];

function ArrayRow({ highlight = [] as number[] }: { highlight?: number[] }) {
  return (
    <div className="echo-sim__row" aria-hidden>
      {CELLS.map((v, i) => (
        <div
          key={i}
          className={`echo-sim__cell${highlight.includes(i) ? ' echo-sim__cell--hot' : ''}`}
        >
          {v}
        </div>
      ))}
    </div>
  );
}

function SwapSim() {
  return (
    <div className="echo-sim__stage echo-sim__stage--swap">
      <span className="echo-sim__chip echo-sim__chip--a" aria-hidden>
        5
      </span>
      <span className="echo-sim__chip echo-sim__chip--b" aria-hidden>
        9
      </span>
    </div>
  );
}

function TwoPointerSim() {
  return (
    <div className="echo-sim__stage">
      <ArrayRow />
      <span className="echo-sim__ptr echo-sim__ptr--l" aria-hidden>
        ▲
      </span>
      <span className="echo-sim__ptr echo-sim__ptr--r" aria-hidden>
        ▲
      </span>
    </div>
  );
}

function BinarySearchSim() {
  return (
    <div className="echo-sim__stage">
      <ArrayRow />
      <span className="echo-sim__mid" aria-hidden />
    </div>
  );
}

function QueueSim() {
  return (
    <div className="echo-sim__stage echo-sim__stage--queue">
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`echo-sim__tok echo-sim__tok--${i}`} aria-hidden />
      ))}
    </div>
  );
}

function ScanSim({ highlight = [] as number[] }: { highlight?: number[] }) {
  return (
    <div className="echo-sim__stage echo-sim__stage--scan">
      <ArrayRow highlight={highlight} />
      <span className="echo-sim__scan" aria-hidden />
    </div>
  );
}

function SortSim() {
  // Bars settling into ascending order.
  const heights = [22, 10, 30, 6, 34, 16];
  return (
    <div className="echo-sim__stage echo-sim__stage--sort" aria-hidden>
      {heights.map((h, i) => (
        <span
          key={i}
          className="echo-sim__bar"
          style={{ height: `${h}px`, animationDelay: `${i * 120}ms` }}
        />
      ))}
    </div>
  );
}

function GridSim() {
  // A 3×3 grid with a sweeping fill (DP / matrix traversal).
  return (
    <div className="echo-sim__stage" aria-hidden>
      <div className="echo-sim__grid">
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className="echo-sim__gcell" style={{ animationDelay: `${i * 140}ms` }} />
        ))}
      </div>
    </div>
  );
}

/** Pick the animation for a concept simKey, falling back by section kind. */
export function TypeAlongBlockSim({
  simKey,
  kind,
}: {
  simKey?: string | undefined;
  kind: SectionKind | 'statement';
}) {
  let body: ReactNode;
  switch (simKey) {
    case 'swap':
      body = <SwapSim />;
      break;
    case 'two-pointer':
      body = <TwoPointerSim />;
      break;
    case 'binary-search':
      body = <BinarySearchSim />;
      break;
    case 'queue':
      body = <QueueSim />;
      break;
    case 'visited':
      body = <ScanSim highlight={[0, 1, 2]} />;
      break;
    case 'sort':
      body = <SortSim />;
      break;
    case 'grid':
      body = <GridSim />;
      break;
    default:
      body = <ScanSim highlight={kind === 'guard' ? [0] : []} />;
  }
  return (
    <div
      className="echo-sim"
      data-kind={kind}
      role="img"
      aria-label={`${simKey ?? kind} simulation`}
    >
      {body}
    </div>
  );
}
