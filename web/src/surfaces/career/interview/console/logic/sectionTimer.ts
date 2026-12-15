import type { InterviewAgendaItem } from '@/lib/interview/interviewLaunch';

export interface TimedSection {
  id: string;
  label: string;
  detail: string;
  minutes: number;
  startMs: number;
  endMs: number;
}

export function planSections(agenda: InterviewAgendaItem[]): TimedSection[] {
  const sections: TimedSection[] = [];
  let cursor = 0;
  for (const item of agenda) {
    const startMs = cursor;
    const endMs = startMs + item.minutes * 60000;
    sections.push({
      id: item.id,
      label: item.label,
      detail: item.detail,
      minutes: item.minutes,
      startMs,
      endMs,
    });
    cursor = endMs;
  }
  return sections;
}

export function currentSectionIndex(sections: TimedSection[], elapsedMs: number): number {
  const last = sections[sections.length - 1];
  if (!last) return -1;
  if (elapsedMs < 0) return 0;
  if (elapsedMs >= last.endMs) return sections.length - 1;
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i]!;
    if (elapsedMs >= s.startMs && elapsedMs < s.endMs) {
      return i;
    }
  }
  return sections.length - 1;
}

export interface SectionProgress {
  index: number;
  active: TimedSection | null;
  remainingMs: number;
  overrunMs: number;
  totalMs: number;
}

export function sectionProgress(sections: TimedSection[], elapsedMs: number): SectionProgress {
  const index = currentSectionIndex(sections, elapsedMs);
  const active = index >= 0 ? (sections[index] ?? null) : null;
  const totalMs = sections[sections.length - 1]?.endMs ?? 0;
  const remainingMs = active ? active.endMs - elapsedMs : 0;
  const overrunMs = Math.max(0, elapsedMs - totalMs);
  return { index, active, remainingMs, overrunMs, totalMs };
}
