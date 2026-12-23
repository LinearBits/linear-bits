import { ArrowUpRightIcon } from 'lucide-react';
import { Button } from '@linearbits/design';
import { useAppLink } from '@/hooks/useAppLink';
import { cn } from '@/lib/utils/cn';
import type { ProFeatureAction } from '../hooks/useProFeatureAction';

export function ProFeatureActionButton({
  action,
  variant,
  size = 'sm',
  describes,
  className,
}: {
  action: ProFeatureAction;
  variant: 'primary' | 'default';
  size?: 'sm' | 'md';
  /** Feature title, when the button's own text would repeat down a list. */
  describes?: string;
  className?: string;
}) {
  const link = useAppLink();
  const name = describes ? { 'aria-label': `${action.label}: ${describes}` } : {};
  const classes = cn('pointer-coarse:min-h-11', className);
  if (action.kind === 'ask') {
    return (
      <Button variant={variant} size={size} className={classes} onClick={action.run} {...name}>
        {action.label}
      </Button>
    );
  }
  return (
    <Button asChild variant={variant} size={size} className={classes}>
      <a {...link(action.href)} {...name}>
        {action.label}
        <ArrowUpRightIcon className="size-3.5" aria-hidden />
      </a>
    </Button>
  );
}
