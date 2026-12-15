/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { BookMastheadFrame } from './BookMastheadFrame';

describe('BookMastheadFrame', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders left and right leaves', () => {
    const { container } = render(
      <BookMastheadFrame
        className="frame"
        leftClassName="leaf-left"
        rightClassName="leaf-right"
        left={<span>Left</span>}
        right={<span>Right</span>}
      />,
    );

    expect(container.querySelector('.leaf-left')?.textContent).toBe('Left');
    expect(container.querySelector('.leaf-right')?.textContent).toBe('Right');
    expect(container.querySelectorAll('.frame > *')).toHaveLength(2);
  });

  it('inserts an optional center seam between the leaves', () => {
    const { container } = render(
      <BookMastheadFrame
        className="frame"
        leftClassName="leaf-left"
        centerClassName="seam"
        rightClassName="leaf-right"
        left={<span>Left</span>}
        center={<span>Center</span>}
        right={<span>Right</span>}
      />,
    );

    const children = [...container.querySelectorAll('.frame > *')];
    expect(children).toHaveLength(3);
    expect(children[0]?.classList.contains('leaf-left')).toBe(true);
    expect(children[1]?.classList.contains('seam')).toBe(true);
    expect(children[2]?.classList.contains('leaf-right')).toBe(true);
    expect(screen.getByText('Center')).toBeTruthy();
  });
});
