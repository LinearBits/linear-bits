import type { ReactElement } from 'react';
import type { BigOCityGuideId } from '@/lib/memory/bigOCityCastSummary';

const SIGIL_PATHS: Record<BigOCityGuideId, ReactElement> = {
  link: (
    <>
      <rect x="2" y="9" width="4" height="6" rx="1" />
      <rect x="7" y="9" width="4" height="6" rx="1" />
      <rect x="12" y="9" width="4" height="6" rx="1" />
      <rect x="17" y="9" width="4" height="6" rx="1" />
    </>
  ),
  tya: (
    <>
      <rect x="6" y="16" width="12" height="4" rx="1" />
      <rect x="6" y="11" width="12" height="4" rx="1" />
      <rect x="6" y="6" width="12" height="4" rx="1" />
    </>
  ),
  quest: (
    <>
      <rect x="3" y="9" width="4" height="6" rx="1" />
      <rect x="8" y="9" width="4" height="6" rx="1" />
      <rect x="13" y="9" width="4" height="6" rx="1" />
      <path d="M19 12h3M20 10l2 2-2 2" />
    </>
  ),
  leo: (
    <>
      <rect x="3" y="4" width="8" height="7" rx="1" />
      <rect x="13" y="4" width="8" height="7" rx="1" />
      <rect x="3" y="13" width="8" height="7" rx="1" />
      <rect x="13" y="13" width="8" height="7" rx="1" />
    </>
  ),
  dex: (
    <>
      <circle cx="12" cy="4.5" r="2.3" />
      <circle cx="4.5" cy="15" r="2.3" />
      <circle cx="19.5" cy="15" r="2.3" />
      <circle cx="12" cy="20" r="2.3" />
      <path d="M10.4 6.4 6 12.9M13.6 6.4 18 12.9M6.3 16.6 10.2 19M17.7 16.6 13.8 19" />
    </>
  ),
  bitty: (
    <>
      <circle cx="12" cy="4" r="2" />
      <circle cx="6" cy="12" r="2" />
      <circle cx="18" cy="12" r="2" />
      <circle cx="3" cy="20" r="2" />
      <circle cx="9" cy="20" r="2" />
      <path d="M10.7 5.6 7.3 10.4M13.3 5.6 16.7 10.4M5 13.7 3.7 18M7 13.7 8.3 18" />
    </>
  ),
  ness: (
    <>
      <circle cx="4.5" cy="12" r="2.4" />
      <circle cx="12" cy="12" r="2.4" />
      <circle cx="19.5" cy="12" r="2.4" />
      <path d="M7 12h2.4M14.6 12H17" />
    </>
  ),
  h: (
    <>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" />
    </>
  ),
  bruno: (
    <>
      <circle cx="9" cy="12" r="6" />
      <circle cx="15" cy="12" r="6" />
    </>
  ),
  buffer: (
    <>
      <path d="M3 12h3M18 12h3" />
      <rect x="6.5" y="8.5" width="4" height="7" rx="1.2" />
      <rect x="13.5" y="8.5" width="4" height="7" rx="1.2" />
      <path d="M10.5 12h3" />
    </>
  ),
  gigabyte: (
    <>
      <path d="M2 20 8.5 8l4 6.5L16 9l6 11z" />
      <path d="M7 20v-3M11 20v-2M15 20v-3M19 20v-2" />
    </>
  ),
};

export function CityGuideSigil({
  guideId,
  className = 'city-guide-mark__sigil',
}: {
  guideId: BigOCityGuideId;
  className?: string;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {SIGIL_PATHS[guideId]}
    </svg>
  );
}
