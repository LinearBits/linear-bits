import { PlusIcon, XIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, inputCls } from '@admin/shell/forms/adminFormUi';
import { minuteToTime, timeToMinute } from './schedulingShared';
import {
  DAYS,
  DEFAULT_RANGE,
  END_OF_DAY,
  timeInputValue,
  type DayDraft,
  type RangeDraft,
} from './availabilityDraft';

export function AvailabilityWeeklyHours({
  days,
  locked,
  onUpdateDay,
  onUpdateRange,
}: {
  days: readonly DayDraft[];
  locked: boolean;
  onUpdateDay: (index: number, patch: (day: DayDraft) => DayDraft) => void;
  onUpdateRange: (index: number, rangeIndex: number, patch: Partial<RangeDraft>) => void;
}) {
  return (
    <section className="space-y-1.5 rounded-xl border border-edge p-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="text-sm font-semibold text-ink">Weekly hours</h3>
        <span className="text-[11px] text-ink3">Applied in each event type’s timezone</span>
      </div>
      {days.map((day, index) => (
        <div
          key={DAYS[index]}
          className="flex flex-wrap items-start gap-2 border-t border-[color:color-mix(in_srgb,var(--border)_60%,transparent)] pt-1.5 first-of-type:border-t-0"
        >
          <label className="flex min-h-8 w-28 shrink-0 items-center gap-2 text-xs text-ink2">
            <input
              type="checkbox"
              checked={day.enabled}
              disabled={locked}
              onChange={(event) =>
                onUpdateDay(index, (current) => ({
                  enabled: event.target.checked,
                  ranges: current.ranges.length ? current.ranges : [DEFAULT_RANGE],
                }))
              }
            />
            {DAYS[index]}
          </label>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            {day.ranges.map((range, rangeIndex) => {
              const suffix = rangeIndex === 0 ? '' : ` ${rangeIndex + 1}`;
              return (
                <div key={rangeIndex} className="flex items-center gap-1.5">
                  <input
                    aria-label={`${DAYS[index]} start${suffix}`}
                    className={cn(inputCls, 'w-28')}
                    type="time"
                    value={range.start}
                    disabled={!day.enabled || locked}
                    onChange={(event) =>
                      onUpdateRange(index, rangeIndex, { start: event.target.value })
                    }
                  />
                  <span className="text-ink3">–</span>
                  <input
                    aria-label={`${DAYS[index]} end${suffix}`}
                    className={cn(inputCls, 'w-28')}
                    type="time"
                    value={timeInputValue(range.end)}
                    title={range.end === END_OF_DAY ? 'Until midnight' : undefined}
                    disabled={!day.enabled || locked}
                    onChange={(event) =>
                      onUpdateRange(index, rangeIndex, { end: event.target.value })
                    }
                  />
                  {day.ranges.length > 1 ? (
                    <button
                      tabIndex={!day.enabled || locked ? -1 : 0}
                      type="button"
                      className={cn(btnCls, '!px-2')}
                      aria-label={`Remove ${DAYS[index]} hours${suffix || ' 1'}`}
                      disabled={!day.enabled || locked}
                      onClick={() =>
                        onUpdateDay(index, (current) => ({
                          ...current,
                          ranges: current.ranges.filter((_, i) => i !== rangeIndex),
                        }))
                      }
                    >
                      <XIcon className="h-3 w-3" />
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
          <button
            tabIndex={!day.enabled || locked ? -1 : 0}
            type="button"
            className={cn(btnCls, '!px-2')}
            aria-label={`Add ${DAYS[index]} hours`}
            title="Add another block of hours"
            disabled={!day.enabled || locked}
            onClick={() =>
              onUpdateDay(index, (current) => {
                const last = current.ranges[current.ranges.length - 1];
                const start = Math.min(last ? timeToMinute(last.end) + 60 : 540, 1380);
                const safeStart = Number.isFinite(start) ? start : 540;
                return {
                  ...current,
                  ranges: [
                    ...current.ranges,
                    {
                      start: minuteToTime(safeStart),
                      end: minuteToTime(Math.min(safeStart + 60, 1439)),
                    },
                  ],
                };
              })
            }
          >
            <PlusIcon className="h-3 w-3" />
          </button>
        </div>
      ))}
    </section>
  );
}
