import { LayoutGridIcon, MapIcon as MapIcon, Rows3Icon, type LucideIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { cn } from '@linearbits/shared/ui/cn';
import { useArcadeStrings } from '../locale';
import type { HubViewMode } from './hubPrefs';

const VIEW_ICON: Record<HubViewMode, LucideIcon> = {
  deck: Rows3Icon,
  grid: LayoutGridIcon,
  map: MapIcon,
};

/** The floating pill that switches the hub between its browse views. */
export function HubViewTabs({
  views,
  value,
  onChange,
}: {
  views: readonly HubViewMode[];
  value: HubViewMode;
  onChange: (view: HubViewMode) => void;
}) {
  const t = useArcadeStrings();
  const label: Record<HubViewMode, string> = {
    deck: t.hub.viewDeck,
    grid: t.hub.viewGrid,
    map: t.hub.viewMap,
  };
  return (
    <div
      role="group"
      aria-label={t.gallery.viewLabel}
      className="pointer-events-auto flex rounded-full border border-edge bg-panel p-1 shadow-lg"
    >
      {views.map((view) => {
        const Icon = VIEW_ICON[view];
        const active = view === value;
        return (
          <button
            tabIndex={0}
            key={view}
            type="button"
            onClick={() => onChange(view)}
            aria-pressed={active}
            className={cn(
              focusRing,
              'inline-flex min-h-9 touch-manipulation items-center gap-1.5 rounded-full px-3.5 text-xs font-black transition motion-reduce:transition-none',
              active ? 'bg-ink text-bg shadow-sm' : 'text-ink3 hover:text-ink',
            )}
          >
            <Icon aria-hidden="true" className="h-3.5 w-3.5" />
            {label[view]}
          </button>
        );
      })}
    </div>
  );
}
