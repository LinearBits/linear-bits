import { useId } from 'react';
import { usePlatformContext, usePlatformHost } from '@linearbits/sdk';
import { Badge, Button, Card, StatCard } from '@linearbits/sdk/ui';

export default function HomePage() {
  const host = usePlatformHost();
  const context = usePlatformContext();
  const headingId = useId();
  const solved = host.state.getLocal<number>('solved', 0);
  const lastSolved = host.state.getLocal<string>('lastSolved', '');
  const greeting = host.viewer.signedIn
    ? `Welcome back, ${host.viewer.displayName || 'learner'}.`
    : 'Welcome.';
  return (
    <section
      aria-labelledby={headingId}
      className="mx-auto flex w-full max-w-3xl flex-col gap-[var(--erp-section-gap,1.25rem)] px-[var(--hpad,1.5rem)] py-[var(--erp-section-gap,1.5rem)]"
    >
      <header className="flex flex-wrap items-center gap-2">
        <h1 id={headingId} className="text-2xl font-bold text-ink">
          Starter
        </h1>
        <Badge tone="accent">{context.theme} theme</Badge>
      </header>
      <Card title="Activity summary" subtitle={greeting} headingLevel={2}>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-[var(--erp-gap,0.75rem)]">
          <StatCard
            label="Problems solved"
            value={<span className="tabular-nums">{new Intl.NumberFormat().format(solved)}</span>}
            hint="Since this module was installed"
          />
          <StatCard
            label="Last solved"
            value={
              <span className="block truncate" title={lastSolved || undefined}>
                {lastSolved || 'None yet'}
              </span>
            }
          />
        </div>
      </Card>
      <div>
        <Button variant="primary" onClick={() => host.navigate('/learn')}>
          Back to Learn
        </Button>
      </div>
    </section>
  );
}
