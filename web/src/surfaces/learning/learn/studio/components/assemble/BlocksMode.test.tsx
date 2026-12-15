/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CodePiece } from '@/lib/code';

vi.mock('@/lib/utils/shuffle', () => ({
  shuffle: (xs: unknown[]) => [...xs].reverse(),
}));
vi.mock('@/components/code/HighlightedCode', () => ({
  HighlightedCode: ({ code }: { code: string }) => <pre>{code}</pre>,
}));

const studio = vi.hoisted(() => ({
  reference: '',
  pieces: [] as CodePiece[],
}));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({ reference: studio.reference }),
  useCodeStudioPhase: () => ({ pieces: studio.pieces }),
}));

vi.mock('./assembleModeContext', () => ({
  useAssembleMode: () => ({ markSolved: () => undefined }),
}));

import { BlocksMode } from './shared';

const piece = (id: string, code: string): CodePiece => ({ id, code, role: 'body' }) as CodePiece;

describe('BlocksMode', () => {
  it('reshuffles when a variant of the same size swaps in different pieces', () => {
    // Same reference length and the same piece count: only the ids differ.
    studio.reference = 'abcd';
    studio.pieces = [piece('a1', 'one'), piece('a2', 'two')];
    const { rerender, container } = render(<BlocksMode />);
    expect(container.textContent).toContain('one');

    studio.reference = 'wxyz';
    studio.pieces = [piece('b1', 'uno'), piece('b2', 'dos')];
    expect(() => rerender(<BlocksMode />)).not.toThrow();
    expect(container.textContent).toContain('uno');
    expect(container.textContent).not.toContain('one');
  });

  it('moves a block past a locked one instead of swapping it out of place', () => {
    studio.reference = 'abc';
    studio.pieces = [piece('a', 'one'), piece('b', 'two'), piece('c', 'three')];
    const { container } = render(<BlocksMode />);
    const codes = () => Array.from(container.querySelectorAll('pre'), (p) => p.textContent);
    // Reversed: "two" already sits in its source slot and reads locked.
    expect(codes()).toEqual(['three', 'two', 'one']);
    expect(screen.getAllByRole('button', { name: 'Move up' })).toHaveLength(2);

    const [topDown] = screen.getAllByRole('button', { name: 'Move down' });
    fireEvent.click(topDown!);
    expect(codes()).toEqual(['one', 'two', 'three']);
    expect(container.textContent).toContain('Every block locked');
  });

  it('only offers moves toward another unlocked block', () => {
    studio.reference = 'abcde';
    studio.pieces = ['one', 'two', 'three', 'four', 'five'].map((code, i) => piece(`p${i}`, code));
    const { container } = render(<BlocksMode />);
    const codes = () => Array.from(container.querySelectorAll('pre'), (p) => p.textContent);
    const disabled = (name: string) =>
      (screen.getAllByRole('button', { name }) as HTMLButtonElement[]).map((b) => b.disabled);
    expect(codes()).toEqual(['five', 'four', 'three', 'two', 'one']);

    fireEvent.click(screen.getAllByRole('button', { name: 'Move up' })[2]!);
    expect(codes()).toEqual(['five', 'two', 'three', 'four', 'one']);
    // Only "five" and "one" are free, at either end.
    expect(disabled('Move up')).toEqual([true, false]);
    expect(disabled('Move down')).toEqual([false, true]);

    fireEvent.click(screen.getAllByRole('button', { name: 'Move down' })[0]!);
    expect(codes()).toEqual(['one', 'two', 'three', 'four', 'five']);
  });
});
