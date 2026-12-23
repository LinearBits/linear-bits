import { useId, useState } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { focusRing } from '@linearbits/design/ui/typography';
import { useAppLink } from '@/hooks/useAppLink';
import { useProRelease } from '@/hooks/useProRelease';
import { PRO_FEATURES, proCopy, proFeaturePath } from '@/lib/billing/proFeatures';
import { pagePath } from '@/lib/navigation/appRoute';
import { cn } from '@/lib/utils/cn';
import { useProCatalog } from './useProCatalog';

const OPEN_KEY = 'lb:billing-pro-perks';

function readOpen(): boolean {
  try {
    return window.localStorage.getItem(OPEN_KEY) !== '0';
  } catch {
    return true;
  }
}

/** Every released feature Pro includes, each linked to its own page. */
export function ProPerksCard({ className }: { className?: string }) {
  const titleId = useId();
  const listId = useId();
  const link = useAppLink();
  const [open, setOpen] = useState(readOpen);
  const { facts, proHas } = useProCatalog();
  const { pagesOpen, featureOpen } = useProRelease();
  if (!pagesOpen) return null;

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try {
      window.localStorage.setItem(OPEN_KEY, next ? '1' : '0');
    } catch {
      return;
    }
  };

  return (
    <section
      aria-labelledby={titleId}
      data-testid="pro-perks-card"
      className={cn('rounded-lg border border-border-default bg-surface-100', className)}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3">
        <div className="min-w-0">
          <h3 id={titleId} className="text-sm font-semibold text-ink">
            Your Pro features
          </h3>
          <p className="text-xs text-ink3">Choose one to see how it works and open it.</p>
        </div>
        <div className="flex items-center gap-2">
          <a
            {...link(pagePath('pro'))}
            className={cn(
              focusRing,
              'inline-flex items-center rounded-sm text-xs font-medium text-accent-text hover:underline pointer-coarse:min-h-11',
            )}
          >
            Open the Pro page
          </a>
          <span className="rounded-md border border-border-brand bg-brand-200/35 px-2 py-0.5 text-xs font-semibold text-good">
            Pro Active
          </span>
          <button
            tabIndex={0}
            type="button"
            onClick={toggle}
            aria-expanded={open}
            aria-controls={open ? listId : undefined}
            aria-label={open ? 'Collapse Pro perks' : 'Expand Pro perks'}
            className="grid size-7 place-items-center rounded-md border border-border-control bg-control text-foreground-lighter hover:border-border-control-hover hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent pointer-coarse:size-11"
          >
            <ChevronDownIcon
              className={cn(
                'size-3.5 transition-transform motion-reduce:transition-none',
                !open && '-rotate-90',
              )}
              aria-hidden
            />
          </button>
        </div>
      </header>
      {open ? (
        <ul
          id={listId}
          className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-x-6 border-t border-border-muted px-4 py-2"
        >
          {PRO_FEATURES.filter((f) => featureOpen(f) && proHas(f)).map((feature) => {
            const Icon = feature.icon;
            return (
              <li key={feature.id} className="group relative flex min-w-0 gap-3 py-2.5">
                <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                <div className="min-w-0">
                  <a
                    {...link(proFeaturePath(feature.id))}
                    className={cn(
                      focusRing,
                      'rounded-sm text-[0.8125rem] font-medium text-ink no-underline after:absolute after:inset-0 group-hover:underline',
                    )}
                  >
                    {feature.title}
                  </a>
                  <p className="mt-0.5 text-pretty text-xs leading-snug text-ink3">
                    {proCopy(feature.pro, facts)}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
