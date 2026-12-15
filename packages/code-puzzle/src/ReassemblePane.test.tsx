/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CodePiece } from './code/index';
import { ReassemblePane } from './ReassemblePane';

const PIECES: CodePiece[] = [
  { id: 'a', code: 'first', role: 'body' },
  { id: 'b', code: 'second', role: 'body' },
  { id: 'c', code: 'third', role: 'body' },
];

// Tray order [b, a, c] with expected next 'a', so block 1 is a wrong choice.
function renderPane(onProgress?: (p: string[], t: string[], m: number) => void) {
  return render(
    <ReassemblePane
      pieces={PIECES}
      initialTrayIds={['b', 'a', 'c']}
      onComplete={() => {}}
      {...(onProgress ? { onProgress } : {})}
    />,
  );
}

describe('ReassemblePane columns', () => {
  it('puts the solution and the tray side by side with their own heads', () => {
    const { container } = render(<ReassemblePane pieces={PIECES} columns onComplete={() => {}} />);

    expect(container.querySelector('.reassemble-body--columns')).toBeTruthy();
    expect(container.querySelector('.reassemble-col-head')?.textContent).toBe('Solution');
    expect(container.querySelectorAll('.reassemble-col-head')[1]?.textContent).toBe('Tray');
    expect(container.querySelectorAll('[role="option"]')).toHaveLength(PIECES.length);
  });
});

describe('ReassemblePane keyboard placement', () => {
  it('charges exactly one mistake for a single Enter on a wrong block', () => {
    const onProgress = vi.fn();
    const { container } = renderPane(onProgress);
    const options = container.querySelectorAll<HTMLElement>('[role="option"]');
    const wrong = options[0]!;

    act(() => wrong.focus());
    expect(wrong.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(wrong, { key: 'Enter', bubbles: true });

    expect(container.querySelector('.mistakes-pill')?.textContent).toBe('1 err');
    expect(onProgress.mock.calls.at(-1)?.[2]).toBe(1);
  });

  it('still places on Enter and on Space', () => {
    const { container } = renderPane();
    const options = container.querySelectorAll<HTMLElement>('[role="option"]');

    act(() => options[1]!.focus());
    fireEvent.keyDown(options[1]!, { key: 'Enter', bubbles: true });
    expect(container.querySelector('.progress-count')?.textContent).toBe('1/3');

    const next = container.querySelectorAll<HTMLElement>('[role="option"]')[0]!;
    act(() => next.focus());
    fireEvent.keyDown(next, { key: ' ', bubbles: true });
    expect(container.querySelector('.progress-count')?.textContent).toBe('2/3');
    expect(container.querySelector('.mistakes-pill')?.textContent).toBe('0 err');
  });

  it('gives each tray block exactly one tab stop, on the role=option element', () => {
    const { container } = renderPane();
    const tray = container.querySelector('.tray')!;
    const stops = Array.from(
      tray.querySelectorAll<HTMLElement>('[tabindex]:not([tabindex="-1"]), button:not([disabled])'),
    );

    expect(stops).toHaveLength(PIECES.length);
    expect(stops.every((el) => el.getAttribute('role') === 'option')).toBe(true);
  });

  it('lets Enter on a toolbar button act on the button, not place the selected block', () => {
    const { container } = renderPane();
    const wrong = container.querySelectorAll<HTMLElement>('[role="option"]')[0]!;
    act(() => wrong.focus());
    const button = container.querySelector<HTMLButtonElement>('button')!;
    act(() => button.focus());

    fireEvent.keyDown(button, { key: 'Enter', bubbles: true });

    expect(container.querySelector('.mistakes-pill')?.textContent).toBe('0 err');
    expect(container.querySelector('.progress-count')?.textContent).toBe('0/3');
  });
});

describe('ReassemblePane mobile pointer', () => {
  it('does not place a block when the touch is cancelled', () => {
    const onProgress = vi.fn();
    const { container } = render(
      <ReassemblePane
        pieces={PIECES}
        initialTrayIds={['b', 'a', 'c']}
        onComplete={() => {}}
        onProgress={onProgress}
        variant="mobile"
      />,
    );
    const wrong = container.querySelectorAll<HTMLElement>('[role="option"]')[0]!;
    fireEvent.pointerDown(wrong, { pointerId: 1, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerCancel(wrong, { pointerId: 1, clientX: 10, clientY: 10 });

    expect(container.querySelector('.mistakes-pill')?.textContent).toBe('0 err');
    expect(container.querySelector('.progress-count')?.textContent).toBe('0/3');
  });
});
