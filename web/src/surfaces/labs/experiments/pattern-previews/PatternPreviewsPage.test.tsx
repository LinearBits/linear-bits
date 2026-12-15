/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { PATTERN_PREVIEW_CANVAS_IDS, PATTERN_PREVIEWS } from './patternPreviewData';
import { PatternPreviewScene } from './PatternPreviewScene';
import { PatternPreviewsPage } from './PatternPreviewsPage';

describe('PatternPreviewsPage', () => {
  it('renders the hub with every pattern canvas card', () => {
    window.history.replaceState({}, '', '/experiments/pattern-previews');
    render(<PatternPreviewsPage onBack={() => undefined} />);

    expect(screen.getByTestId('pattern-previews-hub')).toBeTruthy();
    for (const preview of PATTERN_PREVIEWS) {
      expect(screen.getByRole('heading', { name: preview.title, level: 2 })).toBeTruthy();
      expect(document.querySelector(`[data-pattern-preview="${preview.id}"]`)).toBeTruthy();
    }
  });

  it('opens a canvas route and mounts that scene on the stage', () => {
    window.history.replaceState({}, '', '/experiments/pattern-previews');
    render(<PatternPreviewsPage onBack={() => undefined} />);

    fireEvent.click(screen.getByRole('button', { name: /nested-echo[\s\S]*Nested Echo/i }));
    expect(window.location.pathname).toBe('/experiments/pattern-previews/nested-echo');
    expect(screen.getByTestId('pattern-previews-stage')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Nested Echo', level: 2 })).toBeTruthy();
    expect(document.querySelector('[data-pattern-preview="nested-echo"]')).toBeTruthy();
  });

  it('keeps the active canvas when the URL changes via history', () => {
    window.history.replaceState({}, '', '/experiments/pattern-previews/orbit-lock');
    render(<PatternPreviewsPage onBack={() => undefined} />);
    expect(document.querySelector('[data-pattern-preview="orbit-lock"]')).toBeTruthy();

    act(() => {
      window.history.pushState({}, '', '/experiments/pattern-previews/grid-spotlight');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(document.querySelector('[data-pattern-preview="grid-spotlight"]')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Grid Spotlight', level: 2 })).toBeTruthy();
  });

  it('leaves another lab route alone while it is still mounted', () => {
    window.history.replaceState({}, '', '/experiments/pattern-previews/orbit-lock');
    render(<PatternPreviewsPage onBack={() => undefined} />);

    act(() => {
      window.history.pushState({}, '', '/experiments/memorize-dp/card/lis');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(window.location.pathname).toBe('/experiments/memorize-dp/card/lis');
  });
});

describe('PatternPreviewScene', () => {
  it('mounts a labeled scene for every canvas id', () => {
    for (const id of PATTERN_PREVIEW_CANVAS_IDS) {
      const { unmount } = render(<PatternPreviewScene kind={id} />);
      const node = document.querySelector(`[data-pattern-preview="${id}"]`);
      expect(node).toBeTruthy();
      expect(node?.getAttribute('aria-label')).toBeTruthy();
      unmount();
    }
  });
});
