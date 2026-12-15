/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash: vi.fn() }));
const reload = vi.hoisted(() => vi.fn(() => false));
vi.mock('@/lib/runtime/staleChunkRecovery', () => ({
  isStaleChunkError: (error: unknown) =>
    error instanceof Error && /dynamically imported module/.test(error.message),
  reloadOnceForStaleChunk: reload,
}));

import { reportCrash } from '@/lib/telemetry/crashReporter';
import { IdeaNodeErrorBoundary } from './IdeaNodeErrorBoundary';

afterEach(cleanup);

function Card({ body }: { body: unknown }) {
  // A peer-written object rendered as text: React throws.
  return <p>{body as string}</p>;
}

describe('IdeaNodeErrorBoundary', () => {
  it('keeps a card that throws to itself, reports it, and retries when the note changes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const broken = { bad: true };
    const { rerender } = render(
      <div>
        <IdeaNodeErrorBoundary resetKey={broken} kind="doc">
          <Card body={broken} />
        </IdeaNodeErrorBoundary>
        <p>Neighbour card</p>
      </div>,
    );
    expect(screen.getByText('This card could not be shown.')).toBeTruthy();
    expect(screen.getByText('Neighbour card')).toBeTruthy();
    expect(reportCrash).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ where: 'idea-board-card', tags: { kind: 'doc' } }),
    );
    // A peer fixes the value: the card renders again.
    const fixed = 'Ship it';
    rerender(
      <div>
        <IdeaNodeErrorBoundary resetKey={fixed} kind="doc">
          <Card body={fixed} />
        </IdeaNodeErrorBoundary>
      </div>,
    );
    expect(screen.getByText('Ship it')).toBeTruthy();
  });

  it('reloads once for a stale chunk, and keeps the card’s own fallback when it cannot', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Stale(): never {
      throw new Error('Failed to fetch dynamically imported module: /assets/doc-123.js');
    }
    reload.mockReturnValueOnce(true);
    const { container } = render(
      <IdeaNodeErrorBoundary resetKey={1} kind="doc">
        <Stale />
      </IdeaNodeErrorBoundary>,
    );
    expect(reload).toHaveBeenCalledTimes(1);
    // The page is reloading: nothing, not a broken card.
    expect(container.textContent).toBe('');
    cleanup();
    // Offline (or after its one reload) no reload comes: the card stays a card.
    reload.mockReturnValueOnce(false);
    render(
      <IdeaNodeErrorBoundary resetKey={1} kind="doc">
        <Stale />
      </IdeaNodeErrorBoundary>,
    );
    expect(screen.getByText('This card could not be shown.')).toBeTruthy();
  });

  it('drops a broken badge quietly and offers Try again on a body', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { container } = render(
      <IdeaNodeErrorBoundary resetKey={1} kind="metric" quiet>
        <Card body={{}} />
      </IdeaNodeErrorBoundary>,
    );
    expect(container.textContent).toBe('');
    cleanup();
    render(
      <IdeaNodeErrorBoundary resetKey={1} kind="metric">
        <Card body={{}} />
      </IdeaNodeErrorBoundary>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('This card could not be shown.')).toBeTruthy();
  });

  it('renders Reset card button when onReset is provided and calls it when clicked', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const handleReset = vi.fn();
    render(
      <IdeaNodeErrorBoundary resetKey={1} kind="metric" onReset={handleReset}>
        <Card body={{}} />
      </IdeaNodeErrorBoundary>,
    );
    const resetBtn = screen.getByRole('button', { name: 'Reset card' });
    expect(resetBtn).toBeTruthy();
    fireEvent.click(resetBtn);
    expect(handleReset).toHaveBeenCalledTimes(1);
  });
});
