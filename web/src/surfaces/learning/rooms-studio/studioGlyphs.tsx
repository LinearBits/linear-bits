import type { ReactNode } from 'react';
import type { RoomArchetype } from '@linearbits/rooms-3d/rooms';

function Glyph({
  children,
  size = 16,
  className,
}: {
  children: ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const WORLD_PATHS: Record<string, ReactNode> = {
  'algorithms-house': (
    <>
      <path d="M3 11.5 12 4l9 7.5" />
      <path d="M5.5 10v10h13V10" />
      <path d="M10 20v-5h4v5" />
      <path d="M15.5 5.5V8" />
    </>
  ),
  'algorithms-quest': (
    <>
      <circle cx="8" cy="12" r="4.25" />
      <path d="M12.25 12H21M18 12v3M15 12v2" />
      <circle cx="8" cy="12" r="1" fill="currentColor" stroke="none" />
    </>
  ),
  'big-o-city': (
    <>
      <path d="M3 21h18" />
      <path d="M4 21V9h5v12M9 21V4h6v17M15 21v-9h5v9" />
      <path d="M6 12h1M6 15h1M11 7h2M11 10h2M11 13h2M17 15h1M17 18h1" />
    </>
  ),
  'data-structures-cabin': (
    <>
      <path d="M2.5 12 12 4.5 21.5 12" />
      <path d="M5 10.5V20h14v-9.5" />
      <path d="M5 14h14M5 17h14" />
      <path d="M10.5 20v-4h3v4" />
    </>
  ),
  'graph-manor': (
    <>
      <circle cx="5" cy="6" r="2" />
      <circle cx="19" cy="6" r="2" />
      <circle cx="12" cy="13" r="2.25" />
      <circle cx="7" cy="19" r="2" />
      <circle cx="17" cy="19" r="2" />
      <path d="M6.5 7.5 10.5 11.5M17.5 7.5 13.5 11.5M10.6 14.6 8.3 17.3M13.4 14.6l2.3 2.7" />
    </>
  ),
};

export function WorldGlyph({ id, size = 18 }: { id: string; size?: number }) {
  return <Glyph size={size}>{WORLD_PATHS[id] ?? WORLD_PATHS['algorithms-house']}</Glyph>;
}

const ARCHETYPE_PATHS: Record<RoomArchetype, ReactNode> = {
  hall: (
    <>
      <path d="M6 21V9a6 6 0 0 1 12 0v12" />
      <path d="M4 21h16" />
      <path d="M12 8v13" />
    </>
  ),
  lounge: (
    <>
      <path d="M4 11V8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3" />
      <path d="M3 13a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4H3z" />
      <path d="M5 17v2M19 17v2" />
    </>
  ),
  dining: (
    <>
      <path d="M3 9h18" />
      <path d="M6 9v10M18 9v10" />
      <circle cx="12" cy="6" r="2" />
      <path d="M8 13h8" />
    </>
  ),
  kitchen: (
    <>
      <path d="M4 10h16v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3z" />
      <path d="M2 10h2M20 10h2" />
      <path d="M9 6c0-2 1-2 1-4M14 6c0-2 1-2 1-4" />
    </>
  ),
  library: (
    <>
      <path d="M4 4h4v16H4zM10 4h4v16h-4z" />
      <path d="m15.5 5.5 3.8-1 4.2 15-3.8 1z" />
      <path d="M4 8h4M10 8h4" />
    </>
  ),
  study: (
    <>
      <path d="M3 14h18v6H3z" />
      <path d="M9 14V9a3 3 0 0 1 3-3h0a3 3 0 0 1 3 3" />
      <path d="M15 9h3l-2 5" />
      <path d="M6 20v1M18 20v1" />
    </>
  ),
  store: (
    <>
      <path d="m3 8 9-4 9 4v10l-9 4-9-4z" />
      <path d="M3 8l9 4 9-4M12 12v10" />
    </>
  ),
  workshop: (
    <>
      <path d="M14 5l5 5-9 9-5-5z" />
      <path d="m4.5 19.5 3-3" />
      <path d="M15 4l1.5-1.5L21 7l-1.5 1.5" />
    </>
  ),
  utility: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
    </>
  ),
  sleeping: (
    <>
      <path d="M3 18V8M3 14h18v4M21 14v-3a2 2 0 0 0-2-2h-8v5" />
      <circle cx="7" cy="10.5" r="2" />
    </>
  ),
  gallery: (
    <>
      <rect x="3" y="4" width="18" height="14" rx="1.5" />
      <path d="m5 16 4-5 3 3 3-4 4 6" />
      <path d="M8 21h8" />
    </>
  ),
  conservatory: (
    <>
      <path d="M12 21V11" />
      <path d="M12 11c-5 0-7-4-7-8 4 0 7 2 7 8z" />
      <path d="M12 14c5 0 7-3 7-7-4 0-7 2-7 7z" />
      <path d="M4 21h16" />
    </>
  ),
};

export function ArchetypeGlyph({
  archetype,
  size = 15,
}: {
  archetype: RoomArchetype;
  size?: number;
}) {
  return <Glyph size={size}>{ARCHETYPE_PATHS[archetype] ?? ARCHETYPE_PATHS.hall}</Glyph>;
}

const PREP_PATHS: Record<string, ReactNode> = {
  sorted: (
    <>
      <path d="M4 20h3v-6H4zM10 20h3V9h-3zM16 20h3V4h-3z" />
    </>
  ),
  'in-place': (
    <>
      <rect x="3" y="8" width="18" height="8" rx="1.5" />
      <path d="M8 8v8M16 8v8" />
      <path d="M10 5l2-2 2 2M14 19l-2 2-2-2" />
    </>
  ),
  aux: (
    <>
      <rect x="3" y="10" width="10" height="8" rx="1.5" />
      <rect x="15" y="6" width="6" height="12" rx="1.5" />
      <path d="M13 14h2" />
    </>
  ),
  index: (
    <>
      <path d="M4 7h16M4 12h16M4 17h16" />
      <circle cx="12" cy="12" r="3.5" />
    </>
  ),
  heap: (
    <>
      <circle cx="12" cy="5" r="2" />
      <circle cx="7" cy="12" r="2" />
      <circle cx="17" cy="12" r="2" />
      <circle cx="4.5" cy="19" r="1.5" />
      <circle cx="9.5" cy="19" r="1.5" />
      <path d="M10.8 6.5 8.2 10.4M13.2 6.5l2.6 3.9M6.2 13.8 5 17.5M7.8 13.8 9 17.5" />
    </>
  ),
  visited: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <path d="m8 12 3 3 5-6" />
    </>
  ),
  frontier: (
    <>
      <circle cx="12" cy="12" r="2" />
      <path d="M12 4a8 8 0 0 1 8 8M12 20a8 8 0 0 1-8-8" />
      <path d="M12 7.5a4.5 4.5 0 0 1 4.5 4.5M12 16.5A4.5 4.5 0 0 1 7.5 12" />
    </>
  ),
  clone: (
    <>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
    </>
  ),
  monotonic: (
    <>
      <path d="M4 18 9 11l4 3 7-9" />
      <path d="M16 5h4v4" />
    </>
  ),
  prefix: (
    <>
      <path d="M4 18h3v-3H4zM9 18h3v-7H9zM14 18h3V7h-3z" />
      <path d="M4 5h16" />
    </>
  ),
  'graph-bfs': (
    <>
      <circle cx="12" cy="12" r="2" />
      <circle cx="12" cy="4.5" r="1.5" />
      <circle cx="19" cy="16" r="1.5" />
      <circle cx="5" cy="16" r="1.5" />
      <path d="M12 6v4M13.6 13.2l4 2M10.4 13.2l-4 2" />
    </>
  ),
  none: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
};

export function PrepGlyph({ kind, size = 16 }: { kind: string; size?: number }) {
  return <Glyph size={size}>{PREP_PATHS[kind] ?? PREP_PATHS.none}</Glyph>;
}

/** The dominant growth class of a complexity line such as "O(n log n) time · O(1) space". */
function growthClass(complexity: string): GrowthClass | null {
  const time = complexity.split('·')[0]?.toLowerCase().trim() ?? '';
  if (/2ⁿ|2\^|n!|exponential/.test(time)) return 'exponential';
  if (/²|\^2|×/.test(time)) return 'quadratic';
  if (/[a-z)]\s+log/.test(time)) return 'linearithmic';
  if (/log/.test(time)) return 'logarithmic';
  if (/^(near )?o\(1\)/.test(time)) return 'constant';
  if (/o\(/.test(time)) return 'linear';
  return null;
}

type GrowthClass =
  | 'constant'
  | 'logarithmic'
  | 'linear'
  | 'linearithmic'
  | 'quadratic'
  | 'exponential';

const GROWTH_CURVES: Record<GrowthClass, string> = {
  constant: 'M3 15h18',
  logarithmic: 'M3 19C6 10 10 8 21 7',
  linear: 'M3 20 21 5',
  linearithmic: 'M3 20C9 16 14 11 21 3',
  quadratic: 'M3 20C12 20 17 15 21 3',
  exponential: 'M3 20C14 20 18 17 20 3',
};

const GROWTH_LABELS: Record<GrowthClass, string> = {
  constant: 'constant time',
  logarithmic: 'logarithmic time',
  linear: 'linear time',
  linearithmic: 'n log n time',
  quadratic: 'polynomial time',
  exponential: 'exponential time',
};

export function ComplexityCurve({ complexity }: { complexity: string }) {
  const growth = growthClass(complexity);
  if (!growth) return null;
  return (
    <span
      className={`rooms-studio__curve rooms-studio__curve--${growth}`}
      title={GROWTH_LABELS[growth]}
    >
      <svg viewBox="0 0 24 24" width="38" height="38" aria-hidden="true" focusable="false">
        <path d="M3 20V4M3 20h18" className="rooms-studio__curve-axis" />
        <path d={GROWTH_CURVES[growth]} className="rooms-studio__curve-line" />
      </svg>
      <span className="rooms-studio__sr">{GROWTH_LABELS[growth]}</span>
    </span>
  );
}
