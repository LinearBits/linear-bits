// @vitest-environment happy-dom
import { fireEvent, render, screen } from '@testing-library/react';
import type { ButtonHTMLAttributes } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/content/patterns', () => ({
  patternsForTags: () => [
    {
      title: 'Hash map',
      complexity: 'O(n)',
      idea: 'Remember what you have seen.',
      whenToUse: 'You need a fast lookup.',
    },
  ],
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({
    item: { id: 'two-sum', title: 'Two Sum', tags: ['hash-map'], summary: 'Find the pair.' },
  }),
  Btn: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button tabIndex={0} {...props}>
      {children}
    </button>
  ),
  Meter: () => null,
  nodeIconGlyph: '',
}));

import { BoardCoachStrip } from './BoardCoachStrip';

describe('BoardCoachStrip', () => {
  it('moves focus into a pinned hint and lets Escape close it', () => {
    render(<BoardCoachStrip />);
    const trigger = screen.getByRole('button', { name: 'Hint' });

    fireEvent.click(trigger);
    const panel = screen.getByRole('dialog', { name: 'Hint' });
    expect(document.activeElement).toBe(panel);

    fireEvent.keyDown(panel, { key: 'Escape' });

    expect(screen.queryByRole('dialog', { name: 'Hint' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
