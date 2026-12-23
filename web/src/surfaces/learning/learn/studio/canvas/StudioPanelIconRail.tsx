import type { ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';

/** Icon strip shown when a Learn Studio mosaic panel is collapsed. */
export function StudioPanelIconRail({
  label,
  icon,
  orientation,
  onExpand,
}: {
  label: string;
  icon: ReactNode;
  orientation: 'vertical' | 'horizontal';
  onExpand: () => void;
}) {
  const vertical = orientation === 'vertical';
  return (
    <aside
      className={cn(
        'studio-panel-icon-rail flex h-full w-full items-center gap-1.5 bg-panel/40',
        vertical ? 'flex-col px-0.5 py-2' : 'flex-row justify-start px-2 py-0.5',
      )}
    >
      <Tooltip label={`Show ${label}`} side={vertical ? 'right' : 'bottom'}>
        <button
          tabIndex={0}
          type="button"
          onClick={onExpand}
          aria-label={`Show ${label}`}
          className="studio-panel-icon-rail__button nodrag nopan grid size-8 shrink-0 place-items-center rounded-md border border-transparent text-ink3 transition-colors hover:border-edge hover:bg-panel2 hover:text-accent"
        >
          <span className="grid size-4 place-items-center [&_svg]:size-3.5">{icon}</span>
        </button>
      </Tooltip>
      <span
        className={cn(
          'studio-panel-icon-rail__label select-none text-[length:var(--fs-2xs)] font-semibold uppercase tracking-wider text-ink3',
          vertical && '[writing-mode:vertical-rl]',
        )}
        aria-hidden
      >
        {label}
      </span>
      <Tooltip
        label={`Expand ${label}`}
        side={vertical ? 'right' : 'bottom'}
        className={cn('mt-auto', !vertical && 'ms-auto mt-0')}
      >
        <button
          tabIndex={0}
          type="button"
          onClick={onExpand}
          aria-label={`Expand ${label}`}
          className="studio-panel-icon-rail__expand nodrag nopan grid size-7 shrink-0 place-items-center rounded-md text-ink3 transition-colors hover:bg-panel2 hover:text-accent"
        >
          <ChevronDownIcon className={cn('size-3.5', vertical ? '-rotate-90' : 'rotate-0')} />
        </button>
      </Tooltip>
    </aside>
  );
}
