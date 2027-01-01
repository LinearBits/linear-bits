/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { DpMindMapPage } from './DpMindMapPage';

describe('DpMindMapPage', () => {
  it('renders the complete map and turns its labels into branch-by-branch recall', () => {
    render(
      <div style={{ width: 1200, height: 800 }}>
        <DpMindMapPage onBack={vi.fn()} />
      </div>,
    );

    expect(screen.getByText('Dynamic Programming')).toBeTruthy();
    expect(document.querySelectorAll('.dp-mind-map-branch')).toHaveLength(7);
    expect(screen.getByText('Climbing Stairs')).toBeTruthy();
    expect(screen.getByText('Bitmask matching')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Recall mode' }));
    expect(screen.queryByText('Climbing Stairs')).toBeNull();
    expect(screen.getAllByText(/Name 4 Learn patterns \+ 3 frontier types/)).toHaveLength(2);

    const sequenceBranch = screen.getByText('Sequence · Prefix').closest('button');
    if (!sequenceBranch) throw new Error('Missing Sequence · Prefix branch');
    fireEvent.click(sequenceBranch);
    expect(screen.getByText('Climbing Stairs')).toBeTruthy();
    expect(screen.queryByText('Bitmask matching')).toBeNull();
  });

  it('keeps third-party research links off the canvas', () => {
    render(
      <div style={{ width: 1200, height: 800 }}>
        <DpMindMapPage onBack={vi.fn()} />
      </div>,
    );

    const nonAttributionLinks = screen
      .queryAllByRole('link')
      .filter((link) => !link.closest('.react-flow__attribution'));
    expect(nonAttributionLinks).toHaveLength(0);
  });
});
