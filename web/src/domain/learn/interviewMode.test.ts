import { describe, expect, it } from 'vitest';
import {
  buildPhaseTimeline,
  computeInterviewPhaseState,
  evaluateInterviewRubric,
  formatInterviewDebriefMarkdown,
  formatTimerClock,
} from './interviewMode';

describe('interviewMode domain engine', () => {
  it('builds a continuous 4-phase timeline summing to total duration', () => {
    const timeline = buildPhaseTimeline(45);
    expect(timeline).toHaveLength(4);
    expect(timeline[0]!.startSec).toBe(0);
    expect(timeline[3]!.endSec).toBe(45 * 60);
    for (let i = 1; i < timeline.length; i++) {
      expect(timeline[i]!.startSec).toBe(timeline[i - 1]!.endSec);
    }
  });

  it('tracks active phase, urgency, and overtime cleanly', () => {
    const start = computeInterviewPhaseState(45, 30);
    expect(start.current.spec.id).toBe('clarify');
    expect(start.urgency).toBe('calm');
    expect(start.isOvertime).toBe(false);

    const late = computeInterviewPhaseState(45, 42 * 60);
    expect(late.current.spec.id).toBe('verify');
    expect(late.urgency).toBe('critical');

    const over = computeInterviewPhaseState(45, 46 * 60);
    expect(over.isOvertime).toBe(true);
    expect(over.remainingSec).toBe(0);
    expect(over.urgency).toBe('overtime');
  });

  it('formats timer clock cleanly', () => {
    expect(formatTimerClock(0)).toBe('00:00');
    expect(formatTimerClock(125)).toBe('02:05');
    expect(formatTimerClock(2700)).toBe('45:00');
  });

  it('evaluates 4-axis rubric signals and highlights weakest axis', () => {
    const strong = evaluateInterviewRubric({
      problemSolving: 4,
      coding: 4,
      edgeCases: 3,
      communication: 4,
    });
    expect(strong.signal).toBe('Strong Hire');
    expect(strong.average).toBe(3.8);

    const lean = evaluateInterviewRubric({
      problemSolving: 3,
      coding: 3,
      edgeCases: 1,
      communication: 3,
    });
    expect(lean.signal).toBe('Lean Hire');
    expect(lean.weakestAxis.id).toBe('edgeCases');
  });

  it('formats debrief markdown cleanly', () => {
    const md = formatInterviewDebriefMarkdown({
      problemTitle: 'LRU Cache',
      presetLabel: '45m Onsite Round',
      elapsedSec: 1800,
      scores: { problemSolving: 4, coding: 3, edgeCases: 3, communication: 4 },
      clarifyingChecked: 4,
      clarifyingTotal: 5,
      edgeCasesChecked: 5,
      edgeCasesTotal: 5,
      notes: 'Double-check sentinel head/tail pointers.',
    });
    expect(md).toContain('# Mock Debrief — LRU Cache');
    expect(md).toContain('Strong Hire');
    expect(md).toContain('30:00');
    expect(md).toContain('sentinel head/tail');
  });
});
