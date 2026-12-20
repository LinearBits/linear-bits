import { Skeleton } from '@linearbits/design';
import { TONE_CHIP, type UiTone } from '@linearbits/design/ui/tone';
import { cn } from '@/lib/utils/cn';
import type { ProAccess } from '../hooks/proAccess';

function badge(access: Exclude<ProAccess, 'checking'>, planName: string): [UiTone, string] {
  switch (access) {
    case 'included':
      return ['good', 'Included'];
    case 'limited':
      return ['accent', `More on ${planName}`];
    case 'locked':
    case 'signed-out':
      return ['accent', planName];
    case 'session-expired':
      return ['warn', 'Sign in again'];
    case 'unconfirmed':
      return ['warn', 'Plan not confirmed'];
    case 'unavailable':
      return ['muted', 'Not available yet'];
  }
}

export function ProAccessBadge({
  access,
  planName,
  className,
}: {
  access: ProAccess;
  planName: string;
  className?: string;
}) {
  if (access === 'checking') {
    return <Skeleton ariaLabel="Checking your plan" className={cn('h-5 w-16', className)} />;
  }
  const [tone, label] = badge(access, planName);
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs font-medium',
        TONE_CHIP[tone],
        className,
      )}
    >
      {label}
    </span>
  );
}
