import { Trash2Icon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, dangerCls, inputCls } from '@admin/shell/forms/adminFormUi';
import type { AdminAvailability } from './schedulingApi';
import { minuteToTime } from './schedulingShared';

export function AvailabilityOverridesSection({
  overrides,
  overrideDate,
  overrideAvailable,
  overrideStart,
  overrideEnd,
  locked,
  onDateChange,
  onAvailableChange,
  onStartChange,
  onEndChange,
  onSaveOverride,
  onRequestDelete,
}: {
  overrides: AdminAvailability['overrides'];
  overrideDate: string;
  overrideAvailable: boolean;
  overrideStart: string;
  overrideEnd: string;
  locked: boolean;
  onDateChange: (value: string) => void;
  onAvailableChange: (value: boolean) => void;
  onStartChange: (value: string) => void;
  onEndChange: (value: string) => void;
  onSaveOverride: () => void;
  onRequestDelete: (override: { id: string; onDate: string }) => void;
}) {
  return (
    <section className="space-y-2 rounded-xl border border-edge p-3">
      <h3 className="text-sm font-semibold text-ink">Date overrides</h3>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(8rem,1fr))] items-center gap-2">
        <input
          aria-label="Override date"
          className={inputCls}
          type="date"
          value={overrideDate}
          disabled={locked}
          onChange={(event) => onDateChange(event.target.value)}
        />
        <label className="flex items-center gap-2 text-xs text-ink2">
          <input
            type="checkbox"
            checked={overrideAvailable}
            disabled={locked}
            onChange={(event) => onAvailableChange(event.target.checked)}
          />
          Available
        </label>
        <input
          aria-label="Override start"
          className={inputCls}
          type="time"
          value={overrideStart}
          disabled={locked || !overrideAvailable}
          onChange={(event) => onStartChange(event.target.value)}
        />
        <input
          aria-label="Override end"
          className={inputCls}
          type="time"
          value={overrideEnd}
          disabled={locked || !overrideAvailable}
          onChange={(event) => onEndChange(event.target.value)}
        />
        <button
          tabIndex={locked ? -1 : 0}
          type="button"
          className={btnCls}
          disabled={locked}
          onClick={onSaveOverride}
        >
          Save override
        </button>
      </div>
      {overrides.length ? (
        <ul className="grid gap-1 sm:grid-cols-2">
          {overrides.map((override) => (
            <li
              key={override.id}
              className="flex items-center gap-2 rounded-lg border border-edge px-2 py-1 text-xs text-ink2"
            >
              <span className="min-w-0 flex-1 tabular-nums">
                {override.onDate} ·{' '}
                {override.available && override.startMinute != null && override.endMinute != null
                  ? `${minuteToTime(override.startMinute)}–${minuteToTime(override.endMinute)}`
                  : 'unavailable'}
              </span>
              <button
                tabIndex={locked ? -1 : 0}
                type="button"
                className={cn(dangerCls, '!px-2')}
                aria-label={`Delete override ${override.onDate}`}
                disabled={locked}
                onClick={() => onRequestDelete({ id: override.id, onDate: override.onDate })}
              >
                <Trash2Icon className="h-3 w-3" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-ink3">No date-specific overrides.</p>
      )}
      <p className="text-[11px] text-ink3">
        Unavailable blocks the whole date; available replaces that date’s weekly hours.
      </p>
    </section>
  );
}
