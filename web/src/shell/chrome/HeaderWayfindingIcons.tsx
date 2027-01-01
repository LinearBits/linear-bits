import { createLucideIcon } from 'lucide-react';

/**
 * Filled wayfinding marks for the header row. Lucide outlines wash out at
 * 14–16px; these read as a set beside the BigO City pass.
 */

const FILL = { fill: 'currentColor', stroke: 'none' } as const;

/** Three standing volumes — the public catalog. */
export const LibraryIcon = createLucideIcon('header-library', [
  ['path', { ...FILL, d: 'M3.6 5.2h4.1v14.1H3.6z', key: 'spine-a' }],
  ['path', { ...FILL, d: 'M9.2 3.9h5v15.4h-5z', key: 'spine-b' }],
  ['path', { ...FILL, d: 'M16.3 6.4h4.1v12.9h-4.1z', key: 'spine-c' }],
]);

const PRACTICE_PLATE = { fill: 'var(--ink3, #6b7280)', stroke: 'none' } as const;
const PRACTICE_BAR = { fill: 'var(--warn, #f0b23e)', stroke: 'none' } as const;
const PRACTICE_BODY = { fill: 'var(--accent, #f2754e)', stroke: 'none' } as const;

/** Slim overhead press — Practice. Coral figure, gold bar, steel plates. */
export const PracticeIcon = createLucideIcon('header-practice', [
  ['path', { ...PRACTICE_PLATE, d: 'M1 1.85h1.95v5.55H1z', key: 'plate-l' }],
  ['path', { ...PRACTICE_PLATE, d: 'M21.05 1.85h1.95v5.55H21.05z', key: 'plate-r' }],
  ['path', { ...PRACTICE_PLATE, d: 'M2.95 3h1v3.25H2.95z', key: 'collar-l' }],
  ['path', { ...PRACTICE_PLATE, d: 'M20.05 3h1v3.25H20.05z', key: 'collar-r' }],
  ['path', { ...PRACTICE_BAR, d: 'M3.7 3.9h16.6v1.4H3.7z', key: 'bar' }],
  ['circle', { ...PRACTICE_BODY, cx: '12', cy: '8.85', r: '1.72', key: 'head' }],
  ['path', { ...PRACTICE_BODY, d: 'M6.2 3.55h1.75L10.95 13.2H9.15z', key: 'arm-l' }],
  ['path', { ...PRACTICE_BODY, d: 'M16.05 3.55h1.75L13.05 13.2h1.8z', key: 'arm-r' }],
  [
    'path',
    {
      ...PRACTICE_BODY,
      d: 'M8.95 12.4h6.1L16.25 22.75h-2.35L12 17.15l-1.9 5.6H7.75z',
      key: 'body',
    },
  ],
]);

/** Memory palace: house + glowing locus. Same silhouette as landing GlyphMemory. */
export const MemoryHouseIcon = createLucideIcon('header-memory-house', [
  [
    'path',
    {
      ...FILL,
      fillRule: 'evenodd',
      clipRule: 'evenodd',
      d: 'M12 3.2 2.8 11.2v9.3h18.4v-9.3L12 3.2Zm-2.2 17.3V14.4h4.4v6.1h-4.4Zm1.1-10.6a1.1 1.1 0 1 0 2.2 0 1.1 1.1 0 0 0-2.2 0Z',
      key: 'house',
    },
  ],
]);

/** Compact header mark — Lucide brain, cream stroke and one gold fold. */
export function MemoryBrainMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      aria-hidden
      focusable="false"
    >
      <path
        className="app-header-memory-pill__brain"
        d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"
      />
      <path
        className="app-header-memory-pill__brain"
        d="M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"
      />
      <path
        className="app-header-memory-pill__fold app-header-memory-pill__fold--lit"
        d="M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4"
      />
      <path className="app-header-memory-pill__brain" d="M17.599 6.5a3 3 0 0 0 .399-1.375" />
      <path className="app-header-memory-pill__brain" d="M6.003 5.125A3 3 0 0 0 6.401 6.5" />
      <path className="app-header-memory-pill__brain" d="M3.477 10.896a4 4 0 0 1 .585-.396" />
      <path className="app-header-memory-pill__brain" d="M19.938 10.5a4 4 0 0 1 .585.396" />
      <path className="app-header-memory-pill__brain" d="M6 18a4 4 0 0 1-1.967-.516" />
      <path className="app-header-memory-pill__brain" d="M19.967 17.484A4 4 0 0 1 18 18" />
    </svg>
  );
}
export function HeaderNavigationMark() {
  return (
    <svg
      aria-hidden="true"
      className="app-header__nav-mark"
      width="18"
      height="18"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3.5 5h13M3.5 10h8M3.5 15h5" />
      <path d="m12 13.25 2.25 2.25 2.25-2.25" />
    </svg>
  );
}
