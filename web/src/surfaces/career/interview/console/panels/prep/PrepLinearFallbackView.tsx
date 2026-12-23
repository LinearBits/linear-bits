/**
 * Small-viewport / accessibility rendering of the prep canvas: the SAME
 * section components stacked as a scrollable list. Keys off the effective CSS
 * viewport (matchMedia), so 200% browser zoom gets this view too.
 */
import type { JSX } from 'react';
import { SparklesIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { StudioMetaLabel } from '@/shell/studioPrimitives';
import { PrepBriefBody } from './PrepBriefPanel';
import { PrepPlanBody } from './PrepPlanPanel';
import { PrepLaunchBody } from './PrepLaunchPanel';

const SECTIONS: { title: string; Body: () => JSX.Element }[] = [
  { title: 'Interview setup', Body: PrepBriefBody },
  { title: 'Plan & questions', Body: PrepPlanBody },
];

export function PrepLinearFallbackView() {
  return (
    <section
      className="absolute inset-0 z-30 overflow-y-auto bg-background p-3"
      aria-label="Interview setup"
      data-testid="prep-linear-fallback"
    >
      <header className="mb-3 flex items-center gap-2">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
          <SparklesIcon className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p
            className={cn(
              'font-semibold uppercase tracking-[0.14em] text-primary',
              chromeText['2xs'],
            )}
          >
            Collaboration
          </p>
          <h1 className={cn('font-semibold text-ink', chromeText.base)}>Set up the room</h1>
        </div>
      </header>
      <div className="flex flex-col gap-3 pb-6">
        {SECTIONS.map(({ title, Body }) => (
          <section
            key={title}
            className="rounded-2xl border border-border bg-card p-3 shadow-theme-sm"
          >
            <StudioMetaLabel className="mb-2 block">{title}</StudioMetaLabel>
            <Body />
          </section>
        ))}
        <section className="rounded-2xl border border-primary/30 bg-card shadow-theme-sm">
          <PrepLaunchBody />
        </section>
      </div>
    </section>
  );
}
