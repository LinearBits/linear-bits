import { memo, useEffect } from 'react';
import { BadgeCheckIcon } from 'lucide-react';
import { canonicalItemId } from '@/lib/content/itemAliases';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { useProblemVerifiedAt } from '@/lib/problem/problemVerificationStore';
import { ensureProblemVerificationsLoaded } from '@/shell/config/loadProblemVerifications';
import { cn } from '@/lib/utils/cn';
import './problem-verified-badge.css';

const VERIFIED_DATE_FORMAT_TOKEN = createRuntimeToken<Intl.DateTimeFormat>(
  'learning/verified-date-format',
);

function verifiedDate(runtime: AppRuntime, iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return '';
  const formatter = runtime.get(
    VERIFIED_DATE_FORMAT_TOKEN,
    () =>
      new Intl.DateTimeFormat(undefined, {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }),
  );
  return formatter.format(parsed);
}

/**
 * The "reviewed and verified" seal on a problem. Renders nothing until the
 * problem is verified, so unreviewed problems carry no "unverified" stigma.
 * `pill` spells the word out (problem mastheads); `icon` is the seal alone
 * (panel headers, library rows).
 */
export const ProblemVerifiedBadge = memo(function ProblemVerifiedBadge({
  itemId,
  variant = 'icon',
  className,
}: Readonly<{ itemId: string; variant?: 'icon' | 'pill'; className?: string }>) {
  const runtime = useAppRuntime();
  // Keyed by problem: a legacy alias id shows its curated twin's seal.
  const verifiedAt = useProblemVerifiedAt(canonicalItemId(itemId));
  useEffect(() => {
    ensureProblemVerificationsLoaded(runtime);
  }, [runtime]);
  if (!verifiedAt) return null;
  const date = verifiedDate(runtime, verifiedAt);
  const description = date
    ? `Verified: reviewed by the LinearBits team on ${date}`
    : 'Verified: reviewed by the LinearBits team';
  return (
    <span
      className={cn('problem-verified', `problem-verified--${variant}`, className)}
      role="img"
      aria-label={description}
      title={description}
      data-verified-at={verifiedAt}
    >
      <BadgeCheckIcon aria-hidden="true" className="problem-verified__seal" />
      {variant === 'pill' ? <span className="problem-verified__label">Verified</span> : null}
    </span>
  );
});
