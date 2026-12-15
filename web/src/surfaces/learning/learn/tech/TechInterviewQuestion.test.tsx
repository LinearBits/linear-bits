/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { TechInterviewQuestion } from './TechInterviewQuestion';

afterEach(cleanup);

describe('encyclopedia question practice', () => {
  it('keeps guidance collapsed and supports an independent practice answer', () => {
    render(<TechInterviewQuestion prompt="Why validate JSON?" notes="Types erase at runtime." />);
    screen.getByText('Practice an answer').closest('details')!.open = true;
    const input = screen.getByRole('textbox', { name: 'Try your answer' }) as HTMLTextAreaElement;
    fireEvent.change(input, { target: { value: 'Untrusted JSON needs runtime validation.' } });
    expect(input.value).toBe('Untrusted JSON needs runtime validation.');
    const summary = screen.getByText('Reveal answer guidance');
    expect(summary.closest('details')?.open).toBe(false);
    expect(input.getAttribute('aria-describedby')).toContain(
      screen.getByText('Why validate JSON?').id,
    );
  });

  it('clears notes and answer disclosure when the selected topic changes', () => {
    const { rerender } = render(
      <TechInterviewQuestion key="first" prompt="First question" notes="First guide" />,
    );
    screen.getByText('Practice an answer').closest('details')!.open = true;
    fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Private practice note' } });
    screen.getByText('Reveal answer guidance').closest('details')!.open = true;
    rerender(<TechInterviewQuestion key="second" prompt="Second question" notes="Second guide" />);
    expect(screen.getByText('Practice an answer').closest('details')?.open).toBe(false);
    screen.getByText('Practice an answer').closest('details')!.open = true;
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    expect(screen.getByText('Reveal answer guidance').closest('details')?.open).toBe(false);
  });
});
