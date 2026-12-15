import { describe, it, expect } from 'vitest';
import type { InterviewQuestion, RubricCriterion } from '@/platform/api/interviewApi';
import { buildDebrief, summarizeDebrief, type DebriefInput } from './buildDebrief';
import type { RubricScore } from './scoreRubric';
import type { Coverage } from './questionCoverage';
import type { NoteEntry } from './noteEntries';

const questions: InterviewQuestion[] = [
  { id: 'q1', text: 'Explain event loop', category: 'technical', asked: true },
  { id: 'q2', text: 'Design a URL shortener', category: 'system-design', asked: false },
];

const rubric: RubricCriterion[] = [
  { id: 'r1', label: 'Problem solving', score: 4, comment: 'Strong reasoning' },
  { id: 'r2', label: 'Communication', score: 0, comment: '' },
];

const score: RubricScore = {
  scoredCount: 1,
  total: 4,
  average: 4,
  weighted: 4,
  percent: 80,
  recommendation: 'hire',
};

const coverage: Coverage = {
  total: 2,
  asked: 1,
  pending: 1,
  percent: 50,
  byCategory: [
    { category: 'technical', total: 1, asked: 1 },
    { category: 'system-design', total: 1, asked: 0 },
  ],
  pendingQuestions: [questions[1]!],
};

const entries: NoteEntry[] = [
  { id: 'n1', at: 65, tag: 'strength', text: 'Great clarity on tradeoffs' },
];

const input: DebriefInput = {
  brief: { candidate: 'Ada Lovelace', role: 'Staff Engineer', company: 'Acme' },
  questions,
  rubric,
  score,
  coverage,
  recommendation: 'hire',
  entries,
  freeNotes: 'Overall a solid session.',
  beats: [{ at: 5, kind: 'phase', label: 'Intro started' }],
};

describe('buildDebrief', () => {
  const md = buildDebrief(input);

  it('reports an unscored rubric as unscored, not as 0.0/5', () => {
    // This markdown is what a hiring panel reads. "Weighted score: 0.0/5 (0%)"
    // for an interview nobody scored reads as a failing candidate, while the
    // Scorecard directly below it correctly says the rubric was not scored.
    const unscored = buildDebrief({
      ...input,
      score: { ...score, scoredCount: 0, weighted: 0, percent: 0 },
      rubric: rubric.map((criterion) => ({ ...criterion, score: 0 })),
      recommendation: '',
    });
    expect(unscored).toContain('- Weighted score: not scored');
    expect(unscored).not.toContain('0.0/5');
    expect(unscored).toContain('_Rubric not scored._');
  });

  it('renders the header and candidate line', () => {
    expect(md).toContain('# Interview Debrief');
    expect(md).toContain('Ada Lovelace');
    expect(md).toContain('Staff Engineer');
    expect(md).toContain('Acme');
  });

  it('renders the recommendation label', () => {
    expect(md).toContain('Hire');
  });

  it('renders the weighted score', () => {
    expect(md).toContain('4.0/5');
  });

  it('renders a scored criterion label in the scorecard', () => {
    expect(md).toContain('Problem solving');
    expect(md).toContain('4/5');
  });

  it('renders an asked question text', () => {
    expect(md).toContain('Explain event loop');
  });

  it('renders a note entry with mm:ss tag and text', () => {
    expect(md).toContain('[1:05] (strength) Great clarity on tradeoffs');
  });

  it('renders free notes and timeline beat', () => {
    expect(md).toContain('Overall a solid session.');
    expect(md).toContain('[0:05] phase: Intro started');
  });

  it('shows a not-scored line when no criteria are scored', () => {
    const unscored = buildDebrief({
      ...input,
      rubric: [{ id: 'r1', label: 'X', score: 0, comment: '' }],
    });
    expect(unscored).toContain('Rubric not scored');
  });

  it('maps empty recommendation to Not selected', () => {
    const out = buildDebrief({ ...input, recommendation: '' });
    expect(out).toContain('Not selected');
  });

  it('groups notes under their question with an Unlinked bucket when notes are linked', () => {
    const grouped = buildDebrief({
      ...input,
      entries: [
        { id: 'n1', at: 20, questionId: 'q1', tag: 'strength', text: 'Nailed the event loop' },
        { id: 'n2', at: 40, tag: 'note', text: 'General rapport was good' },
      ],
    });
    expect(grouped).toContain('### Explain event loop');
    expect(grouped).toContain('- [0:20] (strength) Nailed the event loop');
    expect(grouped).toContain('### Unlinked');
    expect(grouped).toContain('- [0:40] (note) General rapport was good');
  });

  it('keeps the flat notes list when no note is question-linked', () => {
    expect(md).not.toContain('### ');
    expect(md).toContain('[1:05] (strength) Great clarity on tradeoffs');
  });

  it('honors groupNotesByQuestion: false to force a flat list', () => {
    const flat = buildDebrief({
      ...input,
      entries: [{ id: 'n1', at: 20, questionId: 'q1', tag: 'strength', text: 'Linked note' }],
      groupNotesByQuestion: false,
    });
    expect(flat).not.toContain('### Explain event loop');
    expect(flat).toContain('- [0:20] (strength) Linked note');
  });
});

describe('summarizeDebrief', () => {
  it('reports score, unscored count, coverage, and recommendation', () => {
    const s = summarizeDebrief({ rubric, score, coverage, recommendation: 'hire' });
    expect(s.scoreLabel).toBe('4.0/5');
    expect(s.unscoredCount).toBe(1);
    expect(s.totalCriteria).toBe(2);
    expect(s.coverageLabel).toBe('1/2 asked');
    expect(s.recommendationLabel).toBe('Hire');
  });

  it('shows an em dash before anything is scored', () => {
    const s = summarizeDebrief({
      rubric: [{ id: 'r1', label: 'X', score: 0, comment: '' }],
      score: { ...score, scoredCount: 0, weighted: 0, percent: 0 },
      coverage,
      recommendation: '',
    });
    expect(s.scoreLabel).toBe('—');
    expect(s.recommendationLabel).toBe('Not selected');
    expect(s.complete).toBe(false);
  });

  it('is complete only when every criterion is scored and a recommendation is picked', () => {
    const scoredRubric: RubricCriterion[] = [
      { id: 'r1', label: 'Problem solving', score: 4, comment: '' },
      { id: 'r2', label: 'Communication', score: 3, comment: '' },
    ];
    const done = summarizeDebrief({
      rubric: scoredRubric,
      score,
      coverage,
      recommendation: 'hire',
    });
    expect(done.unscoredCount).toBe(0);
    expect(done.complete).toBe(true);

    const noRec = summarizeDebrief({ rubric: scoredRubric, score, coverage, recommendation: '' });
    expect(noRec.complete).toBe(false);
  });

  it('is never complete with an empty rubric', () => {
    const s = summarizeDebrief({ rubric: [], score, coverage, recommendation: 'hire' });
    expect(s.complete).toBe(false);
    expect(s.unscoredCount).toBe(0);
  });
});
