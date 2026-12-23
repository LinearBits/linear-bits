/**
 * @vitest-environment happy-dom
 */
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
const content = vi.hoisted(() => ({ value: { active: 0, reference: 'a = 1' } as object | null }));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContentOptional: () => content.value,
}));

import { AssembleModeProvider, useAssembleMode } from './assembleModeContext';

function Probe() {
  const { mode, setMode, solved, markSolved } = useAssembleMode();
  return (
    <div>
      <span data-testid="mode">{mode}</span>
      <span data-testid="solved">{solved ? 'yes' : 'no'}</span>
      <button tabIndex={0} type="button" onClick={markSolved}>
        solve
      </button>
      <button tabIndex={0} type="button" onClick={() => setMode('blanks')}>
        blanks
      </button>
      <button tabIndex={0} type="button" onClick={() => setMode('blocks')}>
        blocks
      </button>
    </div>
  );
}

describe('AssembleModeProvider', () => {
  it('resets solved when assemble mode switches', () => {
    render(
      <AssembleModeProvider>
        <Probe />
      </AssembleModeProvider>,
    );

    expect(screen.getByTestId('solved').textContent).toBe('no');
    act(() => {
      screen.getByText('solve').click();
    });
    expect(screen.getByTestId('solved').textContent).toBe('yes');

    act(() => {
      screen.getByText('blanks').click();
    });
    expect(screen.getByTestId('mode').textContent).toBe('blanks');
    expect(screen.getByTestId('solved').textContent).toBe('no');
  });

  it('resets solved when the solution method changes under the same drill', () => {
    content.value = { active: 0, reference: 'a = 1' };
    const view = render(
      <AssembleModeProvider>
        <Probe />
      </AssembleModeProvider>,
    );
    act(() => {
      screen.getByText('solve').click();
    });
    expect(screen.getByTestId('solved').textContent).toBe('yes');

    content.value = { active: 1, reference: 'b = 2' };
    view.rerender(
      <AssembleModeProvider>
        <Probe />
      </AssembleModeProvider>,
    );
    expect(screen.getByTestId('solved').textContent).toBe('no');
  });
});
