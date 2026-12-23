// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { MistakesPanelBody } from './MistakesPanelBody';

const mocks = vi.hoisted(() => ({
  resolveMistake: vi.fn(),
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({ item: { id: 'two-sum', title: 'Two Sum', kind: 'problem' } }),
  Btn: ({
    children,
    ...props
  }: { children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button type="button" tabIndex={0} {...props}>
      {children}
    </button>
  ),
  EmptyState: () => null,
  nodeText: { xs: '', base: '' },
}));

vi.mock('@/store/persistence', () => ({
  useProgressMistakes: () => [
    {
      id: 'mistake-1',
      problemId: 'two-sum',
      prompt: 'Which structure?',
      picked: 'Queue',
      answer: 'Map',
    },
  ],
  resolveMistake: mocks.resolveMistake,
  clearMistakesForProblem: vi.fn(),
}));

describe('MistakesPanelBody', () => {
  beforeEach(() => {
    mocks.resolveMistake.mockReset();
  });

  it('lists a problem mistake with a resolve action and no retired Recall Dojo review', () => {
    render(<MistakesPanelBody />);

    expect(screen.getByText('Which structure?')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Recall Dojo/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Resolved' }));
    expect(mocks.resolveMistake).toHaveBeenCalledWith('mistake-1');
    expect(screen.queryByText(/Checkpoint/)).toBeNull();
  });
});
