/** @vitest-environment happy-dom */

import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { copyText } from '@/platform/clipboard';
import { CodeToPatternTool } from './CodeToPatternTool';

vi.mock('@/platform/clipboard', () => ({ copyText: vi.fn() }));

describe('CodeToPatternTool', () => {
  it('compares the last pattern with a new sample and dismisses the comparison', () => {
    render(<CodeToPatternTool />);
    const first = screen.getByRole('heading', { level: 2 }).textContent;
    fireEvent.click(screen.getByRole('button', { name: 'Compare with next snippet' }));
    fireEvent.click(screen.getByRole('button', { name: /monotonic/i }));
    expect(screen.getByRole('group', { name: 'Pattern comparison' }).textContent).toContain(first);
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Monotonic Stack Pattern');
    fireEvent.click(screen.getByRole('button', { name: 'End comparison' }));
    expect(screen.queryByRole('group', { name: 'Pattern comparison' })).toBeNull();
  });

  it('moves to analysis from the editor and copies the explanation without the source', async () => {
    vi.mocked(copyText).mockResolvedValueOnce(true);
    render(<CodeToPatternTool />);
    const input = screen.getByRole('textbox');
    fireEvent.change(input, { target: { value: 'const privateSnippet = 123;' } });
    fireEvent.keyDown(input, { key: 'Enter', ctrlKey: true });
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
    fireEvent.click(screen.getByRole('button', { name: 'Copy analysis' }));
    await screen.findByRole('button', { name: 'Copied' });
    expect(copyText).toHaveBeenCalledWith(expect.stringContaining('Estimated complexity:'));
    expect(vi.mocked(copyText).mock.calls.at(-1)?.[0]).not.toContain('privateSnippet');
  });

  it('analyzes code input and displays corresponding BigO City room', () => {
    render(<CodeToPatternTool />);

    expect(screen.getByRole('heading', { name: /code to pattern/i })).toBeTruthy();
    expect(screen.getByTestId('analysis-results')).toBeTruthy();

    const recursionBtn = screen.getByRole('button', { name: /un-memoized recursion/i });
    fireEvent.click(recursionBtn);

    expect(screen.getByRole('heading', { name: /dynamic programming memoization/i })).toBeTruthy();
    // District and room come from the memory-language registry.
    expect(screen.getByText('District: Coordinate Square')).toBeTruthy();
    expect(screen.getByText('Room: Climbing Stairs room')).toBeTruthy();
    expect(screen.queryByText(/1:12|diorama/i)).toBeNull();
  });

  it('keeps an edited snippet in memory when comparing samples, and discards it on clear', () => {
    render(<CodeToPatternTool />);
    const input = screen.getByRole<HTMLTextAreaElement>('textbox', {
      name: 'Algorithm Code Input',
    });
    fireEvent.change(input, { target: { value: 'let left = 0;' } });
    fireEvent.click(screen.getByRole('button', { name: /monotonic/i }));
    fireEvent.click(screen.getByRole('button', { name: /nested loops/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore my code' }));
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe('let left = 0;');
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(input.value).toBe('');
    expect(screen.queryByRole('button', { name: 'Restore my code' })).toBeNull();
    expect(screen.getByText('No code to analyze')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    fireEvent.change(input, { target: { value: '\n   ' } });
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('retains the original snippet after experimenting with and clearing a sample', () => {
    render(<CodeToPatternTool />);
    const input = screen.getByRole<HTMLTextAreaElement>('textbox');
    fireEvent.change(input, { target: { value: 'const original = true;' } });
    fireEvent.click(screen.getByRole('button', { name: /nested loops/i }));
    fireEvent.change(input, { target: { value: input.value + '\n// experiment' } });
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    fireEvent.click(screen.getByRole('button', { name: 'Restore my code' }));
    expect(input.value).toBe('const original = true;');
    expect(screen.queryByRole('button', { name: 'Restore my code' })).toBeNull();
  });

  it('moves keyboard focus between the editor and its analysis in stacked layouts', () => {
    render(<CodeToPatternTool />);
    const input = screen.getByRole<HTMLTextAreaElement>('textbox');
    const show = screen.getByRole('button', { name: 'View analysis' });
    fireEvent.click(show);
    expect(document.activeElement?.id).toBe(show.getAttribute('aria-controls'));
    fireEvent.click(screen.getByRole('button', { name: 'Back to code' }));
    expect(document.activeElement).toBe(input);
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByRole('button', { name: 'View analysis' })).toBeNull();
  });

  it('links a problem to its Memory House door and a pattern to its lesson, never /#p/', () => {
    render(<CodeToPatternTool />);
    const room = screen.getByRole('link', { name: /walk two sum ii room/i });
    expect(room.getAttribute('href')).toBe('/learn/memory/rooms#p/two-sum-sorted');

    fireEvent.click(screen.getByRole('button', { name: /monotonic/i }));
    const lesson = screen.getByRole('link', { name: /open the monotonic stack tower lesson/i });
    expect(lesson.getAttribute('href')).toBe('/learn/studio?item=pattern-monotonic-stack');
  });
});
