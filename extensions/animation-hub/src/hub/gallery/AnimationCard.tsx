import { memo, useState } from 'react';
import type { AnimationMeta } from '@linear-anim/runtime';
import { AnimationPoster } from './AnimationPoster';
import { tierMeta, difficultyTone } from '../model/tierMeta';
import { Chip, FOCUS_RING } from '../ui/primitives';
import { TierBadge } from '../ui/badges';
import { cn } from '../ui/cn';

export const AnimationCard = memo(function AnimationCard({
  meta,
  selected,
  onOpen,
  hoverPreview = true,
  showTags = true,
}: {
  meta: AnimationMeta;
  selected: boolean;
  onOpen: (id: string) => void;
  /** Play the first frame while the card is hovered or focused. */
  hoverPreview?: boolean;
  showTags?: boolean;
}) {
  const [hover, setHover] = useState(false);
  const tier = tierMeta(meta.tier);

  return (
    <button
      type="button"
      onClick={() => onOpen(meta.id)}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
      onFocus={() => setHover(true)}
      onBlur={() => setHover(false)}
      aria-pressed={selected}
      aria-label={`${meta.title} — ${tier.label}, ${meta.difficulty || 'unrated'}`}
      className={cn(
        'group relative flex h-full w-full flex-col overflow-hidden rounded-xl border bg-panel text-start transition-colors duration-200 animate-rise',
        'hover:shadow-theme-md motion-reduce:animate-none motion-reduce:transition-none',
        FOCUS_RING,
        selected ? 'border-accent shadow-glow' : 'border-edge hover:border-edge2',
      )}
    >
      <span className="relative block aspect-[16/10] w-full">
        <AnimationPoster
          meta={meta}
          live={selected || (hoverPreview && hover)}
          className="absolute inset-0"
        />
        <TierBadge tier={meta.tier} className="absolute start-1.5 top-1.5 backdrop-blur-sm" />
        {meta.difficulty && (
          <span className="absolute end-1.5 top-1.5">
            <Chip tone={difficultyTone(meta.difficulty)} className="backdrop-blur-sm">
              {meta.difficulty}
            </Chip>
          </span>
        )}
        <span
          aria-hidden="true"
          className={cn(
            'absolute bottom-1.5 end-1.5 inline-flex items-center gap-1 rounded-full border border-edge/80 bg-panel/85 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-ink backdrop-blur-sm transition-opacity motion-reduce:transition-none',
            selected || hover ? 'opacity-100' : 'opacity-0',
          )}
        >
          <svg viewBox="0 0 10 10" className="size-2.5 fill-current text-accent">
            <polygon points="2,1.5 8.5,5 2,8.5" />
          </svg>
          {selected ? 'Active' : 'Preview'}
        </span>
      </span>

      <span className="flex min-w-0 flex-col gap-0.5 p-2">
        <span className="truncate text-xs font-semibold leading-snug text-ink">{meta.title}</span>
        <span className="truncate font-mono text-[10px] text-ink3">{meta.id}</span>
        {showTags && meta.tags && meta.tags.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1">
            {meta.tags.slice(0, 3).map((t) => (
              <Chip key={t} tone="ink3">
                {t}
              </Chip>
            ))}
          </span>
        )}
      </span>
    </button>
  );
});
