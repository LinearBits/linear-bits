/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CheckpointEditor } from './CheckpointEditor';

describe('CheckpointEditor', () => {
  it('preserves checkpoint and choice metadata during a visual edit', () => {
    const onChange = vi.fn();
    render(
      <CheckpointEditor
        value={JSON.stringify({
          passPct: 90,
          drawCount: 1,
          questions: [
            {
              id: 'q1',
              prompt: 'Before',
              explain: 'Because',
              highlights: ['invariant'],
              choices: [
                { id: 'a', label: 'A', isCorrect: true, icon: 'check' },
                { id: 'b', label: 'B', isCorrect: false, icon: 'x' },
              ],
            },
          ],
        })}
        onChange={onChange}
      />,
    );

    fireEvent.change(screen.getByLabelText('Prompt'), { target: { value: 'After' } });

    const saved = JSON.parse(onChange.mock.calls[0]![0] as string);
    expect(saved).toMatchObject({
      passPct: 90,
      drawCount: 1,
      questions: [
        {
          id: 'q1',
          prompt: 'After',
          highlights: ['invariant'],
          choices: [
            { id: 'a', label: 'A', isCorrect: true, icon: 'check' },
            { id: 'b', label: 'B', isCorrect: false, icon: 'x' },
          ],
        },
      ],
    });
  });

  it('confirms before dropping a question and everything under it', async () => {
    const onChange = vi.fn();
    render(
      <CheckpointEditor
        value={JSON.stringify({
          questions: [
            {
              id: 'q1',
              prompt: 'Keep me',
              choices: [
                { label: 'A', isCorrect: true },
                { label: 'B', isCorrect: false },
              ],
            },
          ],
        })}
        onChange={onChange}
      />,
    );

    fireEvent.click(screen.getByLabelText('Delete question 1'));
    expect(onChange).not.toHaveBeenCalled();
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Keep me')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete question' }));

    await waitFor(() =>
      expect(JSON.parse(onChange.mock.calls[0]![0] as string)).toEqual({ questions: [] }),
    );
  });

  it('fails closed on malformed question shapes instead of overwriting them', () => {
    const onChange = vi.fn();
    render(
      <CheckpointEditor
        value={JSON.stringify({ questions: [{ id: 'q1', choices: 'not-an-array' }] })}
        onChange={onChange}
      />,
    );

    expect(screen.getByText(/not a valid checkpoint object/i)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Question' })).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});
