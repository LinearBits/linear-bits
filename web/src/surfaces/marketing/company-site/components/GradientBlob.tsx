import { cn } from '@/lib/utils/cn';

interface GradientBlobProps {
  className?: string;
  from?: string;
  to?: string;
  /** Unique gradient id — required when more than one blob is on the page. */
  id: string;
  float?: 'slow' | 'slower' | 'none';
}

/** A soft, out-of-focus decorative SVG blob used behind sections. */
export function GradientBlob({
  className,
  from = 'var(--accent)',
  to = 'var(--primary)',
  id,
  float = 'slow',
}: GradientBlobProps) {
  return (
    <svg
      viewBox="0 0 200 200"
      className={cn(
        'site-blob pointer-events-none absolute -z-10 blur-2xl opacity-40',
        float === 'slow' && 'float-slow',
        float === 'slower' && 'float-slower',
        className,
      )}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={id} cx="50%" cy="40%" r="60%">
          <stop offset="0%" stopColor={from} stopOpacity="0.9" />
          <stop offset="70%" stopColor={to} stopOpacity="0.35" />
          <stop offset="100%" stopColor={to} stopOpacity="0" />
        </radialGradient>
      </defs>
      <path
        fill={`url(#${id})`}
        d="M46 -63C61 -52 74 -39 78 -24C83 -8 79 11 71 28C62 45 49 61 32 69C15 77 -6 78 -25 71C-44 65 -62 51 -70 33C-78 15 -76 -7 -68 -26C-59 -44 -44 -58 -27 -68C-9 -78 11 -83 26 -78C42 -73 31 -74 46 -63Z"
        transform="translate(100 100)"
      />
    </svg>
  );
}
