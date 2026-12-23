/**
 * @vitest-environment happy-dom
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createAppRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { announceAccountStateCleared } from '@/lib/session/accountStateCleared';
import { BriefGuidedToggle } from '@/surfaces/learning/panels/problem/BriefGuidedToggle';
import {
  resetBriefGuidedPrefsForTests,
  useBriefGuidedMarks,
  useBriefGuidedMode,
} from './briefGuidedPrefs';

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetBriefGuidedPrefsForTests();
});

function MarksProbe({ itemId }: { itemId: string }) {
  const { marks, canUndo, toggleMark, undoLastMark } = useBriefGuidedMarks(itemId);
  return (
    <div>
      <span data-testid="keys">{[...marks].sort().join(',')}</span>
      <span data-testid="can-undo">{canUndo ? 'yes' : 'no'}</span>
      <button tabIndex={0} type="button" onClick={() => toggleMark('0:1')}>
        toggle
      </button>
      <button tabIndex={0} type="button" onClick={() => undoLastMark()}>
        undo
      </button>
    </div>
  );
}

function ToggleHarness() {
  const [, setGuided] = useBriefGuidedMode();
  const { marks, toggleMark } = useBriefGuidedMarks('toggle-undo');
  return (
    <>
      <button tabIndex={0} type="button" onClick={() => setGuided(true)}>
        enable
      </button>
      <button tabIndex={0} type="button" onClick={() => toggleMark('0:2')}>
        circle
      </button>
      <BriefGuidedToggle itemId="toggle-undo" />
      <span data-testid="count">{marks.size}</span>
    </>
  );
}

describe('briefGuidedPrefs undo', () => {
  it('undoes the last learner toggle without wiping other marks', () => {
    render(<MarksProbe itemId="undo-demo" />);
    expect(screen.getByTestId('can-undo').textContent).toBe('no');

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(screen.getByTestId('keys').textContent).toBe('0:1');
    expect(screen.getByTestId('can-undo').textContent).toBe('yes');

    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(screen.getByTestId('keys').textContent).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'undo' }));
    expect(screen.getByTestId('keys').textContent).toBe('0:1');

    fireEvent.click(screen.getByRole('button', { name: 'undo' }));
    expect(screen.getByTestId('keys').textContent).toBe('');
    expect(screen.getByTestId('can-undo').textContent).toBe('no');
  });

  it('drops the departed account marks and undo history after sign-out cleanup', () => {
    render(<MarksProbe itemId="signed-out" />);
    fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    expect(screen.getByTestId('keys').textContent).toBe('0:1');

    act(() => {
      localStorage.clear();
      announceAccountStateCleared();
    });
    expect(screen.getByTestId('keys').textContent).toBe('');
    expect(screen.getByTestId('can-undo').textContent).toBe('no');
  });

  it('shows an Undo control beside Clear after a learner edit', () => {
    const runtime = createAppRuntime();
    render(
      <RuntimeProvider runtime={runtime}>
        <ToggleHarness />
      </RuntimeProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'enable' }));
    expect(screen.queryByRole('button', { name: 'Undo last circle' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'circle' }));
    expect(screen.getByRole('button', { name: 'Undo last circle' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Undo last circle' }));
    expect(screen.getByTestId('count').textContent).toBe('0');
    expect(screen.queryByRole('button', { name: 'Undo last circle' })).toBeNull();
  });

  it('keeps saved marks while bounding undo history across visited items', () => {
    const { rerender } = render(<MarksProbe itemId="item-0" />);
    for (let index = 0; index <= 64; index += 1) {
      rerender(<MarksProbe itemId={`item-${index}`} />);
      fireEvent.click(screen.getByRole('button', { name: 'toggle' }));
    }

    rerender(<MarksProbe itemId="item-0" />);
    expect(screen.getByTestId('keys').textContent).toBe('0:1');
    expect(screen.getByTestId('can-undo').textContent).toBe('no');

    rerender(<MarksProbe itemId="item-64" />);
    expect(screen.getByTestId('can-undo').textContent).toBe('yes');
  });

  it('re-seeds when brief points change before a manual learner edit, then preserves learner edits', () => {
    function SeedProbe({ seeds }: { seeds: string[] }) {
      const { marks, seedMarks, toggleMark } = useBriefGuidedMarks('seed-refresh');
      return (
        <div>
          <span data-testid="keys">{[...marks].sort().join(',')}</span>
          <button tabIndex={0} type="button" onClick={() => seedMarks(seeds)}>
            seed
          </button>
          <button tabIndex={0} type="button" onClick={() => toggleMark('0:9')}>
            edit
          </button>
        </div>
      );
    }

    const { rerender } = render(<SeedProbe seeds={['0:1', '0:4']} />);
    fireEvent.click(screen.getByRole('button', { name: 'seed' }));
    expect(screen.getByTestId('keys').textContent).toBe('0:1,0:4');

    rerender(<SeedProbe seeds={['0:2', '2:5']} />);
    fireEvent.click(screen.getByRole('button', { name: 'seed' }));
    expect(screen.getByTestId('keys').textContent).toBe('0:2,2:5');

    fireEvent.click(screen.getByRole('button', { name: 'edit' }));
    expect(screen.getByTestId('keys').textContent).toBe('0:2,0:9,2:5');

    rerender(<SeedProbe seeds={['0:1']} />);
    fireEvent.click(screen.getByRole('button', { name: 'seed' }));
    expect(screen.getByTestId('keys').textContent).toBe('0:2,0:9,2:5');
  });
});
