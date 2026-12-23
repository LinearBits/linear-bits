import { ArrowRightIcon } from 'lucide-react';
import { focusRing } from '@linearbits/design/ui/typography';
import { useAppLink } from '@/hooks/useAppLink';
import { cn } from '@/lib/utils/cn';
import { useProNextSteps } from '../hooks/useProNextSteps';

/** Work already waiting for this account. Renders nothing when there is none. */
export function ProNextSteps() {
  const steps = useProNextSteps();
  const link = useAppLink();
  if (steps.length === 0) return null;
  return (
    <section aria-label="Waiting for you" data-testid="pro-next-steps">
      <ul className="flex flex-wrap gap-2">
        {steps.map((step) => (
          <li key={step.id}>
            <a
              {...link(step.href)}
              className={cn(
                focusRing,
                'inline-flex items-center gap-1.5 rounded-md border border-border-control bg-control px-3 py-1.5 text-[0.8125rem] tabular-nums text-ink no-underline transition-colors hover:border-border-control-hover motion-reduce:transition-none pointer-coarse:min-h-11',
              )}
            >
              {step.label}
              <ArrowRightIcon className="size-3.5 text-ink3 rtl:-scale-x-100" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
