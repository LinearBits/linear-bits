/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { QuickLogMistakeButton } from './QuickLogMistakeButton';

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Log mistake' }));

describe('QuickLogMistakeButton', () => {
  it('reports a save that threw and lets the learner try again', async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error('offline'));
    render(
      <QuickLogMistakeButton sourceKind="problem" defaultTitle="Two Sum" onSubmit={onSubmit} />,
    );
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Could not log mistake');
    expect(screen.getByRole('button', { name: 'Save' })).toHaveProperty('disabled', false);
  });

  it('can log the next problem after the first was saved', async () => {
    const onSubmit = vi.fn().mockResolvedValue({ ok: true });
    const view = render(
      <QuickLogMistakeButton
        sourceKind="problem"
        itemId="a"
        defaultTitle="Two Sum"
        onSubmit={onSubmit}
      />,
    );
    open();
    fireEvent.keyDown(screen.getByLabelText('Key takeaway'), { key: 'Enter' });
    expect((await screen.findByRole('status')).textContent).toBe('Logged to Mistake Journal');
    view.rerender(
      <QuickLogMistakeButton
        sourceKind="problem"
        itemId="b"
        defaultTitle="3Sum"
        onSubmit={onSubmit}
      />,
    );
    expect(screen.getByRole('button', { name: 'Log mistake' })).toBeTruthy();
  });

  it('closes on Escape and returns focus to its button', () => {
    render(
      <QuickLogMistakeButton sourceKind="problem" defaultTitle="Two Sum" onSubmit={vi.fn()} />,
    );
    open();
    fireEvent.keyDown(screen.getByLabelText('Key takeaway'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Log mistake' }));
  });
});
