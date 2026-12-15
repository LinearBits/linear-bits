/** Hand-drawn scratch ovals — theme color via `currentColor`, imperfect by design. */

const RING_PATHS = [
  {
    oval: 'M4 26c1-12 28-19 66-19s65 7 66 19c1 12-27 19-66 19S3 38 4 26Z',
    tick: 'M16 11c30-3 72-2 108 3',
  },
  {
    oval: 'M5 27c2-13 30-19 65-18s64 9 65 18c2 11-28 18-65 18S3 39 5 27Z',
    tick: 'M20 10c28-2 66 0 100 4',
  },
  {
    oval: 'M4 25c2-11 30-18 66-18s64 8 66 18c1 12-29 20-66 20S2 36 4 25Z',
    tick: 'M14 12c32-4 74-3 112 2',
  },
  {
    oval: 'M5 26c1-12 28-19 65-19s65 8 66 19c1 12-28 19-65 19S4 38 5 26Z',
    tick: 'M18 10c30-2 68 1 104 5',
  },
] as const;

export function BriefGuidedScratchRing({
  variant = 0,
  className,
}: {
  variant?: number;
  className?: string;
}) {
  const paths =
    RING_PATHS[((variant % RING_PATHS.length) + RING_PATHS.length) % RING_PATHS.length]!;

  return (
    <svg
      className={className ?? 'brief-guided-word__ring'}
      viewBox="0 0 140 48"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden
      focusable="false"
    >
      <path
        className="brief-guided-word__ring-oval"
        d={paths.oval}
        pathLength={100}
        vectorEffect="non-scaling-stroke"
      />
      <path
        className="brief-guided-word__ring-tick"
        d={paths.tick}
        pathLength={100}
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
