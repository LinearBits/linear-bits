import type { ReactElement } from 'react';
import type { IconKey } from '@/surfaces/marketing/company-site/data/company';

interface IconProps {
  name: IconKey;
  className?: string;
  strokeWidth?: number;
}

/**
 * A small, cohesive stroke-icon set drawn inline (no icon-font, no external
 * fetch) so every glyph shares the same weight and rounds as the brand.
 */
export function Icon({ name, className, strokeWidth = 1.6 }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      focusable="false"
    >
      {PATHS[name]}
    </svg>
  );
}

const PATHS: Record<IconKey, ReactElement> = {
  compass: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5 13 13l-4.5 2.5L11 11z" />
    </>
  ),
  bolt: (
    <>
      <path d="M13 3 5 13h5l-1 8 8-11h-5l1-7Z" />
    </>
  ),
  book: (
    <>
      <path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z" />
      <path d="M6 3v16M9 7h6M9 11h6" />
    </>
  ),
  job: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
      <path d="M3 12h18M12 12v2" />
    </>
  ),
  erp: (
    <>
      <path d="M4 9h16v11H4z" />
      <path d="M4 9 6 4h12l2 5" />
      <path d="M9 20v-5h6v5" />
    </>
  ),
};
