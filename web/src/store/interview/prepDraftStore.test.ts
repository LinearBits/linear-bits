// @vitest-environment happy-dom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  INTERVIEW_PREP_STORAGE_KEY,
  buildInterviewLaunchConfig,
  defaultInterviewPrepDraft,
} from '@/lib/interview/interviewLaunch';
import {
  __resetPrepStoreForTests,
  applyPrepPlan,
  computePrepReadiness,
  detachAgenda,
  detachQuestions,
  getPrepConfig,
  getPrepDraft,
  getPrepUnconfirmed,
  markPrepUnconfirmed,
  nearestPrepDuration,
  normalizePrepDraft,
  reloadPrepDraftFromStorage,
  resetPrepDraft,
  resyncAgenda,
  resyncQuestions,
  setAgendaOverride,
  togglePrepFocus,
  updatePrepDraft,
} from './prepDraftStore';

afterEach(() => {
  vi.restoreAllMocks();
  __resetPrepStoreForTests();
});

const flushPending = () => window.dispatchEvent(new Event('pagehide'));

describe('prep draft store', () => {
  it('updates fields, persists, and keeps the derived config in sync', () => {
    updatePrepDraft('candidate', 'Ada Lovelace');
    updatePrepDraft('durationMinutes', 60);
    expect(getPrepDraft().candidate).toBe('Ada Lovelace');
    expect(getPrepConfig().title).toContain('Ada Lovelace');
    expect(getPrepConfig().durationMinutes).toBe(60);
    flushPending();
    const stored = JSON.parse(localStorage.getItem(INTERVIEW_PREP_STORAGE_KEY) ?? '{}');
    expect(stored.candidate).toBe('Ada Lovelace');
  });

  it('coalesces a burst of brief keystrokes into one storage write', () => {
    vi.useFakeTimers();
    try {
      const setItem = vi.spyOn(localStorage, 'setItem');
      for (const value of 'Ada Lovel')
        updatePrepDraft('candidate', getPrepDraft().candidate + value);
      updatePrepDraft('candidate', getPrepDraft().candidate + 'a');
      expect(setItem).not.toHaveBeenCalled();

      flushPending();
      expect(setItem).toHaveBeenCalledTimes(1);
      expect(JSON.parse(localStorage.getItem(INTERVIEW_PREP_STORAGE_KEY) ?? '{}').candidate).toBe(
        'Ada Lovela',
      );

      updatePrepDraft('role', 'Staff Engineer');
      vi.advanceTimersByTime(400);
      expect(setItem).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('writes the pending batch when the tab is hidden, which mobile sends instead of pagehide', () => {
    updatePrepDraft('company', 'Analytical Engines');
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(JSON.parse(localStorage.getItem(INTERVIEW_PREP_STORAGE_KEY) ?? '{}').company).toBe(
      'Analytical Engines',
    );
  });

  it("keeps the booking's draft board through the panel's Reset, but not through account cleanup", () => {
    updatePrepDraft('candidate', 'Ada Lovelace');
    localStorage.setItem(
      INTERVIEW_PREP_STORAGE_KEY,
      JSON.stringify({ ...getPrepDraft(), sessionId: 'draft-board' }),
    );
    reloadPrepDraftFromStorage();
    resetPrepDraft({ keepBoard: true });
    expect(getPrepDraft().sessionId).toBe('draft-board');
    expect(getPrepDraft().candidate).toBe('');
    resetPrepDraft();
    expect(getPrepDraft().sessionId).toBeUndefined();
  });

  it('writes a reset at once, dropping the pending batch that named the candidate', () => {
    updatePrepDraft('candidate', 'Ada Lovelace');
    resetPrepDraft();
    expect(JSON.parse(localStorage.getItem(INTERVIEW_PREP_STORAGE_KEY) ?? '{}').candidate).toBe('');

    flushPending();
    expect(localStorage.getItem(INTERVIEW_PREP_STORAGE_KEY)).not.toContain('Ada Lovelace');
  });

  it('lets a hand-off written during a pending batch win, as immediate writes did', () => {
    updatePrepDraft('company', 'Local edit');
    const handOff = JSON.stringify({ ...defaultInterviewPrepDraft(), company: 'Hub' });
    localStorage.setItem(INTERVIEW_PREP_STORAGE_KEY, handOff);
    reloadPrepDraftFromStorage();
    expect(getPrepDraft().company).toBe('Hub');
    expect(localStorage.getItem(INTERVIEW_PREP_STORAGE_KEY)).toBe(handOff);
  });

  it('keeps the bank, rubric and agenda identity across brief keystrokes', () => {
    const first = getPrepConfig();
    updatePrepDraft('objective', 'Hire a staff engineer');
    const second = getPrepConfig();
    expect(second.brief.objective).toBe('Hire a staff engineer');
    expect(second.questions).toBe(first.questions);
    expect(second.rubric).toBe(first.rubric);
    expect(second.brief.agenda).toBe(first.brief.agenda);

    togglePrepFocus('system-design');
    expect(getPrepConfig().questions).not.toBe(first.questions);
  });

  it('caches the derived config per draft identity', () => {
    const first = getPrepConfig();
    expect(getPrepConfig()).toBe(first);
    updatePrepDraft('role', 'Staff Engineer');
    expect(getPrepConfig()).not.toBe(first);
  });

  it('never removes the last focus area', () => {
    updatePrepDraft('focus', ['coding']);
    togglePrepFocus('coding');
    expect(getPrepDraft().focus).toEqual(['coding']);
  });

  it('detaches and resyncs the agenda', () => {
    expect(getPrepDraft().agendaOverride).toBeUndefined();
    detachAgenda();
    expect(getPrepDraft().agendaOverride?.length).toBeGreaterThan(0);
    setAgendaOverride([{ id: 'only', label: 'Only', detail: '', minutes: 45 }]);
    expect(getPrepConfig().brief.agenda).toHaveLength(1);
    expect(getPrepConfig().durationMinutes).toBe(45);
    resyncAgenda();
    expect(getPrepDraft().agendaOverride).toBeUndefined();
    expect(getPrepConfig().brief.agenda.length).toBeGreaterThan(3);
  });

  it('detaches and resyncs the question bank', () => {
    detachQuestions();
    const forked = getPrepDraft().questionsOverride;
    expect(forked?.length).toBe(getPrepConfig().questions.length);
    resyncQuestions();
    expect(getPrepDraft().questionsOverride).toBeUndefined();
  });

  it('snaps arbitrary durations onto the supported steps', () => {
    expect(nearestPrepDuration(10)).toBe(30);
    expect(nearestPrepDuration(50)).toBe(45);
    expect(nearestPrepDuration(80)).toBe(90);
    expect(nearestPrepDuration(240)).toBe(90);
  });

  it('applies a profile plan with duration snapping and focus validation', () => {
    applyPrepPlan({ durationMinutes: 50, focus: ['system-design', 'bogus' as never] });
    expect(getPrepDraft().durationMinutes).toBe(45);
    expect(getPrepDraft().focus).toEqual(['system-design']);
    expect(getPrepConfig().durationMinutes).toBe(45);
    flushPending();
    const stored = JSON.parse(localStorage.getItem(INTERVIEW_PREP_STORAGE_KEY) ?? '{}');
    expect(stored.durationMinutes).toBe(45);
  });

  it('keeps the current focus for an empty plan and clears the focus autofill flag', () => {
    markPrepUnconfirmed(['focus', 'role']);
    const before = getPrepDraft().focus;
    applyPrepPlan({ durationMinutes: 60, focus: [] });
    expect(getPrepDraft().durationMinutes).toBe(60);
    expect(getPrepDraft().focus).toEqual(before);
    expect(getPrepUnconfirmed()).toEqual(['role']);
  });

  it('clears the unconfirmed marker when the host edits that field', () => {
    markPrepUnconfirmed(['role', 'company']);
    expect(getPrepUnconfirmed()).toEqual(['role', 'company']);
    updatePrepDraft('role', 'Platform Engineer');
    expect(getPrepUnconfirmed()).toEqual(['company']);
  });

  it('reloads external localStorage writes (Hub hand-off)', () => {
    localStorage.setItem(
      INTERVIEW_PREP_STORAGE_KEY,
      JSON.stringify({ ...defaultInterviewPrepDraft(), company: 'Acme' }),
    );
    reloadPrepDraftFromStorage();
    expect(getPrepDraft().company).toBe('Acme');
  });

  it('normalizes malformed stored drafts, including bad overrides', () => {
    const draft = normalizePrepDraft({
      durationMinutes: 999,
      focus: ['coding', 'nonsense'],
      agendaOverride: [{ id: 'x' }],
      questionsOverride: 'nope',
    });
    expect(draft.durationMinutes).toBe(45);
    expect(draft.focus).toEqual(['coding']);
    expect(draft.agendaOverride).toBeUndefined();
    expect(draft.questionsOverride).toBeUndefined();
  });

  it("keeps the booking's draft board a prep names, and carries it into the launch", () => {
    const draft = normalizePrepDraft({ sessionId: ' booking-draft ' });
    expect(draft.sessionId).toBe('booking-draft');
    expect(buildInterviewLaunchConfig(draft).sessionId).toBe('booking-draft');
    expect(normalizePrepDraft({ sessionId: 42 }).sessionId).toBeUndefined();
    expect(buildInterviewLaunchConfig(normalizePrepDraft({})).sessionId).toBeUndefined();
  });

  it('computes readiness with pan targets and resets cleanly', () => {
    updatePrepDraft('role', '');
    const items = computePrepReadiness(getPrepDraft(), getPrepConfig());
    expect(items).toHaveLength(5);
    expect(items.find((item) => item.id === 'role')?.done).toBe(false);
    expect(items.find((item) => item.id === 'role')?.panelKind).toBe('prep-brief');
    expect(items.find((item) => item.id === 'questions')?.done).toBe(true);
    resetPrepDraft();
    expect(getPrepDraft().role).toBe('Software Engineer');
  });
});
