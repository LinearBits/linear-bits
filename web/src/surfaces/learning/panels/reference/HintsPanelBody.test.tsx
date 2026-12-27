/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { authoredHintsFor } from '@/domain/learn/authoredHints';
import { resetRevealedHintsForTests } from '@/domain/learn/hintLadder';
import { HintsPanelBody } from './HintsPanelBody';

const mocks = vi.hoisted(() => ({ useCanvasStatic: vi.fn() }));

vi.mock('@/surfaces/collaboration/canvas', async () => {
  const actual = await vi.importActual<typeof import('@/surfaces/collaboration/canvas')>(
    '@/surfaces/collaboration/canvas',
  );
  return { ...actual, useCanvasStatic: mocks.useCanvasStatic };
});

function renderPanel(item: { id: string; summary?: string; tags: string[] }) {
  mocks.useCanvasStatic.mockReturnValue({
    item: {
      kind: 'problem',
      title: 'Hint probe',
      difficulty: 'Medium',
      status: 'todo',
      prereqs: [],
      courseId: 'alg',
      topicId: 'arrays',
      ...item,
    },
  });
  render(<HintsPanelBody />);
}

/** The counter is two text nodes, so read it off the meta line rather than by text. */
function revealedLabel(): string {
  return document.querySelector('.coach-type__meta')?.textContent ?? '';
}

afterEach(() => {
  cleanup();
  resetRevealedHintsForTests();
});

describe('HintsPanelBody', () => {
  it('leads with the authored ladder and labels it as problem-specific', () => {
    const authored = authoredHintsFor('prep-arrays-two-sum');
    expect(authored.length).toBeGreaterThan(2);

    renderPanel({ id: 'prep-arrays-two-sum', summary: 'Find two indexes.', tags: ['hash-map'] });

    expect(screen.getByText(authored[0]!)).toBeTruthy();
    expect(screen.getByText('Hint 1 · for this problem')).toBeTruthy();
    // The tag-derived card hints stay as the deeper tail, never the opener.
    expect(screen.queryByText('Find two indexes.')).toBeNull();
  });

  it('reveals one hint at a time and keeps the derived ladder as the tail', () => {
    const authored = authoredHintsFor('prep-arrays-two-sum');
    renderPanel({ id: 'prep-arrays-two-sum', summary: 'Find two indexes.', tags: ['hash-map'] });

    expect(revealedLabel()).toBe('1/7 revealed');
    expect(screen.queryByText(authored[1]!)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Reveal next' }));
    expect(screen.getByText(authored[1]!)).toBeTruthy();
    expect(revealedLabel()).toBe('2/7 revealed');

    for (let i = 2; i < 7; i += 1) {
      fireEvent.click(screen.getByRole('button', { name: 'Reveal next' }));
    }
    expect(screen.getByText('Find two indexes.')).toBeTruthy();
    expect(screen.getByText('All hints revealed.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reveal next' })).toBeNull();
  });

  it('remembers how far the learner got, per problem', () => {
    renderPanel({ id: 'prep-arrays-two-sum', summary: 'Find two indexes.', tags: ['hash-map'] });
    fireEvent.click(screen.getByRole('button', { name: 'Reveal next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reveal next' }));
    cleanup();

    renderPanel({ id: 'prep-arrays-two-sum', summary: 'Find two indexes.', tags: ['hash-map'] });
    expect(revealedLabel()).toBe('3/7 revealed');
    cleanup();

    // A different problem starts fresh rather than inheriting the reveal count.
    renderPanel({ id: 'some-other-problem', summary: 'Other.', tags: ['hash-map'] });
    expect(revealedLabel()).toBe('1/4 revealed');
  });

  it('still builds a ladder from tags alone when no hints are authored', () => {
    renderPanel({ id: 'some-other-problem', summary: 'A summary.', tags: ['string'] });

    expect(screen.getByText('A summary.')).toBeTruthy();
    expect(screen.getByText('Hint 1')).toBeTruthy();
    expect(screen.queryByText('Hint 1 · for this problem')).toBeNull();
  });

  it('shows the empty state when there is nothing to reveal', () => {
    renderPanel({ id: 'some-other-problem', tags: [] });

    expect(screen.getByText('No hints yet')).toBeTruthy();
  });
});
