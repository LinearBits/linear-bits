import type { JSX } from 'react';
import { useId, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { ProblemGlyph } from '@/surfaces/learning/learn/marks/ProblemGlyph';

/** FNV-1a, so the same course or item always gets the same pattern. */
function seedOf(key: string): number {
  let hash = 0x811c9dc5;
  for (const char of key) {
    hash ^= char.codePointAt(0) ?? 0;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash;
}

type PatternKind = 'dots' | 'grid' | 'diagonal' | 'rings';
const PATTERNS: readonly PatternKind[] = ['dots', 'grid', 'diagonal', 'rings'];

function PatternShape({ kind }: { kind: PatternKind }) {
  if (kind === 'dots') return <circle cx="5" cy="5" r="1.1" fill="currentColor" />;
  if (kind === 'grid') {
    return <path d="M10 0V10M0 10H10" stroke="currentColor" strokeWidth="0.6" fill="none" />;
  }
  if (kind === 'diagonal') {
    return <path d="M-2 2L2 -2M0 10L10 0M8 12L12 8" stroke="currentColor" strokeWidth="0.7" />;
  }
  return <circle cx="5" cy="5" r="3.2" stroke="currentColor" strokeWidth="0.6" fill="none" />;
}

/**
 * Decorative backdrop: a soft tinted wash, a repeating pattern picked by the
 * seed, and two blurred orbs. Every colour is `currentColor`, set by CSS from
 * the material or track hue, so it follows the theme.
 */
function ArtBackdrop({ seed, className }: { seed: string; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const value = seedOf(seed);
  const pattern = PATTERNS[value % PATTERNS.length] ?? 'dots';
  const rotate = (value >> 3) % 2 ? 0 : 45;
  const orbX = 20 + ((value >> 5) % 60);
  const orbY = 10 + ((value >> 9) % 30);
  return (
    <svg
      className={cn('course-art__backdrop', className)}
      viewBox="0 0 200 100"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern
          id={`${id}-p`}
          width="10"
          height="10"
          patternUnits="userSpaceOnUse"
          patternTransform={`rotate(${rotate})`}
        >
          <PatternShape kind={pattern} />
        </pattern>
        <radialGradient id={`${id}-g`}>
          <stop offset="0" stopColor="currentColor" stopOpacity="0.32" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="100" fill={`url(#${id}-p)`} opacity="0.35" />
      <circle cx={orbX * 2} cy={orbY} r="46" fill={`url(#${id}-g)`} />
      <circle cx={200 - orbX} cy={100 - orbY / 2} r="34" fill={`url(#${id}-g)`} opacity="0.7" />
    </svg>
  );
}

/** An open book with ruled pages and a bookmark — every lesson card. */
function LessonGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M24 13c-4-3-10-4-17-3v25c7-1 13 0 17 3 4-3 10-4 17-3V10c-7-1-13 0-17 3z" />
      <path d="M24 13v25" />
      <path d="M11 17c3-.4 6 0 9 1.2M11 22c3-.4 6 0 9 1.2M11 27c3-.4 6 0 9 1.2" opacity="0.55" />
      <path d="M28 18.2c3-1.2 6-1.6 9-1.2M28 23.2c3-1.2 6-1.6 9-1.2" opacity="0.55" />
      <path d="M31 10v12l3-2.2 3 2.2V10" stroke="var(--accent)" fill="var(--accent-bg)" />
    </svg>
  );
}

/** A rosette badge with a check — every checkpoint card. */
function CheckpointGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M17 30l-4 12 6-3 4 5 3-12M31 30l4 12-6-3-4 5" opacity="0.6" />
      <path d="M24 5l4 3 5-.6 1.7 4.7 4.3 2.6-1 4.9 2 4.5-3.6 3.4-.5 5-5 .9-3 4-4.9-1.9-4.9 1.9-3-4-5-.9-.5-5L7 23.3l2-4.5-1-4.9 4.3-2.6L14 6.4l5 .6z" />
      <circle cx="24" cy="20.5" r="8.5" stroke="var(--good)" />
      <path d="M20 20.6l3 3 5.4-6" stroke="var(--good)" strokeWidth="2.2" />
    </svg>
  );
}

type ArtMaterial = 'learn' | 'practice' | 'check';

/** The picture on a syllabus card: mnemonic glyph for problems, book or badge otherwise. */
export function ItemArt({ item, material }: { item: Item | undefined; material: ArtMaterial }) {
  return (
    <>
      <ArtBackdrop seed={item?.id ?? material} />
      {material === 'practice' && item ? (
        <ProblemGlyph item={item} className="course-art__glyph" strokeWidth={1.6} />
      ) : material === 'check' ? (
        <CheckpointGlyph className="course-art__glyph" />
      ) : (
        <LessonGlyph className="course-art__glyph" />
      )}
    </>
  );
}

/** Course cover: tinted backdrop, an oversized faded icon bleeding off the edge, and a crisp tile. */
export function CourseCover({
  seed,
  icon: Icon,
  logo,
  badge,
}: {
  seed: string;
  icon: LucideIcon;
  logo?: ((props: { className?: string }) => JSX.Element) | null;
  /** Top-right overlay, e.g. the course state pill. */
  badge?: ReactNode;
}) {
  const Logo = logo ?? null;
  return (
    <span className="course-cover">
      <ArtBackdrop seed={seed} />
      <Icon className="course-cover__watermark" strokeWidth={1.1} aria-hidden="true" />
      <span className="course-cover__tile" aria-hidden="true">
        {Logo ? <Logo className="course-cover__logo" /> : <Icon size={26} strokeWidth={1.8} />}
      </span>
      {badge ? <span className="course-cover__badge">{badge}</span> : null}
    </span>
  );
}
