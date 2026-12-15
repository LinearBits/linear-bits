import { memo } from 'react';
import { DAY_NAMES, minutesToHHMM } from './calendlyUi';

interface DayRange {
  start: number;
  end: number;
}

interface DayRow {
  enabled: boolean;
  ranges: DayRange[];
}

// Days of week starting from Monday (1..6, 0)
const ORDERED_INDICES = [1, 2, 3, 4, 5, 6, 0] as const;

export const WeeklyTimelineHeatmap = memo(function WeeklyTimelineHeatmap({
  days,
  weeklyTotal,
}: {
  days: DayRow[];
  weeklyTotal: string | null;
}) {
  let activeDaysCount = 0;
  for (let i = 0; i < days.length; i++) {
    const d = days[i];
    if (d?.enabled && d.ranges.length > 0) activeDaysCount++;
  }

  return (
    <div className="rounded-theme border border-edge bg-panel p-3.5 shadow-theme-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ink">Weekly Timeline Heatmap</span>
          <span className="rounded-full bg-accentbg px-2 py-0.5 text-[0.6875rem] font-semibold studio-accent-ink">
            24-hour visual overview
          </span>
        </div>
        <div className="flex items-center gap-2 text-xs text-ink3">
          <span className="font-medium text-ink2">{activeDaysCount} active days</span>
          {weeklyTotal ? (
            <>
              <span aria-hidden>·</span>
              <span className="font-semibold text-accent">{weeklyTotal}</span>
            </>
          ) : null}
        </div>
      </div>

      {/* 24-hour ruler */}
      <div className="mb-1.5 flex pl-14 pr-1 text-[0.625rem] tabular-nums text-ink3">
        <span className="w-1/4">00:00</span>
        <span className="w-1/4 text-center">06:00</span>
        <span className="w-1/4 text-center">12:00</span>
        <span className="w-1/4 text-center">18:00</span>
        <span className="w-0 text-right">24:00</span>
      </div>

      {/* 7-day rows */}
      <div className="space-y-1.5">
        {ORDERED_INDICES.map((dayIdx) => {
          const row = days[dayIdx]!;
          const dayName = DAY_NAMES[dayIdx]!.slice(0, 3);
          const hasRanges = row.enabled && row.ranges.length > 0;

          return (
            <div key={dayIdx} className="flex items-center gap-2.5 text-xs">
              <span
                className={`w-11 shrink-0 font-medium ${
                  row.enabled ? 'text-ink font-semibold' : 'text-ink3'
                }`}
              >
                {dayName}
              </span>

              {/* 24h Timeline bar */}
              <div
                className="relative h-4.5 flex-1 rounded bg-bg border border-edge/60 overflow-hidden"
                title={
                  hasRanges
                    ? `${DAY_NAMES[dayIdx]}: ${row.ranges
                        .map((r) => `${minutesToHHMM(r.start)}–${minutesToHHMM(r.end)}`)
                        .join(', ')}`
                    : `${DAY_NAMES[dayIdx]}: Unavailable`
                }
              >
                {/* 6-hour vertical grid lines */}
                <div className="absolute inset-0 flex justify-between pointer-events-none opacity-20">
                  <div className="w-px h-full bg-edge" />
                  <div className="w-px h-full bg-edge" />
                  <div className="w-px h-full bg-edge" />
                  <div className="w-px h-full bg-edge" />
                  <div className="w-px h-full bg-edge" />
                </div>

                {/* Active ranges */}
                {row.enabled &&
                  row.ranges.map((range, rIdx) => {
                    const leftPct = (range.start / 1440) * 100;
                    const widthPct = Math.max(1, ((range.end - range.start) / 1440) * 100);

                    return (
                      <div
                        key={rIdx}
                        className="absolute top-0.5 bottom-0.5 rounded-sm bg-accent shadow-sm transition-all"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                        }}
                      />
                    );
                  })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
});
