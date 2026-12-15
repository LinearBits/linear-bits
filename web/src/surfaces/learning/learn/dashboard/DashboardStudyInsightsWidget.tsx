import { useMemo } from 'react';
import { useMlInsight } from '@/hooks/useMlInsight';
import type { StudyTimeResult } from '@/platform/api/mlApi';
import { LearnWidget } from './widgets/LearnWidget';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function hourLabel(hour: number): string {
  const h = ((Math.round(hour) % 24) + 24) % 24;
  return `${h % 12 === 0 ? 12 : h % 12} ${h < 12 ? 'AM' : 'PM'}`;
}

/** Strongest single study slot of the learner's week. */
export function bestStudySlot(data: StudyTimeResult | null): { day: string; hour: string } | null {
  const slot = Array.isArray(data?.top_slots) ? data.top_slots[0] : undefined;
  if (!slot || !finite(slot.weekday) || !finite(slot.hour)) return null;
  const day = WEEKDAYS[Math.round(slot.weekday)];
  return day ? { day, hour: hourLabel(slot.hour) } : null;
}

export function DashboardStudyInsightsWidget() {
  const studyPayload = useMemo(() => ({ tz_offset_minutes: -new Date().getTimezoneOffset() }), []);
  const study = useMlInsight('study_time', studyPayload);
  const slot = bestStudySlot(study.status === 'ready' ? study.data : null);

  if (!slot) return null;

  return (
    <LearnWidget id="insights" title="Study insights" sensitive>
      <ul className="lw-rows" aria-label="Habits">
        <li className="lw-row">
          <span>Best study time</span>
          <em>{slot.day}</em>
          <strong>{slot.hour}</strong>
        </li>
      </ul>
    </LearnWidget>
  );
}
