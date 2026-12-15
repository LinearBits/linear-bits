import type { ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';

const DOT = { fill: 'currentColor', stroke: 'none' } as const;

/**
 * 16×16 line marks for the Library filters, drawn on one grid so section
 * heads, options and tiles read as a set. Stroke weight lives in CSS
 * (`.library-glyph`); every mark is `currentColor` only.
 */
const GLYPHS = {
  filters: (
    <>
      <path d="M2.5 5 H5.15 M7.85 5 H13.5 M2.5 11 H8.15 M10.85 11 H13.5" />
      <circle cx="6.5" cy="5" r="1.35" />
      <circle cx="9.5" cy="11" r="1.35" />
    </>
  ),
  progress: (
    <>
      <circle cx="8" cy="8" r="5.4" strokeOpacity="0.32" />
      <path d="M8 2.6 A5.4 5.4 0 1 1 2.6 8" />
    </>
  ),
  difficulty: (
    <>
      <path d="M4 12.6 V9.9" />
      <path d="M8 12.6 V7.4" />
      <path d="M12 12.6 V4.9" />
    </>
  ),
  course: (
    <>
      <path d="M2.6 3.7 C4.3 4.45 6.2 4.45 8 3.7 V12.35 C6.2 13.05 4.3 13.05 2.6 12.35 Z" />
      <path d="M13.4 3.7 C11.7 4.45 9.8 4.45 8 3.7 V12.35 C9.8 13.05 11.7 13.05 13.4 12.35 Z" />
    </>
  ),
  company: (
    <>
      <path d="M3.4 13.4 V3.2 H9.6 V13.4" />
      <path d="M9.6 6.4 H12.6 V13.4" />
      <path d="M2.4 13.4 H13.6" />
      <path d="M5.4 5.6 H7.6 M5.4 8 H7.6 M5.4 10.4 H7.6" />
    </>
  ),
  game: (
    <>
      <path d="M5 4.9 H11 C12.9 4.9 14 6.6 14 8.7 C14 10.4 13.3 11.5 12.2 11.5 C11.3 11.5 10.8 10.6 10.2 10 H5.8 C5.2 10.6 4.7 11.5 3.8 11.5 C2.7 11.5 2 10.4 2 8.7 C2 6.6 3.1 4.9 5 4.9 Z" />
      <path d="M5.2 6.8 V9 M4.1 7.9 H6.3" />
      <circle cx="10.4" cy="7.3" r="0.6" style={DOT} />
      <circle cx="11.7" cy="8.6" r="0.6" style={DOT} />
    </>
  ),
  map: (
    <>
      <path d="M8 2.45 C5.35 2.45 3.45 4.35 3.45 6.65 C3.45 9.45 8 13.6 8 13.6 C8 13.6 12.55 9.45 12.55 6.65 C12.55 4.35 10.65 2.45 8 2.45 Z" />
      <circle cx="8" cy="6.6" r="1.35" />
    </>
  ),
  all: (
    <>
      <rect x="2.9" y="2.9" width="4.2" height="4.2" rx="1" />
      <rect x="8.9" y="2.9" width="4.2" height="4.2" rx="1" />
      <rect x="2.9" y="8.9" width="4.2" height="4.2" rx="1" />
      <rect x="8.9" y="8.9" width="4.2" height="4.2" rx="1" />
    </>
  ),
  quiz: (
    <>
      <circle cx="8" cy="8" r="5.15" />
      <path d="M6.25 6.45 C6.25 5.35 7.05 4.7 8.05 4.7 C9.15 4.7 9.9 5.35 9.9 6.35 C9.9 7.25 9.25 7.65 8.45 8.1 C8.05 8.35 8 8.65 8 9.05" />
      <circle cx="8" cy="11.15" r="0.7" style={DOT} />
    </>
  ),
  todo: <circle cx="8" cy="8" r="5.15" />,
  attempted: (
    <>
      <circle cx="8" cy="8" r="5.15" />
      <path d="M8 4.15 V8 H11.15" />
    </>
  ),
  solved: (
    <>
      <circle cx="8" cy="8" r="5.15" />
      <path d="M5.55 8.15 L7.2 9.8 L10.55 6.35" />
    </>
  ),
  saved: <path d="M4.7 2.9 H11.3 V13.15 L8 10.85 L4.7 13.15 Z" />,
  unplayed: <path d="M6.15 4.35 L11.55 8 L6.15 11.65 Z" />,
  playing: (
    <>
      <path d="M6 4.6 V11.4" />
      <path d="M10 4.6 V11.4" />
    </>
  ),
  cleared: (
    <>
      <path d="M4.35 13.15 V3.45" />
      <path d="M4.35 3.7 H11.35 L9.45 6.35 L11.35 9 H4.35" />
    </>
  ),
} satisfies Record<string, ReactNode>;

export type LibraryGlyphId = keyof typeof GLYPHS;

/** Three rising bars; `level` dims the bars above it (Easy 1, Medium 2, Hard 3). */
function DifficultyBars({ level }: { level: 1 | 2 | 3 }) {
  return (
    <>
      {['M4 12.6 V9.9', 'M8 12.6 V7.4', 'M12 12.6 V4.9'].map((d, index) => (
        <path key={d} d={d} strokeOpacity={index < level ? 1 : 0.28} />
      ))}
    </>
  );
}

export function LibraryFilterGlyph({
  id,
  level,
  className,
}: {
  id: LibraryGlyphId;
  /** Only for `difficulty`: how many bars stand at full strength. */
  level?: 1 | 2 | 3 | undefined;
  className?: string | undefined;
}) {
  return (
    <svg className={cn('library-glyph', className)} viewBox="0 0 16 16" aria-hidden>
      {id === 'difficulty' && level ? <DifficultyBars level={level} /> : GLYPHS[id]}
    </svg>
  );
}
