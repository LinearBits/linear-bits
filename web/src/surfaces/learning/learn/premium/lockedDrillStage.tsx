import { cn } from '@/lib/utils/cn';
import { PracticeLockedNotice } from './PracticeLockedNotice';

/**
 * The dimmed shape a locked drill leaves behind, with its unlock notice on top.
 *
 * A locked drill used to render as a notice on empty background, which told the
 * viewer that something was withheld but not what. The silhouette answers that:
 * a code editor with a console reads as a different offer from a row of
 * draggable blocks, and that difference is the pitch.
 *
 * Everything here is AUTHORED GEOMETRY — bar widths, not content. No prop takes
 * the reference solution, the ordered pieces, the answer key, or anything else
 * the lock exists to withhold, so there is nothing to leak and nothing to scrape
 * out of the DOM. That is the whole reason the silhouette can be shown to a
 * viewer the server would refuse.
 *
 * The plate is `aria-hidden` and `pointer-events-none`: to a screen reader and
 * to the keyboard this surface is exactly the notice, which is the only real
 * thing on it.
 */

/** Bar widths as percentages. Authored, not random — a shape must not jitter between renders. */
const SHAPE_LINES: Record<LockedDrillShape, readonly number[]> = {
  editor: [42, 68, 55, 74, 33, 61, 48, 70, 29],
  typing: [88, 64],
  assemble: [72, 54, 81, 46, 66],
  quiz: [70, 44, 52, 38],
  card: [58, 82, 46],
};

export type LockedDrillShape = 'editor' | 'typing' | 'assemble' | 'quiz' | 'card';

function ShapeBar({ width, className }: { width: number; className?: string }) {
  return (
    <span
      className={cn('block h-2 rounded-full bg-ink/15', className)}
      style={{ width: `${width}%` }}
    />
  );
}

function DrillSilhouette({ shape }: { shape: LockedDrillShape }) {
  const lines = SHAPE_LINES[shape];

  if (shape === 'editor') {
    return (
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-center gap-2">
          <span className="h-5 w-14 rounded-md bg-ink/15" />
          <span className="h-5 w-10 rounded-md bg-ink/10" />
          <span className="ml-auto h-5 w-16 rounded-md bg-ink/10" />
        </div>
        <div className="flex min-h-0 flex-1 gap-3">
          <div className="flex flex-col gap-2 pt-0.5">
            {lines.map((_, index) => (
              <span key={index} className="block h-2 w-3 rounded-sm bg-ink/10" />
            ))}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
            {lines.map((width, index) => (
              <ShapeBar key={index} width={width} />
            ))}
          </div>
        </div>
        <div className="h-12 rounded-lg border border-edge bg-ink/[0.04]" />
      </div>
    );
  }

  if (shape === 'typing') {
    return (
      <div className="flex h-full flex-col justify-center gap-4">
        {lines.map((width, index) => (
          <ShapeBar key={index} width={width} className="h-3" />
        ))}
        <div className="flex items-center gap-2">
          <span className="h-4 w-0.5 bg-ink/40" />
          <span className="h-2 w-24 rounded-full bg-ink/10" />
        </div>
      </div>
    );
  }

  if (shape === 'assemble') {
    return (
      <div className="flex h-full flex-col justify-center gap-2.5">
        {lines.map((width, index) => (
          <span
            key={index}
            className="flex h-8 items-center gap-2 rounded-lg border border-edge bg-ink/[0.05] px-2"
            style={{ width: `${width}%` }}
          >
            <span className="block h-3 w-1 rounded-full bg-ink/20" />
            <span className="block h-2 flex-1 rounded-full bg-ink/12" />
          </span>
        ))}
      </div>
    );
  }

  if (shape === 'quiz') {
    return (
      <div className="flex h-full flex-col justify-center gap-3">
        <ShapeBar width={lines[0] ?? 70} className="mb-2 h-3" />
        {lines.slice(1).map((width, index) => (
          <span
            key={index}
            className="flex h-9 items-center gap-2.5 rounded-lg border border-edge bg-ink/[0.04] px-2.5"
          >
            <span className="block h-3.5 w-3.5 shrink-0 rounded-full border border-ink/20" />
            <span className="block h-2 rounded-full bg-ink/12" style={{ width: `${width}%` }} />
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-center gap-3 rounded-xl border border-edge bg-ink/[0.03] p-4">
      {lines.map((width, index) => (
        <ShapeBar key={index} width={width} />
      ))}
    </div>
  );
}

/**
 * Fills a locked drill panel: the silhouette behind, the unlock ask in front.
 *
 * Renders nothing when the surrounding practice context withholds nothing —
 * {@link PracticeLockedNotice} already returns null there, and a silhouette with
 * no notice on it would be a panel of grey bars with no explanation. Callers
 * mount this only on a settled denial anyway; this is the backstop.
 */
export function LockedDrillStage({
  drill,
  shape,
  className,
  noticeClassName = 'max-w-sm',
  testId = 'locked-drill-stage',
}: {
  /** What is withheld, e.g. "Run". Passed through to the notice headline. */
  drill: string;
  shape: LockedDrillShape;
  className?: string;
  noticeClassName?: string;
  /** Overridden where a panel's own locked-state testid predates this component. */
  testId?: string;
}) {
  return (
    <div
      className={cn('locked-drill-stage relative min-h-0 flex-1 overflow-hidden', className)}
      data-testid={testId}
      data-shape={shape}
    >
      <div
        className="locked-drill-stage__shape pointer-events-none absolute inset-0 select-none p-4 opacity-40"
        aria-hidden
      >
        <DrillSilhouette shape={shape} />
      </div>
      <div className="locked-drill-stage__scrim absolute inset-0 bg-gradient-to-b from-panel/40 via-panel/70 to-panel/90" />
      <div className="relative grid h-full min-h-0 place-items-center p-4">
        <PracticeLockedNotice drill={drill} className={noticeClassName} />
      </div>
    </div>
  );
}
