/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { setActiveCue } from '../console/studioStore';
import { QuestionCueDock } from './QuestionCueDock';
import { setCuePinned } from './pinnedToolsStore';

afterEach(() => {
  act(() => {
    setCuePinned(false);
    setActiveCue(null);
  });
  document.documentElement.style.removeProperty('--pinned-dock-bottom');
});

describe('QuestionCueDock', () => {
  it('shows the cued question, marks it asked and opens the bank on the rail', () => {
    act(() => {
      setCuePinned(true);
      setActiveCue({ id: 'q1', text: 'Design a rate limiter', at: 1, asked: false });
    });
    const onOpenTool = vi.fn();
    render(<QuestionCueDock boardView="ideas" onOpenTool={onOpenTool} />);

    expect(screen.getByRole('complementary', { name: 'Question cue' })).toBeTruthy();
    expect(screen.getByText('Design a rate limiter')).toBeTruthy();
    expect(document.documentElement.style.getPropertyValue('--pinned-dock-bottom')).toBe('40px');

    fireEvent.click(screen.getByRole('button', { name: 'Mark asked' }));
    expect(screen.getByText('Asked')).toBeTruthy();

    fireEvent.click(
      screen.getByRole('button', { name: 'Open the question bank beside the board' }),
    );
    expect(onOpenTool).toHaveBeenCalledWith('questions');

    fireEvent.click(screen.getByRole('button', { name: 'Unpin Question cue' }));
    expect(screen.queryByRole('complementary', { name: 'Question cue' })).toBeNull();
    expect(document.documentElement.style.getPropertyValue('--pinned-dock-bottom')).toBe('0px');
  });

  it('stays hidden for a live candidate and on the Tools view', () => {
    act(() => setCuePinned(true));
    const { rerender } = render(<QuestionCueDock boardView="ideas" onOpenTool={vi.fn()} hidden />);
    expect(screen.queryByRole('complementary', { name: 'Question cue' })).toBeNull();
    rerender(<QuestionCueDock boardView="tools" onOpenTool={vi.fn()} />);
    expect(screen.queryByRole('complementary', { name: 'Question cue' })).toBeNull();
  });

  it('keeps the HUD offset while another mounted dock still shows the cue', () => {
    const runtime = createTestRuntime();
    act(() => setCuePinned(true));
    const first = render(
      <RuntimeProvider runtime={runtime}>
        <QuestionCueDock boardView="ideas" onOpenTool={vi.fn()} />
      </RuntimeProvider>,
    );
    render(
      <RuntimeProvider runtime={runtime}>
        <QuestionCueDock boardView="ideas" onOpenTool={vi.fn()} />
      </RuntimeProvider>,
    );
    first.unmount();
    expect(document.documentElement.style.getPropertyValue('--pinned-dock-bottom')).toBe('40px');
  });
});
