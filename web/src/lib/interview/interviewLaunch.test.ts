import { describe, expect, it } from 'vitest';
import {
  buildInterviewAgenda,
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
  interviewPrepDraftForBoard,
  interviewPrepDraftForJob,
  prepHasUnsavedWork,
} from './interviewLaunch';

describe('interview launch planning', () => {
  it('builds an agenda that exactly matches the selected duration', () => {
    for (const duration of [30, 45, 60, 90]) {
      const agenda = buildInterviewAgenda(duration, ['coding', 'system-design', 'behavioral']);
      expect(agenda.reduce((total, item) => total + item.minutes, 0)).toBe(duration);
      expect(agenda.every((item) => item.minutes > 0)).toBe(true);
    }
  });

  it('falls back to the default length when a restored draft carries NaN minutes', () => {
    const agenda = buildInterviewAgenda(Number.NaN, ['coding']);
    expect(agenda.every((item) => Number.isFinite(item.minutes) && item.minutes > 0)).toBe(true);
    expect(agenda.reduce((total, item) => total + item.minutes, 0)).toBe(45);
  });

  it('does not mint duplicate agenda ids for a repeated focus', () => {
    const agenda = buildInterviewAgenda(45, ['coding', 'coding']);
    const ids = agenda.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('turns the prep draft into a complete durable session payload', () => {
    const config = buildInterviewLaunchConfig({
      ...defaultInterviewPrepDraft(),
      candidate: 'Ada Lovelace',
      role: 'Staff Engineer',
      company: 'Analytical Engines',
      focus: ['coding', 'system-design', 'behavioral'],
      durationMinutes: 60,
    });

    expect(config.title).toBe('Ada Lovelace — Staff Engineer at Analytical Engines');
    expect(config.durationMinutes).toBe(60);
    expect(config.questions).toHaveLength(9);
    expect(config.rubric.map((item) => item.label)).toContain('Systems thinking');
    expect(config.brief.agenda.reduce((total, item) => total + item.minutes, 0)).toBe(60);
    expect(config.notes).toContain('Candidate: Ada Lovelace');
    expect(config.settings.guestCanEditCode).toBe(true);
  });

  it('always keeps one useful focus area', () => {
    const config = buildInterviewLaunchConfig({
      ...defaultInterviewPrepDraft(),
      focus: [],
    });

    expect(config.brief.focus).toEqual(['coding']);
    expect(
      config.questions.every(
        (question) => question.category === 'coding' || question.category === 'technical',
      ),
    ).toBe(true);
  });

  it('honors a detached agenda and derives the duration from it', () => {
    const config = buildInterviewLaunchConfig({
      ...defaultInterviewPrepDraft(),
      durationMinutes: 45,
      agendaOverride: [
        { id: 'welcome', label: 'Welcome', detail: 'Frame', minutes: 5 },
        { id: 'deep-dive', label: 'Deep dive', detail: 'Code', minutes: 50 },
        { id: 'close', label: 'Close', detail: 'Wrap', minutes: 5 },
      ],
    });

    expect(config.brief.agenda.map((item) => item.id)).toEqual(['welcome', 'deep-dive', 'close']);
    expect(config.durationMinutes).toBe(60);
  });

  it('honors a detached question bank — even an emptied one — and ignores focus regeneration', () => {
    const detached = buildInterviewLaunchConfig({
      ...defaultInterviewPrepDraft(),
      focus: ['coding', 'system-design', 'behavioral'],
      questionsOverride: [
        { id: 'custom-1', text: 'Custom probe', category: 'technical', asked: false },
      ],
    });
    expect(detached.questions).toHaveLength(1);
    expect(detached.questions[0]?.text).toBe('Custom probe');

    const emptied = buildInterviewLaunchConfig({
      ...defaultInterviewPrepDraft(),
      questionsOverride: [],
    });
    expect(emptied.questions).toHaveLength(0);
  });

  it('regenerates as before when overrides are absent or the agenda override is empty', () => {
    const config = buildInterviewLaunchConfig({
      ...defaultInterviewPrepDraft(),
      durationMinutes: 45,
      agendaOverride: [],
    });
    expect(config.brief.agenda.reduce((total, item) => total + item.minutes, 0)).toBe(45);
  });

  it('creates a complete practice draft from a job', () => {
    const draft = interviewPrepDraftForJob('Staff Platform Engineer', 'Acme');

    expect(draft).toMatchObject({
      role: 'Staff Platform Engineer',
      company: 'Acme',
      durationMinutes: 60,
      focus: ['coding', 'system-design', 'behavioral'],
    });
    expect(draft.objective).toContain('Staff Platform Engineer');
    expect(draft.objective).toContain('Acme');
  });

  it('treats only a filled-in prep for a new board as unsaved work', () => {
    expect(prepHasUnsavedWork(null)).toBe(false);
    expect(prepHasUnsavedWork(defaultInterviewPrepDraft())).toBe(false);
    expect(prepHasUnsavedWork({ ...defaultInterviewPrepDraft(), candidate: 'Xia' })).toBe(true);
    expect(prepHasUnsavedWork({ ...defaultInterviewPrepDraft(), questionsOverride: [] })).toBe(
      true,
    );
    // A prep that names a board belongs to that board, not to unsaved work.
    expect(prepHasUnsavedWork(interviewPrepDraftForBoard('s-1', { candidate: 'Xia' }))).toBe(false);
  });
});
