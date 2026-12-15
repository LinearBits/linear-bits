/**
 * @vitest-environment happy-dom
 */
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PencilRing } from './PencilRing';

describe('PencilRing', () => {
  it('renders a decorative, pointer-neutral double pencil stroke', () => {
    const { container, rerender } = render(<PencilRing active accent="#ffbf69" />);
    const ring = container.querySelector<SVGSVGElement>('[data-memory-pencil-ring]');
    if (!ring) throw new Error('Missing pencil ring');

    expect(ring.getAttribute('aria-hidden')).toBe('true');
    expect(ring.getAttribute('focusable')).toBe('false');
    expect(ring.getAttribute('role')).toBeNull();
    expect(ring.getAttribute('data-active')).toBe('true');
    expect(ring.getAttribute('style')).toContain('--memory-pencil-accent: #ffbf69');
    expect(ring.querySelectorAll('path')).toHaveLength(2);
    expect(
      [...ring.querySelectorAll('path')].every((path) => path.getAttribute('pathLength') === '1'),
    ).toBe(true);

    rerender(<PencilRing active={false} />);
    expect(
      container
        .querySelector<SVGSVGElement>('[data-memory-pencil-ring]')
        ?.getAttribute('data-active'),
    ).toBe('false');
  });
});
