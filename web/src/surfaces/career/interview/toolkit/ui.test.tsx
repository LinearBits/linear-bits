/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DraftInput } from './ui';

afterEach(cleanup);

describe('DraftInput', () => {
  it('keeps the draft while typing and commits once, on Enter or blur', () => {
    const commits: string[] = [];
    const { rerender } = render(
      <DraftInput aria-label="Minutes" value={10} onCommit={(text) => commits.push(text)} />,
    );
    const input = screen.getByRole('textbox', { name: 'Minutes' }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.change(input, { target: { value: '1' } });
    fireEvent.change(input, { target: { value: '15' } });
    expect(input.value).toBe('15');
    expect(commits).toEqual([]);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(commits).toEqual(['15']);
    rerender(
      <DraftInput aria-label="Minutes" value={15} onCommit={(text) => commits.push(text)} />,
    );
    expect(input.value).toBe('15');
    fireEvent.change(input, { target: { value: '20' } });
    fireEvent.blur(input);
    expect(commits).toEqual(['15', '20']);
  });

  it('puts the room value back on Escape and skips unchanged commits', () => {
    const commits: string[] = [];
    render(<DraftInput aria-label="Name" value="Intro" onCommit={(text) => commits.push(text)} />);
    const input = screen.getByRole('textbox', { name: 'Name' }) as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Warm-up' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(input.value).toBe('Intro');
    fireEvent.blur(input);
    fireEvent.change(input, { target: { value: 'Intro' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(commits).toEqual([]);
  });
});
