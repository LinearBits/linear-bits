// @vitest-environment happy-dom

import { render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../notes/NotesLibraryPanel', () => ({ NotesLibraryPanel: () => null }));

const { DashboardNotesWidget } = await import('./DashboardNotesWidget');

describe('DashboardNotesWidget', () => {
  it('blocks saved note text from session replay', () => {
    const { container } = render(<DashboardNotesWidget onOpenProblem={vi.fn()} />);
    const notes = container.querySelector('.lw--notes');
    expect(notes?.classList.contains('ph-no-capture')).toBe(true);
    expect(notes?.getAttribute('data-analytics-sensitive')).toBe('true');
  });

  it('leaves My Scratch on its own page', () => {
    const { container } = render(<DashboardNotesWidget onOpenProblem={vi.fn()} />);
    expect(container.textContent).not.toMatch(/scratch/i);
  });
});
