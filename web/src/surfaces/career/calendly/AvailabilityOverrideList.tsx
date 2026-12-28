import { Trash2Icon } from 'lucide-react';
import { Button } from '@linearbits/shared/ui/formControls';
import type { CalendlyOverride } from '@/platform/api/calendlyApi';
import { formatDateKey, minutesToHHMM } from './calendlyUi';

export function AvailabilityOverrideList({
  overrides,
  canWrite,
  mutating,
  onRemove,
}: {
  overrides: CalendlyOverride[];
  canWrite: boolean;
  mutating: boolean;
  onRemove: (override: CalendlyOverride) => void;
}) {
  if (overrides.length === 0) return null;
  return (
    <ul className="-mx-1 flex flex-col divide-y divide-edge border-t border-edge">
      {overrides.map((o) => (
        <li key={o.id} className="flex items-center justify-between gap-2 px-1 py-1.5">
          <span className="min-w-0 truncate text-sm text-ink">
            <span className="font-medium">{formatDateKey(o.onDate)}</span>
            <span className="ml-2 text-ink3">
              {o.available && o.startMinute != null && o.endMinute != null
                ? `${minutesToHHMM(o.startMinute)}–${minutesToHHMM(o.endMinute)}`
                : 'Blocked'}
            </span>
          </span>
          <Button
            variant="quiet"
            size="icon"
            onClick={() => onRemove(o)}
            disabled={!canWrite || mutating}
            aria-label={`Remove override for ${o.onDate}`}
          >
            <Trash2Icon className="h-3.5 w-3.5" />
          </Button>
        </li>
      ))}
    </ul>
  );
}
