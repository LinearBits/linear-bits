import { cn } from '@/lib/utils/cn';
import { COMPANY } from '@/surfaces/marketing/company-site/data/company';

interface BrandMarkProps {
  className?: string;
  showWordmark?: boolean;
  size?: 'sm' | 'md';
}

/**
 * The LinearBits identity lockup: "The Sampled Line" mark — a 45° line
 * (y = −x + 64) rasterized into three square bits — plus optional wordmark.
 * Canonical geometry lives in docs/brand/.
 */
export function BrandMark({ className, showWordmark = true, size = 'md' }: BrandMarkProps) {
  const chip = size === 'sm' ? 'h-8 w-8' : 'h-10 w-10';
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <svg
        viewBox="0 0 64 64"
        role="img"
        aria-label={`${COMPANY.name} logo`}
        className={cn('shrink-0 drop-shadow-[0_10px_22px_rgba(58,208,127,0.45)]', chip)}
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
        <line
          x1="8"
          y1="56"
          x2="56"
          y2="8"
          stroke="#e5fff9"
          strokeWidth="6"
          strokeLinecap="round"
        />
        <rect x="10" y="42" width="12" height="12" rx="1.5" fill="#4fd3c4" />
        <rect x="26" y="26" width="12" height="12" rx="1.5" fill="#3ad07f" />
        <rect x="42" y="10" width="12" height="12" rx="1.5" fill="#4fd3c4" />
      </svg>
      {showWordmark && (
        <span className="whitespace-nowrap font-brand text-[1.02rem] font-bold tracking-tight text-ink">
          Linear<span className="text-primaryBright">Bits</span>
        </span>
      )}
    </span>
  );
}
