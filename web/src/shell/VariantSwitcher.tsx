import { useEffect, useState, useSyncExternalStore } from 'react';
import { getProblemAnimations } from '@/core/registry';
import { pullContentProblem } from '@/platform/api/contentApi';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  getContentBodyCacheEpoch,
  subscribeContentBodyCacheEpoch,
} from '@/platform/api/contentBodyCache';
import type { ApiProblemAnimation } from '@/lib/content/apiTypes';
import { cn } from '@/lib/utils/cn';

/**
 * Switch shown when a problem owns more than one animation. Picks which
 * visualization the workspace runtime loads.
 *
 * The DB-authored variant list (problem_animations table) wins over the
 * static problemVariants.json baked into the animations package, mirroring
 * how CodeStudio prefers the DB quiz over the plugin's — see pullContentProblem.
 */
export interface VariantSwitcherProps {
  problemId: string;
  /** Curriculum item id: shares the studio prefetch's body cache entry (bodies are painted per item). */
  itemId?: string;
  activeId: string;
  onSelect: (animationId: string) => void;
  surface?: 'floating' | 'bar';
  className?: string;
}

export function VariantSwitcher({
  problemId,
  itemId,
  activeId,
  onSelect,
  surface = 'floating',
  className,
}: VariantSwitcherProps) {
  const auth = useAuthOptional();
  const authReady = auth?.loading !== true;
  const [dbAnimations, setDbAnimations] = useState<ApiProblemAnimation[] | null>(null);
  const cacheEpoch = useSyncExternalStore(
    subscribeContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
    getContentBodyCacheEpoch,
  );
  useEffect(() => {
    if (!authReady) return;
    let cancelled = false;
    // The epoch bumps when cached bodies are dropped. Clear the DB list
    // first so a failed reload cannot keep showing those invalidated labels.
    setDbAnimations(null);
    void pullContentProblem(problemId, itemId)
      .then((p) => {
        if (cancelled) return;
        setDbAnimations(p?.animations?.length ? p.animations : null);
      })
      .catch(() => {
        if (!cancelled) setDbAnimations(null);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, problemId, itemId, cacheEpoch]);

  const localAnims = getProblemAnimations(problemId);
  const anims = dbAnimations
    ? dbAnimations
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((a) => {
          const local = localAnims.find((l) => l.id === a.animationId);
          return local ? { ...local, variant: a.label ?? local.variant } : null;
        })
        .filter((a): a is NonNullable<typeof a> => a !== null)
    : localAnims;
  const isBar = surface === 'bar';
  if (anims.length <= 1) return null;
  return (
    <div
      role="group"
      aria-label="Animation variant"
      className={cn(
        'pointer-events-auto inline-flex items-center gap-0.5',
        isBar
          ? 'shrink-0 rounded-md border border-edge bg-panel2/70 p-0.5 shadow-xs'
          : 'rounded-lg border border-edge bg-panel/90 p-0.5 shadow-md backdrop-blur',
        className,
      )}
    >
      {anims.map((a) => {
        const active = a.id === activeId;
        return (
          <button
            tabIndex={0}
            key={a.id}
            type="button"
            title={a.variant}
            onClick={() => onSelect(a.id)}
            aria-pressed={active}
            // The visible label below is `a.variant`. Naming the control
            // `a.title` gave screen readers a different word from the one on
            // screen, so "click the X button" did not match anything.
            aria-label={a.variant ? `${a.title} · ${a.variant}` : a.title}
            className={cn(
              'font-medium transition-colors focus-visible:outline-none focus-visible:ring-2',
              isBar
                ? 'rounded px-2 py-0.5 text-xs focus-visible:ring-accent'
                : 'rounded-md px-2.5 py-1 text-[length:var(--fs-tight)] focus-visible:ring-[var(--ring)]',
              active
                ? 'bg-accent/20 text-ink ring-1 ring-inset ring-accent/45 font-semibold'
                : isBar
                  ? 'text-ink3 hover:bg-panel hover:text-ink'
                  : 'text-ink2 hover:bg-panel2 hover:text-ink',
            )}
          >
            {a.variant ?? a.title}
          </button>
        );
      })}
    </div>
  );
}
