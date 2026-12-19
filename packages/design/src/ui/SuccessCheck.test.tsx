// @vitest-environment happy-dom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SuccessCheck } from './SuccessCheck';

function mockReducedMotion(reduce: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: reduce && query.includes('reduce'),
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('SuccessCheck', () => {
  it('is an image with an accessible name when labelled', () => {
    render(<SuccessCheck label="Saved" animate={false} />);
    const img = screen.getByRole('img', { name: 'Saved' });
    expect(img.getAttribute('aria-hidden')).toBeNull();
    expect(img.className).toContain('text-good');
  });

  it('is decorative without a label and honours tone and size', () => {
    const { container } = render(<SuccessCheck tone="bad" size={32} animate={false} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.getAttribute('aria-hidden')).toBe('true');
    expect(root.getAttribute('role')).toBeNull();
    expect(root.className).toContain('text-bad');
    expect(root.style.width).toBe('32px');
    expect(container.querySelector('svg')?.getAttribute('width')).toBe('32');
  });

  it('draws in via stroke-dashoffset after the next frames when motion is allowed', async () => {
    mockReducedMotion(false);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout'] });
    const { container } = render(<SuccessCheck label="Done" />);
    const root = screen.getByRole('img', { name: 'Done' });
    const check = container.querySelector('[data-part="check"]') as SVGPathElement;
    expect(root.getAttribute('data-state')).toBe('drawing');
    expect(check.getAttribute('stroke-dashoffset')).toBe('1');
    expect(check.getAttribute('class')).toContain('motion-safe:transition-[stroke-dashoffset]');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(root.getAttribute('data-state')).toBe('drawn');
    expect(check.getAttribute('stroke-dashoffset')).toBe('0');
  });

  it('shows the final state immediately under reduced motion', () => {
    mockReducedMotion(true);
    const { container } = render(<SuccessCheck />);
    const circle = container.querySelector('[data-part="circle"]') as SVGCircleElement;
    expect(circle.getAttribute('stroke-dashoffset')).toBe('0');
    expect((container.firstElementChild as HTMLElement).dataset.state).toBe('drawn');
  });
});
