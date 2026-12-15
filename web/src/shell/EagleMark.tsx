import { publicAppUrl } from '@linearbits/shared/api/config';
import { SITE_NAME, siteOperator } from '@/lib/seo/site';
import { cn } from '@/lib/utils/cn';

/** Same "Sampled Line" mark used by linear-company (`BrandMark`). */
export function EagleMark({ className }: { className?: string }) {
  const operator = siteOperator(publicAppUrl(), import.meta.env.VITE_PUBLIC_OPERATOR);
  const label = `${operator.productName ?? SITE_NAME} brand mark`;
  const markClassName = cn('algo-mark shrink-0', className);
  if (operator.logoPath) {
    return (
      <img
        src={operator.logoPath}
        alt={label}
        width="64"
        height="64"
        className={cn(markClassName, 'object-contain')}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label={label}
      role="img"
      className={markClassName}
    >
      <rect width="64" height="64" rx="14" fill="#0b2522" />
      <rect
        x="0.75"
        y="0.75"
        width="62.5"
        height="62.5"
        rx="13.25"
        fill="none"
        stroke="rgba(229,255,249,0.16)"
        strokeWidth="1.5"
      />
      <line x1="8" y1="56" x2="56" y2="8" stroke="#e5fff9" strokeWidth="6" strokeLinecap="round" />
      <rect x="10" y="42" width="12" height="12" rx="1.5" fill="#4fd3c4" />
      <rect x="26" y="26" width="12" height="12" rx="1.5" fill="#3ad07f" />
      <rect x="42" y="10" width="12" height="12" rx="1.5" fill="#4fd3c4" />
    </svg>
  );
}
