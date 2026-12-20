/**
 * Pretty-printed JSON with a copy button that stays in view while it scrolls.
 *
 * Adapted from Supabase Studio `apps/studio/components/ui/RawJsonView.tsx` (Apache-2.0).
 */
import { useMemo } from 'react';
import { cn } from './cn';
import { CopyButton } from './CopyButton';
import { FloatingPlate } from './FloatingPlate';

export interface RawJsonViewProps {
  readonly data: unknown;
  readonly copyLabel?: string | undefined;
  readonly className?: string | undefined;
}

export function RawJsonView({ data, copyLabel = 'Copy JSON', className }: RawJsonViewProps) {
  const json = useMemo(() => JSON.stringify(data, null, 2) ?? 'undefined', [data]);
  return (
    <div
      data-slot="raw-json-view"
      className={cn(
        'relative min-w-0 overflow-auto rounded-[var(--radius)] border border-border-default bg-surface-75',
        className,
      )}
    >
      <div className="pointer-events-none sticky end-1.5 start-0 top-1.5 z-10 -mb-8 flex h-8 justify-end pe-1.5">
        <FloatingPlate className="pointer-events-auto self-start">
          <CopyButton iconOnly text={json} aria-label={copyLabel} />
        </FloatingPlate>
      </div>
      <pre className="m-0 w-max min-w-full p-2.5 pe-11 font-mono text-[0.6875rem] leading-relaxed text-ink2">
        {json}
      </pre>
    </div>
  );
}
