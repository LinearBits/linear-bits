import { Suspense, lazy, useId } from 'react';
import { cn } from '@/lib/utils/cn';
import type { OrbitEntityType } from '@/lib/orbit/reactions';
import { OrbitHead, orbitHeadMeta } from './OrbitHead';
import { orbitCopy } from './orbitCopy';
import { useOrbitTrigger } from './useOrbitTrigger';
import './orbit.css';

const OrbitPanel = lazy(() => import('./OrbitPanel').then((m) => ({ default: m.OrbitPanel })));

/**
 * The discussion as a page section rather than a card — an article's closing
 * block. Same gate as the trigger: off with the `orbit` flag, and absent for a
 * guest until someone has written something to read.
 */
export function OrbitDiscussion({
  entityType,
  entityId,
  className,
}: {
  readonly entityType: OrbitEntityType;
  readonly entityId: string;
  readonly className?: string;
}) {
  const state = useOrbitTrigger(entityType, entityId);
  const headingId = useId();
  if (!state.visible) return null;
  return (
    <section className={cn('orb-inline', className)} aria-labelledby={headingId}>
      <OrbitHead headingId={headingId} meta={orbitHeadMeta(state)} />
      <Suspense fallback={<p className="orb-pop__loading">{orbitCopy.loading}</p>}>
        <OrbitPanel entityType={entityType} entityId={entityId} variant="inline" />
      </Suspense>
    </section>
  );
}
