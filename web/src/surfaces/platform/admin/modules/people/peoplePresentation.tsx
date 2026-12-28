import { BadgeCheckIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { consoleChrome } from '@admin/shell/console/consoleChrome';

export const MUTED_LINE = 'text-xs text-ink3';

export const GOOD_BADGE = cn(
  consoleChrome.badge,
  'border-[color:color-mix(in_srgb,var(--good)_35%,transparent)] bg-[color:color-mix(in_srgb,var(--good)_10%,transparent)] text-good',
);

/** `hiring_manager` → `Hiring manager`. */
export function humanWord(value: string): string {
  const words = value.replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : '—';
}

export function VerifiedBadge({ verified }: { verified: boolean }) {
  return verified ? (
    <span className={GOOD_BADGE} title="Email verified">
      <BadgeCheckIcon className="mr-1 h-3 w-3" aria-hidden="true" />
      Verified
    </span>
  ) : (
    <span className={consoleChrome.badge} title="Email not verified">
      Unverified
    </span>
  );
}
