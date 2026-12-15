import { describe, it, expect } from 'vitest';
import type { InterviewAgendaItem } from '@/lib/interview/interviewLaunch';
import { planSections, currentSectionIndex, sectionProgress } from './sectionTimer';

function agenda(minutes: number[]): InterviewAgendaItem[] {
  return minutes.map((m, i) => ({
    id: `s${i}`,
    label: `Section ${i}`,
    detail: `Detail ${i}`,
    minutes: m,
  }));
}

describe('planSections', () => {
  it('produces cumulative start/end from minutes*60000', () => {
    const sections = planSections(agenda([5, 10]));
    expect(sections).toEqual([
      { id: 's0', label: 'Section 0', detail: 'Detail 0', minutes: 5, startMs: 0, endMs: 300000 },
      {
        id: 's1',
        label: 'Section 1',
        detail: 'Detail 1',
        minutes: 10,
        startMs: 300000,
        endMs: 900000,
      },
    ]);
  });

  it('returns empty for empty agenda', () => {
    expect(planSections([])).toEqual([]);
  });
});

describe('currentSectionIndex', () => {
  const sections = planSections(agenda([5, 10]));

  it('picks the band containing elapsed', () => {
    expect(currentSectionIndex(sections, 0)).toBe(0);
    expect(currentSectionIndex(sections, 299999)).toBe(0);
    expect(currentSectionIndex(sections, 300000)).toBe(1);
    expect(currentSectionIndex(sections, 899999)).toBe(1);
  });

  it('clamps at or past total to last index', () => {
    expect(currentSectionIndex(sections, 900000)).toBe(1);
    expect(currentSectionIndex(sections, 5000000)).toBe(1);
  });

  it('clamps negative elapsed to 0', () => {
    expect(currentSectionIndex(sections, -1)).toBe(0);
  });

  it('returns -1 for empty sections', () => {
    expect(currentSectionIndex([], 100)).toBe(-1);
  });
});

describe('sectionProgress', () => {
  const sections = planSections(agenda([5, 10]));

  it('reports remaining within the active band', () => {
    const p = sectionProgress(sections, 100000);
    expect(p.index).toBe(0);
    expect(p.active).toBe(sections[0]);
    expect(p.remainingMs).toBe(200000);
    expect(p.overrunMs).toBe(0);
    expect(p.totalMs).toBe(900000);
  });

  it('remaining goes negative when over the active band but before total', () => {
    const p = sectionProgress(sections, 350000);
    expect(p.index).toBe(1);
    expect(p.remainingMs).toBe(550000);
    expect(p.overrunMs).toBe(0);
  });

  it('overrun stays 0 until past total then positive', () => {
    expect(sectionProgress(sections, 900000).overrunMs).toBe(0);
    const over = sectionProgress(sections, 960000);
    expect(over.overrunMs).toBe(60000);
    expect(over.remainingMs).toBe(-60000);
  });

  it('handles empty sections', () => {
    const p = sectionProgress([], 100);
    expect(p).toEqual({ index: -1, active: null, remainingMs: 0, overrunMs: 100, totalMs: 0 });
  });
});
