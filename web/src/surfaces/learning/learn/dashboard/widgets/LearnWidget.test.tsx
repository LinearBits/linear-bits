// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LearnWidget } from './LearnWidget';

describe('LearnWidget', () => {
  it('names the region with a real heading element', () => {
    render(
      <LearnWidget id="reviews" title="Reviews" stat="3 due">
        <p>body</p>
      </LearnWidget>,
    );

    const heading = screen.getByRole('heading', { level: 2, name: 'Reviews' });
    expect(heading.tagName).toBe('H2');
    expect(screen.getByRole('region', { name: 'Reviews' })).toBeTruthy();
    expect(screen.getByText('3 due')).toBeTruthy();
  });

  it('exposes no heading at all when headingHidden is set', () => {
    render(
      <LearnWidget id="reviews" title="Reviews" headingHidden>
        <p>upsell</p>
      </LearnWidget>,
    );

    expect(screen.queryByRole('heading')).toBeNull();
    // The region keeps its name so the section is still findable.
    expect(screen.getByRole('region', { name: 'Reviews' })).toBeTruthy();
  });

  it('emits both privacy attributes from one prop', () => {
    render(
      <LearnWidget id="notes" title="Your notes" sensitive>
        <p>private</p>
      </LearnWidget>,
    );

    const region = screen.getByRole('region', { name: 'Your notes' });
    expect(region.classList.contains('ph-no-capture')).toBe(true);
    expect(region.getAttribute('data-analytics-sensitive')).toBe('true');
  });

  it('renders the teaching line exactly once and nothing else', () => {
    const { container } = render(
      <LearnWidget id="saved" title="Saved problems" teach="Hit Save on any problem." />,
    );

    expect(screen.getAllByText('Hit Save on any problem.')).toHaveLength(1);
    // No body wrapper when there are no children — an empty widget stays flat.
    expect(container.querySelector('.lw__body')).toBeNull();
  });

  it('renders one section with the placement hook and no extra wrapper', () => {
    const { container } = render(
      <LearnWidget id="weak" title="Weak spots">
        <p>x</p>
      </LearnWidget>,
    );

    const root = container.firstElementChild!;
    expect(container.children).toHaveLength(1);
    expect(root.tagName).toBe('SECTION');
    expect(root.classList.contains('lw')).toBe(true);
    expect(root.classList.contains('lw--weak')).toBe(true);
  });

  it('takes focus programmatically without joining the tab order', () => {
    render(
      <LearnWidget id="mistakes" title="Fix your mistakes" domId="learn-fix" focusable>
        <p>x</p>
      </LearnWidget>,
    );

    const region = screen.getByRole('region', { name: 'Fix your mistakes' });
    expect(region.getAttribute('id')).toBe('learn-fix');
    // -1, not 0: a scroll target must be focusable by script, never by Tab.
    expect(region.getAttribute('tabindex')).toBe('-1');
    region.focus();
    expect(document.activeElement).toBe(region);
  });

  it('carries placement data attributes through to the root', () => {
    render(
      <LearnWidget id="certs" title="Certificates" dataAttrs={{ 'data-diploma': 'true' }}>
        <p>x</p>
      </LearnWidget>,
    );

    expect(screen.getByRole('region', { name: 'Certificates' }).getAttribute('data-diploma')).toBe(
      'true',
    );
  });

  it('folds and expands the widget body persistently', () => {
    localStorage.removeItem('lb:lw-fold:reviews');
    const first = render(
      <LearnWidget id="reviews" title="Reviews" teach="Keep reviewing.">
        <p>Widget content</p>
      </LearnWidget>,
    );
    expect(screen.getByText('Widget content')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Collapse Reviews' }));
    expect(screen.queryByText('Widget content')).toBeNull();
    expect(screen.queryByText('Keep reviewing.')).toBeNull();
    expect(localStorage.getItem('lb:lw-fold:reviews')).toBe('1');

    first.unmount();
    cleanup();
    render(
      <LearnWidget id="reviews" title="Reviews" teach="Keep reviewing.">
        <p>Widget content</p>
      </LearnWidget>,
    );
    expect(screen.queryByText('Widget content')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Expand Reviews' }));
    expect(screen.getByText('Widget content')).toBeTruthy();
    localStorage.removeItem('lb:lw-fold:reviews');
  });
});
