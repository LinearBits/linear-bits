import { describe, expect, it } from 'vitest';
import { initialNotesState } from './notes/notesLogic';
import { initialPulseState } from './pulse/pulseLogic';
import { summarizeTool } from './toolkitSummary';

const NOW = 1_000_000;

describe('summarizeTool', () => {
  it('shows the running stage with the time left and what comes next', () => {
    const timer = {
      stages: [
        { id: 'a', name: 'Intro', minutes: 5, description: '' },
        { id: 'b', name: 'Coding', minutes: 30, description: '' },
      ],
      idx: 0,
      running: true,
      endsAt: NOW + 90_000,
      remainingMs: 90_000,
      finished: false,
      log: [],
    };
    const summary = summarizeTool('timer', { timer }, NOW)!;
    expect(summary.headline).toBe('Intro · 1:30 left');
    expect(summary.details).toEqual(['Stage 1 of 2', 'Next: Coding (30 min)']);
    expect(summary.active).toBe(true);
  });

  it('tallies the open poll, most votes first', () => {
    const polls = {
      activeId: 'p',
      polls: [
        {
          id: 'p',
          question: 'Ship it?',
          status: 'open',
          options: [
            { id: 'y', label: 'Yes' },
            { id: 'n', label: 'No' },
          ],
          votes: { a: ['n'], b: ['n'], c: ['y'] },
        },
      ],
    };
    const summary = summarizeTool('polls', { polls }, NOW)!;
    expect(summary.headline).toBe('Ship it?');
    expect(summary.details).toEqual(['Open · 3 votes', 'No: 2', 'Yes: 1']);
  });

  it('counts notes and shows the latest item', () => {
    const notes = {
      ...initialNotesState(),
      decisions: [{ id: 'd', text: 'Use Postgres', authorId: 'x' }],
    };
    const summary = summarizeTool('notes', { notes }, NOW)!;
    expect(summary.headline).toBe('0 agenda items · 1 decision · 0 actions');
    expect(summary.details).toContain('Latest: Use Postgres');
  });

  it('reports the retro phase and cards per column', () => {
    const retro = {
      title: 'Sprint 9',
      phase: 'vote',
      columns: [{ id: 'c1', title: 'Start' }],
      cards: [{ id: 'k', columnId: 'c1', text: 'Pairing' }],
      actions: [],
    };
    const summary = summarizeTool('retro', { retro }, NOW)!;
    expect(summary.headline).toBe('Sprint 9 · Voting');
    expect(summary.details).toEqual(['1 card · 0 actions', 'Start: 1']);
  });

  it('averages pulse check-ins', () => {
    const pulse = {
      ...initialPulseState(),
      checkins: {
        a: { mood: 4, word: 'calm', name: 'Ada', at: 1 },
        b: { mood: 2, word: '', name: 'Bo', at: 2 },
      },
    };
    const summary = summarizeTool('pulse', { pulse }, NOW)!;
    expect(summary.headline).toBe('Round 1 · 2 check-ins');
    expect(summary.details[0]).toBe('Average mood 3.0 / 5');
    expect(summary.details).toContain('Ada: “calm”');
  });

  it('names the last pick', () => {
    const picker = {
      picked: [{ id: 'a', name: 'Ada', at: 1 }],
      current: null,
      spinUntil: null,
      order: null,
    };
    expect(summarizeTool('picker', { picker }, NOW)!.headline).toBe('Picked: Ada');
  });

  it('has nothing for tools outside the store or missing state', () => {
    expect(summarizeTool('poker', {}, NOW)).toBeNull();
    expect(summarizeTool('timer', {}, NOW)).toBeNull();
    expect(summarizeTool('timer', { timer: { nope: true } }, NOW)).toBeNull();
  });
});
