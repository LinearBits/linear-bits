import type { JSX } from 'react';
import { cx } from './cx';

export type SpotIllustrationName =
  | 'empty-table'
  | 'empty-search'
  | 'empty-inbox'
  | 'empty-extensions'
  | 'empty-board'
  | 'empty-calendar'
  | 'not-found'
  | 'error-state';

export interface SpotIllustrationProps {
  readonly name: SpotIllustrationName;
  readonly size?: 'sm' | 'md' | 'lg' | undefined;
  readonly className?: string | undefined;
}

const SIZE_CLS = {
  sm: 'h-12 w-16',
  md: 'h-16 w-24',
  lg: 'h-24 w-32',
} as const;

function renderScene(name: SpotIllustrationName): JSX.Element {
  switch (name) {
    case 'empty-table':
      return (
        <>
          <rect
            x="14"
            y="14"
            width="92"
            height="56"
            rx="8"
            fill="var(--panel2, currentColor)"
            fillOpacity="0.65"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
          />
          <path d="M14 28H106" stroke="var(--edge, currentColor)" strokeWidth="1.5" />
          <rect
            x="22"
            y="19"
            width="20"
            height="4"
            rx="2"
            fill="var(--accent, currentColor)"
            fillOpacity="0.8"
          />
          <rect x="48" y="19" width="24" height="4" rx="2" fill="currentColor" fillOpacity="0.24" />
          <rect x="78" y="19" width="18" height="4" rx="2" fill="currentColor" fillOpacity="0.24" />
          <rect x="22" y="36" width="52" height="4" rx="2" fill="currentColor" fillOpacity="0.2" />
          <rect x="80" y="36" width="16" height="4" rx="2" fill="currentColor" fillOpacity="0.14" />
          <rect x="22" y="47" width="40" height="4" rx="2" fill="currentColor" fillOpacity="0.16" />
          <rect x="80" y="47" width="16" height="4" rx="2" fill="currentColor" fillOpacity="0.12" />
          <rect
            x="22"
            y="57"
            width="74"
            height="6"
            rx="3"
            fill="none"
            stroke="var(--accent, currentColor)"
            strokeOpacity="0.55"
            strokeWidth="1.25"
            strokeDasharray="3 3"
          />
          <circle
            cx="96"
            cy="56"
            r="9"
            fill="var(--panel, #fff)"
            stroke="var(--accent, currentColor)"
            strokeWidth="1.6"
          />
          <path
            d="M96 52V60M92 56H100"
            stroke="var(--accent, currentColor)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      );
    case 'empty-search':
      return (
        <>
          <rect
            x="16"
            y="18"
            width="64"
            height="46"
            rx="8"
            fill="var(--panel2, currentColor)"
            fillOpacity="0.55"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
          />
          <rect x="24" y="28" width="32" height="4" rx="2" fill="currentColor" fillOpacity="0.24" />
          <rect x="24" y="37" width="46" height="4" rx="2" fill="currentColor" fillOpacity="0.16" />
          <rect x="24" y="46" width="24" height="4" rx="2" fill="currentColor" fillOpacity="0.14" />
          <circle
            cx="78"
            cy="42"
            r="16"
            fill="var(--panel, #fff)"
            fillOpacity="0.92"
            stroke="var(--accent, currentColor)"
            strokeWidth="2"
          />
          <circle cx="78" cy="42" r="9" fill="var(--accent, currentColor)" fillOpacity="0.12" />
          <path
            d="M90 54L103 67"
            stroke="var(--accent, currentColor)"
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <path
            d="M74 42H82"
            stroke="var(--accent, currentColor)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      );
    case 'empty-inbox':
      return (
        <>
          <path
            d="M18 36L28 18H92L102 36V62C102 65.3 99.3 68 96 68H24C20.7 68 18 65.3 18 62V36Z"
            fill="var(--panel2, currentColor)"
            fillOpacity="0.65"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
          />
          <path
            d="M18 38H44L50 47H70L76 38H102"
            fill="none"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
            strokeLinejoin="round"
          />
          <circle
            cx="60"
            cy="28"
            r="11"
            fill="var(--panel, #fff)"
            stroke="var(--good, var(--accent, currentColor))"
            strokeWidth="1.75"
          />
          <path
            d="M55 28L58.5 31.5L65.5 24.5"
            fill="none"
            stroke="var(--good, var(--accent, currentColor))"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      );
    case 'empty-extensions':
      return (
        <>
          <rect
            x="22"
            y="24"
            width="28"
            height="28"
            rx="6"
            fill="var(--panel2, currentColor)"
            fillOpacity="0.7"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
          />
          <rect
            x="56"
            y="36"
            width="28"
            height="28"
            rx="6"
            fill="var(--panel2, currentColor)"
            fillOpacity="0.55"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
          />
          <rect
            x="64"
            y="14"
            width="28"
            height="28"
            rx="6"
            fill="var(--accent, currentColor)"
            fillOpacity="0.14"
            stroke="var(--accent, currentColor)"
            strokeWidth="1.6"
            strokeDasharray="3 2.5"
          />
          <path
            d="M78 22V34M72 28H84"
            stroke="var(--accent, currentColor)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
        </>
      );
    case 'empty-board':
      return (
        <>
          {[16, 48, 80].map((x, idx) => (
            <g key={x}>
              <rect
                x={x}
                y="14"
                width="26"
                height="56"
                rx="6"
                fill="var(--panel2, currentColor)"
                fillOpacity={idx === 1 ? '0.75' : '0.45'}
                stroke={idx === 1 ? 'var(--accent, currentColor)' : 'var(--edge, currentColor)'}
                strokeOpacity={idx === 1 ? '0.65' : '1'}
                strokeWidth="1.4"
              />
              <rect
                x={x + 4}
                y="20"
                width="14"
                height="3.5"
                rx="1.75"
                fill="currentColor"
                fillOpacity="0.28"
              />
              <rect
                x={x + 4}
                y="28"
                width="18"
                height="13"
                rx="3"
                fill="var(--panel, #fff)"
                stroke="var(--edge, currentColor)"
                strokeWidth="1"
              />
              {idx !== 2 ? (
                <rect
                  x={x + 4}
                  y="45"
                  width="18"
                  height="11"
                  rx="3"
                  fill="var(--panel, #fff)"
                  fillOpacity="0.7"
                  stroke="var(--edge, currentColor)"
                  strokeWidth="1"
                  strokeDasharray={idx === 1 ? '2.5 2' : undefined}
                />
              ) : null}
            </g>
          ))}
        </>
      );
    case 'empty-calendar':
      return (
        <>
          <rect
            x="20"
            y="18"
            width="80"
            height="52"
            rx="8"
            fill="var(--panel2, currentColor)"
            fillOpacity="0.6"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
          />
          <path d="M20 31H100" stroke="var(--edge, currentColor)" strokeWidth="1.5" />
          <path
            d="M38 13V22M82 13V22"
            stroke="var(--accent, currentColor)"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
          {[30, 48, 66, 84].map((x) => (
            <rect
              key={`r1-${x}`}
              x={x - 4}
              y="38"
              width="10"
              height="8"
              rx="2"
              fill="currentColor"
              fillOpacity="0.14"
            />
          ))}
          <rect x="26" y="52" width="10" height="8" rx="2" fill="currentColor" fillOpacity="0.14" />
          <rect
            x="44"
            y="52"
            width="28"
            height="8"
            rx="2"
            fill="var(--accent, currentColor)"
            fillOpacity="0.28"
            stroke="var(--accent, currentColor)"
            strokeWidth="1.2"
          />
          <rect x="80" y="52" width="10" height="8" rx="2" fill="currentColor" fillOpacity="0.14" />
        </>
      );
    case 'not-found':
      return (
        <>
          <circle
            cx="60"
            cy="42"
            r="26"
            fill="var(--panel2, currentColor)"
            fillOpacity="0.65"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
            strokeDasharray="4 3"
          />
          <circle
            cx="60"
            cy="42"
            r="18"
            fill="var(--panel, #fff)"
            stroke="var(--accent, currentColor)"
            strokeWidth="1.6"
          />
          <polygon points="60,29 65,42 60,46 55,42" fill="var(--accent, currentColor)" />
          <polygon points="60,55 55,42 60,38 65,42" fill="currentColor" fillOpacity="0.22" />
          <circle cx="60" cy="42" r="2.2" fill="var(--panel, #fff)" />
          <path
            d="M20 64L30 56M90 28L100 20"
            stroke="var(--edge, currentColor)"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </>
      );
    case 'error-state':
      return (
        <>
          <path
            d="M60 14L98 66H22L60 14Z"
            fill="var(--bad, #ef4444)"
            fillOpacity="0.1"
            stroke="var(--bad, #ef4444)"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M60 33V48"
            stroke="var(--bad, #ef4444)"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="60" cy="56" r="2.2" fill="var(--bad, #ef4444)" />
        </>
      );
  }
}

/**
 * Token-bound lightweight geometric SVG spot illustration for empty states,
 * search dead-ends, 404 routes, and blank tables. Adapts automatically to
 * light/dark/profile-hue themes via CSS custom properties.
 */
export function SpotIllustration({ name, size = 'md', className }: SpotIllustrationProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 120 84"
      fill="none"
      className={cx('shrink-0 text-ink3', SIZE_CLS[size], className)}
    >
      {renderScene(name)}
    </svg>
  );
}
