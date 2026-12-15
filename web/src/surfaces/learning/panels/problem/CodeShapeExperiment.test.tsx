/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup } from '@testing-library/react';
import { CodeShapeExperiment } from './CodeShapeExperiment';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SOURCE = `def two_sum(nums, target):
    for index, value in enumerate(nums):
        if target - value in nums:
            return [index, nums.index(target - value)]
    return []`;

const NESTED_SOURCE = `def first_positive(rows):
    for row in rows:
        for value in row:
            if value > 0:
                return value
    return 0`;

describe('CodeShapeExperiment', () => {
  it('opens an accessible 3D code-shape scene from the snippet header', () => {
    render(<CodeShapeExperiment code={SOURCE} language="python" />);

    const trigger = screen.getByRole('button', { name: 'Visualize code in 3D' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: 'Step inside your code' });
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByText('4 landmarks')).toBeTruthy();
    expect(dialog.querySelectorAll('[data-code-shape-kind="loop"]')).toHaveLength(1);
    expect(dialog.querySelectorAll('[data-code-shape-kind="condition"]')).toHaveLength(1);
    expect(dialog.querySelectorAll('[data-code-shape-kind="return"]')).toHaveLength(2);
    expect(within(dialog).getByText('3D depth map')).toBeTruthy();
    expect(within(dialog).getByText('One inward loop')).toBeTruthy();
    expect(dialog.querySelector('.code-shape-stage__scene')).toBeTruthy();
    expect(
      within(dialog).getByRole('img', {
        name: /Three-dimensional code structure where deeper wells are nested loops/,
      }),
    ).toBeTruthy();
    expect(
      Array.from(dialog.querySelectorAll('[data-code-shape-depth]')).map((node) =>
        node.getAttribute('data-code-shape-depth'),
      ),
    ).toEqual(['1', '1', '1', '1']);
    expect(within(dialog).getByRole('button', { name: 'Previous landmark' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Next landmark' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Walk structure' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: /Gate.*L3/ }));
    expect(within(dialog).getByText('Gate · line 3 · depth 1')).toBeTruthy();
    expect(within(dialog).getAllByText('if target - value in nums:')).toHaveLength(2);
  });

  it('exposes nested scene depth in geometry and landmark semantics', () => {
    render(<CodeShapeExperiment code={NESTED_SOURCE} language="python" />);
    fireEvent.click(screen.getByRole('button', { name: 'Visualize code in 3D' }));

    const dialog = screen.getByRole('dialog', { name: 'Step inside your code' });
    expect(within(dialog).getByText('2 nested levels')).toBeTruthy();
    expect(
      Array.from(dialog.querySelectorAll('[data-code-shape-kind="loop"]')).map((node) =>
        node.getAttribute('data-code-shape-depth'),
      ),
    ).toEqual(['1', '2']);
    expect(
      Array.from(dialog.querySelectorAll('[data-code-shape-kind="condition"]')).map((node) =>
        node.getAttribute('data-code-shape-depth'),
      ),
    ).toEqual(['2']);
    expect(
      Array.from(dialog.querySelectorAll('[data-code-shape-kind="return"]')).map((node) =>
        node.getAttribute('data-code-shape-depth'),
      ),
    ).toEqual(['2', '1']);
    expect(
      within(dialog).getByRole('button', {
        name: /Orbit.*L3.*Depth 2.*nested inside a loop/,
      }),
    ).toBeTruthy();
  });

  it('walks landmarks in either direction and wraps at the ends', () => {
    render(<CodeShapeExperiment code={SOURCE} language="python" />);
    fireEvent.click(screen.getByRole('button', { name: 'Visualize code in 3D' }));

    const dialog = screen.getByRole('dialog');
    const previous = within(dialog).getByRole('button', { name: 'Previous landmark' });
    const next = within(dialog).getByRole('button', { name: 'Next landmark' });
    expect(within(dialog).getByRole('status', { name: 'Landmark 1 of 4' })).toBeTruthy();

    fireEvent.click(next);
    expect(within(dialog).getByRole('status', { name: 'Landmark 2 of 4' })).toBeTruthy();
    expect(within(dialog).getByText('Gate · line 3 · depth 1')).toBeTruthy();

    fireEvent.click(previous);
    expect(within(dialog).getByRole('status', { name: 'Landmark 1 of 4' })).toBeTruthy();
    fireEvent.click(previous);
    expect(within(dialog).getByRole('status', { name: 'Landmark 4 of 4' })).toBeTruthy();
    expect(within(dialog).getByText('Exit · line 5 · depth 1')).toBeTruthy();
  });

  it('uses a straight route without drawing a phantom loop spiral', () => {
    const straightSource = `def classify(value):
    if value > 0:
        return value
    return 0`;
    render(<CodeShapeExperiment code={straightSource} language="python" />);
    fireEvent.click(screen.getByRole('button', { name: 'Visualize code in 3D' }));

    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('A straight path')).toBeTruthy();
    expect(dialog.querySelector('.code-shape-stage__scene')).toBeTruthy();
    expect(dialog.querySelectorAll('.code-shape-spiral')).toHaveLength(0);
    expect(dialog.querySelectorAll('.code-shape-linear-route')).toHaveLength(1);
    expect(dialog.querySelectorAll('[data-code-shape-kind="loop"]')).toHaveLength(0);
  });

  it('steps instead of autoplaying when reduced motion is requested', () => {
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)',
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    );
    render(<CodeShapeExperiment code={SOURCE} language="python" />);
    fireEvent.click(screen.getByRole('button', { name: 'Visualize code in 3D' }));

    const dialog = screen.getByRole('dialog');
    const step = within(dialog).getByRole('button', { name: 'Step structure' });
    expect(within(dialog).getByRole('status', { name: 'Landmark 1 of 4' })).toBeTruthy();
    fireEvent.click(step);
    expect(within(dialog).getByRole('status', { name: 'Landmark 2 of 4' })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Pause walk' })).toBeNull();
  });

  it('stops an active walk when reduced motion turns on', () => {
    const query = '(prefers-reduced-motion: reduce)';
    let matches = false;
    let changeListener: ((event: MediaQueryListEvent) => void) | undefined;
    const mediaQueryList = {
      get matches() {
        return matches;
      },
      media: query,
      onchange: null,
      addEventListener: vi.fn((_type: string, listener: (event: MediaQueryListEvent) => void) => {
        changeListener = listener;
      }),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    } as unknown as MediaQueryList;
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mediaQueryList),
    );

    render(<CodeShapeExperiment code={SOURCE} language="python" />);
    fireEvent.click(screen.getByRole('button', { name: 'Visualize code in 3D' }));

    const dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Walk structure' }));
    expect(dialog.getAttribute('data-playing')).toBe('true');

    act(() => {
      matches = true;
      changeListener?.({ matches: true, media: query } as MediaQueryListEvent);
    });

    expect(dialog.getAttribute('data-playing')).toBe('false');
    expect(within(dialog).getByRole('button', { name: 'Step structure' })).toBeTruthy();
    expect(dialog.querySelector('.code-shape-stage__caption')?.getAttribute('aria-live')).toBe(
      'polite',
    );
  });

  it('traps focus and dismisses the backdrop without pointer-down click-through', () => {
    render(<CodeShapeExperiment code={SOURCE} language="python" />);

    const trigger = screen.getByRole('button', { name: 'Visualize code in 3D' });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog');
    const closeButton = within(dialog).getByRole('button', { name: 'Close code shape' });
    const dialogButtons = within(dialog).getAllByRole('button');
    const lastButton = dialogButtons[dialogButtons.length - 1]!;
    const backdrop = dialog.parentElement as HTMLElement;
    expect(document.activeElement).toBe(closeButton);

    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(lastButton);
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(closeButton);

    fireEvent.pointerDown(backdrop);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(dialog);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.click(backdrop);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes with Escape and restores focus to the trigger', () => {
    render(<CodeShapeExperiment code={SOURCE} language="python" />);

    const trigger = screen.getByRole('button', { name: 'Visualize code in 3D' });
    trigger.focus();
    fireEvent.click(trigger);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.click(screen.getByRole('button', { name: 'Walk structure' }));
    expect(screen.getByRole('button', { name: 'Pause walk' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(trigger);
    fireEvent.click(trigger);
    expect(screen.getByRole('button', { name: 'Walk structure' })).toBeTruthy();
  });
});
