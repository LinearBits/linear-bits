// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/content/patterns', () => ({
  patternsForTags: () => [{ complexity: 'O(n) time, O(1) space' }],
}));

const canvas = vi.hoisted(() => ({
  item: { id: 'two-sum', title: 'Two Sum', tags: ['hash-map'] },
}));

vi.mock('@/surfaces/collaboration/canvas', () => ({
  useCanvasStatic: () => ({ item: canvas.item }),
  Btn: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button tabIndex={0} {...props}>
      {children}
    </button>
  ),
  EmptyState: () => null,
  Hint: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
  Option: ({ children, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) => (
    <button tabIndex={0} {...props}>
      {children}
    </button>
  ),
  Section: ({ children }: { children?: ReactNode }) => <div>{children}</div>,
}));

import { ComplexityPanelBody } from './ComplexityPanelBody';

describe('ComplexityPanelBody', () => {
  it('reveals choice details only after an answer', () => {
    render(<ComplexityPanelBody />);

    expect(screen.queryByText('one pass over input')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'O(n)' }));

    expect(screen.getByText('one pass over input')).toBeTruthy();
  });

  it('starts the next problem unanswered when the panel stays mounted', () => {
    const { rerender } = render(<ComplexityPanelBody />);
    fireEvent.click(screen.getByRole('button', { name: 'O(n)' }));
    expect(screen.getByText('one pass over input')).toBeTruthy();

    canvas.item = { id: 'contains-duplicate', title: 'Contains Duplicate', tags: ['hash-map'] };
    rerender(<ComplexityPanelBody />);

    expect(screen.queryByText('one pass over input')).toBeNull();
    expect(screen.queryByRole('button', { name: /Shuffle|Try again/ })).toBeNull();
  });
});
