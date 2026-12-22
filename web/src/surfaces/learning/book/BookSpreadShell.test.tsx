// @vitest-environment happy-dom

import { createRef } from 'react';
import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BOOK_TYPE_SCALE, BookSpreadShell } from '@/surfaces/learning/book';

describe('BookSpreadShell', () => {
  it('renders gutter, fiber, and theme/type data attributes', () => {
    const { container } = render(
      <BookSpreadShell theme="paper" typeSize={2} surface="lesson" ariaLabel="Lesson book">
        <p>Inside the book</p>
      </BookSpreadShell>,
    );

    expect(container.querySelector('.overview-book-shell')).toBeTruthy();
    expect(container.querySelector('.overview-book-shell')?.getAttribute('role')).toBe('region');
    expect(container.querySelector('.overview-book-shell')?.getAttribute('aria-label')).toBe(
      'Lesson book',
    );
    expect(container.querySelector('.overview-book-shell')?.getAttribute('data-book-layout')).toBe(
      'spread',
    );
    expect(container.querySelector('.overview-book-shell')?.getAttribute('data-book-surface')).toBe(
      'lesson',
    );
    const spread = container.querySelector('.overview-book-spread');
    expect(spread).toBeTruthy();
    expect(spread?.getAttribute('data-book-theme')).toBe('paper');
    expect(spread?.getAttribute('data-book-type')).toBe('2');
    expect(
      (container.querySelector('.overview-book-shell') as HTMLElement).style.getPropertyValue(
        '--book-type-scale',
      ),
    ).toBe('0.96');
    expect((spread as HTMLElement).style.getPropertyValue('--book-type-scale')).toBe('0.96');
    expect(
      container.querySelector('.overview-book-spread__gutter')?.getAttribute('aria-hidden'),
    ).toBe('true');
    expect(
      container.querySelector('.overview-book-spread__fiber')?.getAttribute('aria-hidden'),
    ).toBe('true');
    expect(container.textContent).toContain('Inside the book');
  });

  it.each(BOOK_TYPE_SCALE.map((scale, typeSize) => ({ scale, typeSize })))(
    'maps type-size step $typeSize to scale $scale',
    ({ scale, typeSize }) => {
      const { container } = render(
        <BookSpreadShell theme="white" typeSize={typeSize}>
          <span>x</span>
        </BookSpreadShell>,
      );
      const spread = container.querySelector('.overview-book-spread') as HTMLElement;
      expect(spread.style.getPropertyValue('--book-type-scale')).toBe(String(scale));
    },
  );

  it('forwards pagesRef to the pages element', () => {
    const pagesRef = createRef<HTMLDivElement>();
    const { container } = render(
      <BookSpreadShell
        theme="night"
        typeSize={0}
        pagesRef={pagesRef}
        className="custom-shell"
        spreadClassName="custom-spread"
        pagesClassName="custom-pages"
      >
        <span>x</span>
      </BookSpreadShell>,
    );
    expect(pagesRef.current).toBeTruthy();
    expect(pagesRef.current?.classList.contains('overview-book-spread__pages')).toBe(true);
    expect(container.querySelector('.custom-shell')).toBeTruthy();
    expect(container.querySelector('.custom-spread')).toBeTruthy();
    expect(container.querySelector('.custom-pages')).toBeTruthy();
  });

  it('renders foot chrome on the sheet, outside the captured pages', () => {
    const { container } = render(
      <BookSpreadShell theme="paper" typeSize={2} after={<nav aria-label="Pager" />}>
        <span>x</span>
      </BookSpreadShell>,
    );
    const foot = container.querySelector('.overview-book-spread__after');
    expect(foot?.querySelector('nav')).toBeTruthy();
    expect(foot?.parentElement).toBe(container.querySelector('.overview-book-spread'));
    expect(foot?.previousElementSibling).toBe(
      container.querySelector('.overview-book-spread__pages'),
    );
  });

  it('renders desk chrome above the spread', () => {
    const { container } = render(
      <BookSpreadShell
        theme="paper"
        typeSize={2}
        before={<nav className="rail-probe">Desk trail</nav>}
      >
        <p>Inside the book</p>
      </BookSpreadShell>,
    );

    const rail = container.querySelector('.overview-book-shell__before');
    const spread = container.querySelector('.overview-book-spread');
    const shell = container.querySelector('.overview-book-shell') as HTMLElement | null;
    expect(rail).toBeTruthy();
    expect(rail?.textContent).toBe('Desk trail');
    expect(rail?.nextElementSibling).toBe(spread);
    expect(spread?.contains(rail as Node)).toBe(false);
    expect(shell?.style.getPropertyValue('--book-type-scale')).toBe('0.96');
    expect(rail?.parentElement).toBe(shell);
  });

  it('supports a surface-specific type scale multiplier', () => {
    const { container } = render(
      <BookSpreadShell theme="paper" typeSize={2} typeScaleMultiplier={0.94}>
        <span>x</span>
      </BookSpreadShell>,
    );
    const spread = container.querySelector('.overview-book-spread') as HTMLElement;
    expect(spread.style.getPropertyValue('--book-type-scale')).toBe(String(0.96 * 0.94));
  });

  it('supports single-page layout mode and breadcrumbs', () => {
    const { container } = render(
      <BookSpreadShell
        theme="paper"
        typeSize={2}
        layout="single"
        breadcrumb={<span>Chapter 1: Two Pointers</span>}
      >
        <p>Single page content</p>
      </BookSpreadShell>,
    );
    const shell = container.querySelector('.overview-book-shell');
    expect(shell?.getAttribute('data-book-layout')).toBe('single');
    const breadcrumb = container.querySelector('.overview-book-shell__breadcrumb');
    expect(breadcrumb).toBeTruthy();
    expect(breadcrumb?.textContent).toContain('Chapter 1: Two Pointers');
  });
});
