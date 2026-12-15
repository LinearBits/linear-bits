import { publicAppUrl } from '@linearbits/shared/api/config';
import { siteOperator } from '@/lib/seo/site';
import { cn } from '@/lib/utils/cn';
import { EagleMark } from './EagleMark';

const SIZE = {
  sm: 'h-6 w-6 rounded-lg',
  md: 'h-8 w-8 rounded-xl',
} as const;

export function BrandLogo({
  size = 'md',
  className,
}: {
  size?: keyof typeof SIZE;
  className?: string;
}) {
  return (
    <EagleMark
      className={cn(
        'brand-logo shrink-0 ring-1 ring-white/10 shadow-theme-sm',
        SIZE[size],
        className,
      )}
    />
  );
}

/**
 * The one wordmark lockup: "Linear" in ink, "Bits" (or module suffix like "Job") in the accent.
 * Every surface that spells the brand next to {@link BrandLogo} renders this, so the name can
 * never drift between the header, the footer, onboarding and the mobile shell.
 */
export function BrandWordmark({
  className,
  suffix = 'Bits',
}: {
  className?: string;
  suffix?: string;
}) {
  const setting = import.meta.env.VITE_PUBLIC_OPERATOR;
  const productName = setting && siteOperator(publicAppUrl(), setting).productName;
  return (
    <span className={cn('brand-wordmark', className)}>
      {productName && suffix === 'Bits' ? (
        productName
      ) : (
        <>
          Linear<span className="text-accent">{suffix}</span>
        </>
      )}
    </span>
  );
}
