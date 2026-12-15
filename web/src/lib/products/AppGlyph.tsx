import type { CSSProperties, ReactElement } from 'react';

/*
 * Abstract app marks: two or three flat shapes per app, overlapped with
 * `multiply` so every overlap prints a third, darker tone — the layered,
 * paper-cut look of a calm app launcher. Drawn on a 48×48 grid, meant to sit
 * on a light tile.
 */
const C = {
  green: '#34c27a',
  teal: '#1fb3a3',
  deep: '#22675f',
  gold: '#f6b93b',
  coral: '#f07560',
  plum: '#7d4b78',
  sky: '#4a9be6',
} as const;

const MIX: CSSProperties = { mixBlendMode: 'multiply' };

export const APP_GLYPHS: Record<string, ReactElement> = {
  courses: (
    <>
      <path d="M6 13c6-3 12-3 18 1v23c-6-4-12-4-18-1z" fill={C.teal} />
      <path d="M42 13c-6-3-12-3-18 1v23c6-4 12-4 18-1z" fill={C.green} style={MIX} />
      <circle cx="35" cy="11" r="5" fill={C.gold} style={MIX} />
    </>
  ),
  studio: (
    <>
      <rect x="6" y="8" width="28" height="24" rx="5" fill={C.sky} />
      <circle cx="31" cy="31" r="11" fill={C.coral} style={MIX} />
      <path d="M28 26.5v9l7.5-4.5z" fill="#fff" />
    </>
  ),
  plans: (
    <>
      <rect x="7" y="27" width="13" height="14" rx="3.5" fill={C.gold} />
      <rect x="16" y="18" width="13" height="23" rx="3.5" fill={C.coral} style={MIX} />
      <rect x="25" y="8" width="13" height="33" rx="3.5" fill={C.plum} style={MIX} />
    </>
  ),
  'memory-rooms': (
    <>
      <path d="M8 22 24 9l16 13v18a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z" fill={C.teal} />
      <path d="M18 42V31a6 6 0 0 1 12 0v11z" fill={C.gold} style={MIX} />
      <circle cx="36" cy="11" r="5.5" fill={C.coral} style={MIX} />
    </>
  ),
  'tech-hub': (
    <>
      <rect x="6" y="8" width="24" height="14" rx="4" fill={C.teal} />
      <rect x="18" y="17" width="24" height="14" rx="4" fill={C.sky} style={MIX} />
      <rect x="10" y="26" width="28" height="14" rx="4" fill={C.green} style={MIX} />
    </>
  ),
  'mind-maps': (
    <>
      <circle cx="21" cy="24" r="11" fill={C.green} />
      <circle cx="34" cy="13" r="7" fill={C.sky} style={MIX} />
      <circle cx="34" cy="35" r="7" fill={C.coral} style={MIX} />
      <circle cx="10" cy="37" r="5" fill={C.gold} style={MIX} />
    </>
  ),
  'job-search': (
    <>
      <rect x="6" y="7" width="24" height="29" rx="5" fill={C.gold} />
      <circle cx="27" cy="25" r="10" fill={C.sky} style={MIX} />
      <circle cx="27" cy="25" r="5" fill="#fff" />
      <path d="M34.5 32.5 41 39" stroke={C.deep} strokeWidth="5" strokeLinecap="round" />
    </>
  ),
  pipeline: (
    <>
      <rect x="6" y="8" width="36" height="12" rx="6" fill={C.sky} />
      <rect x="11" y="18" width="26" height="12" rx="6" fill={C.teal} style={MIX} />
      <rect x="16" y="28" width="16" height="12" rx="6" fill={C.green} style={MIX} />
    </>
  ),
  resumes: (
    <>
      <rect
        x="15"
        y="6"
        width="23"
        height="31"
        rx="4"
        fill={C.plum}
        transform="rotate(9 26.5 21.5)"
      />
      <rect x="9" y="11" width="23" height="31" rx="4" fill={C.gold} style={MIX} />
      <path d="M14 21h13M14 27h13M14 33h8" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  interviews: (
    <>
      <path
        d="M6 12a6 6 0 0 1 6-6h14a6 6 0 0 1 6 6v8a6 6 0 0 1-6 6h-9l-7 6v-6.4A6 6 0 0 1 6 20z"
        fill={C.coral}
      />
      <path
        d="M42 24a6 6 0 0 0-6-6H22a6 6 0 0 0-6 6v8a6 6 0 0 0 6 6h9l7 6v-6.4A6 6 0 0 0 42 32z"
        fill={C.sky}
        style={MIX}
      />
    </>
  ),
  'cover-letters': (
    <>
      <rect x="6" y="12" width="36" height="26" rx="5" fill={C.gold} />
      <path d="M8 13h32L24 29z" fill={C.coral} style={MIX} />
      <circle cx="24" cy="28" r="4.5" fill={C.plum} style={MIX} />
    </>
  ),
  pos: (
    <>
      <rect x="9" y="6" width="23" height="36" rx="5" fill={C.plum} />
      <rect x="13" y="10" width="15" height="11" rx="2.5" fill={C.sky} />
      <circle cx="34" cy="32" r="9" fill={C.gold} style={MIX} />
    </>
  ),
  inventory: (
    <>
      <rect x="6" y="24" width="19" height="17" rx="3.5" fill={C.gold} />
      <rect x="23" y="24" width="19" height="17" rx="3.5" fill={C.coral} style={MIX} />
      <rect x="14.5" y="8" width="19" height="17" rx="3.5" fill={C.teal} style={MIX} />
    </>
  ),
  purchasing: (
    <>
      <path d="M9 17h30l-2.6 22.4A3 3 0 0 1 33.4 42H14.6a3 3 0 0 1-3-2.6z" fill={C.coral} />
      <path
        d="M17 20v-5a7 7 0 0 1 14 0v5"
        fill="none"
        stroke={C.plum}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <circle cx="33" cy="33" r="8" fill={C.gold} style={MIX} />
    </>
  ),
  finance: (
    <>
      <circle cx="21" cy="27" r="15" fill={C.teal} />
      <path d="M26 7a15 15 0 0 1 15 15H26z" fill={C.gold} style={MIX} />
      <rect x="30" y="30" width="11" height="11" rx="3" fill={C.plum} style={MIX} />
    </>
  ),
  people: (
    <>
      <circle cx="18" cy="16" r="7" fill={C.plum} />
      <path d="M5 41a13 13 0 0 1 26 0z" fill={C.plum} />
      <circle cx="31" cy="19" r="7" fill={C.coral} style={MIX} />
      <path d="M18 42a13 13 0 0 1 26 0z" fill={C.coral} style={MIX} />
    </>
  ),
};

const FALLBACK = (
  <>
    <circle cx="20" cy="22" r="12" fill={C.teal} />
    <circle cx="29" cy="28" r="12" fill={C.gold} style={MIX} />
  </>
);

export function AppGlyph({ id, className }: { id: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{ isolation: 'isolate' }}
    >
      {APP_GLYPHS[id] ?? FALLBACK}
    </svg>
  );
}
