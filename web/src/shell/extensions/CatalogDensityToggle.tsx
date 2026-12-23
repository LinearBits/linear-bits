import { LayoutGridIcon, ListIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

const densities = [
  { value: 'compact', label: 'Compact', accessibleLabel: 'Compact list view', Icon: ListIcon },
  { value: 'cards', label: 'Cards', accessibleLabel: 'Cards grid view', Icon: LayoutGridIcon },
] as const;

export type CatalogDensity = (typeof densities)[number]['value'];

export function CatalogDensityToggle({
  density,
  onChange,
}: {
  density: CatalogDensity;
  onChange: (density: CatalogDensity) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Catalog density"
      className="inline-flex items-center gap-0.5 rounded-lg border border-edge/70 bg-panel2/60 p-0.5"
    >
      {densities.map(({ value, label, accessibleLabel, Icon }) => (
        <button
          tabIndex={0}
          key={value}
          type="button"
          aria-pressed={density === value}
          aria-label={accessibleLabel}
          onClick={() => onChange(value)}
          className={cn(
            'inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium pointer-coarse:h-11',
            density === value ? 'bg-panel text-ink shadow-xs' : 'text-ink3 hover:text-ink',
          )}
        >
          <Icon className="size-3.5" aria-hidden="true" />
          <span>{label}</span>
        </button>
      ))}
    </div>
  );
}
