/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { resetBookAppearancePrefsForTests } from '@/store/user-prefs/bookAppearancePrefs';
import { resetBriefGuidedPrefsForTests } from '@/store/user-prefs/briefGuidedPrefs';
import {
  clearPendingCanvasAddition,
  peekPendingCanvasAddition,
} from '@/store/canvas/pendingProblemDrop';
import { ProblemBookCrumbBar } from './ProblemBookCrumbBar';

const mocks = vi.hoisted(() => ({
  segments: [] as Array<{
    kind: 'track' | 'category' | 'topic';
    label: string;
    trackId?: string;
    categoryId?: string;
  }>,
  enterBrowse: vi.fn(),
  enterCanvas: vi.fn(),
}));

const flagsOff = vi.hoisted(() => new Set<string>());
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>();
  return { ...actual, useFeatureFlag: (key: string) => !flagsOff.has(key) };
});

vi.mock('@/content/browse', () => ({
  catalogSegmentsForItem: () => mocks.segments,
  catalogTrailForItem: () => mocks.segments.map((segment) => segment.label),
  browseBreadcrumbForItem: () => ({}),
}));

vi.mock('@/content/catalogStore', () => ({
  useLiveCatalog: () => ({}),
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    enterBrowse: mocks.enterBrowse,
  }),
  useOptionalWorkspaceNavigation: () => ({
    enterCanvas: mocks.enterCanvas,
  }),
}));

describe('ProblemBookCrumbBar', () => {
  afterEach(() => {
    cleanup();
    mocks.enterBrowse.mockReset();
    mocks.enterCanvas.mockReset();
    mocks.segments = [];
    localStorage.clear();
    resetBookAppearancePrefsForTests();
    resetBriefGuidedPrefsForTests();
    flagsOff.clear();
  });

  it('drops the Canvas menu while study canvases are switched off', () => {
    const on = render(<ProblemBookCrumbBar itemId="two-sum" />);
    expect(screen.getByRole('group', { name: 'Study canvas' })).toBeTruthy();
    on.unmount();

    flagsOff.add('study_canvas');
    const { container } = render(<ProblemBookCrumbBar itemId="two-sum" />);
    expect(screen.queryByRole('group', { name: 'Study canvas' })).toBeNull();
    expect(container.querySelector('.overview-book-crumb-bar__canvas')).toBeNull();
    expect(screen.getByRole('button', { name: /^Book appearance/ })).toBeTruthy();
  });

  it('drops Scratch while scratch pads are switched off', () => {
    flagsOff.add('scratch');
    const { container } = render(<ProblemBookCrumbBar itemId="two-sum" />);
    expect(container.querySelector('.overview-book-crumb-bar__scratch')).toBeNull();
    expect(screen.getByRole('group', { name: 'Study canvas' })).toBeTruthy();
  });

  it('pins Guide and appearance to the right of the catalog trail', () => {
    mocks.segments = [
      { kind: 'track', label: 'Data Structures', trackId: 'data-structures' },
      {
        kind: 'category',
        label: 'Hash Maps',
        trackId: 'data-structures',
        categoryId: 'hash-maps',
      },
      { kind: 'topic', label: 'Foundation', trackId: 'data-structures' },
    ];

    const { container } = render(<ProblemBookCrumbBar itemId="two-sum" />);

    const bar = container.querySelector('.overview-book-crumb-bar');
    const crumb = container.querySelector('.overview-book-crumb');
    const tools = container.querySelector('.overview-book-crumb-bar__tools');
    expect(bar).toBeTruthy();
    expect(bar?.classList.contains('nodrag')).toBe(true);
    expect(bar?.classList.contains('nowheel')).toBe(true);
    expect(bar?.classList.contains('nopan')).toBe(true);
    expect(crumb).toBeTruthy();
    expect(tools).toBeTruthy();
    expect(bar?.firstElementChild).toBe(crumb);
    expect(bar?.lastElementChild).toBe(tools);
    const workspaces = tools?.querySelector('.overview-book-crumb-bar__workspaces');
    const scratch = tools?.querySelector('.overview-book-crumb-bar__scratch');
    const canvas = tools?.querySelector('.overview-book-crumb-bar__canvas');
    const guide = tools?.querySelector('.overview-book-crumb-bar__guide');
    const appearance = tools?.querySelector('.overview-book-crumb-bar__appearance');
    expect(scratch).toBeTruthy();
    expect(canvas).toBeTruthy();
    expect(guide).toBeTruthy();
    expect(appearance).toBeTruthy();
    // Scratch then Canvas lead the tools as one workspace group, ahead of Guide.
    expect(tools?.firstElementChild).toBe(workspaces);
    expect(Array.from(workspaces?.children ?? [])).toEqual([scratch, canvas]);
    expect(
      (canvas?.compareDocumentPosition(guide!) ?? 0) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(scratch?.textContent).toBe('Scratch');
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Book appearance/ })).toBeTruthy();
  });

  it('places the center slot between the catalog trail and the tools', () => {
    mocks.segments = [{ kind: 'track', label: 'Data Structures', trackId: 'data-structures' }];

    const { container } = render(
      <ProblemBookCrumbBar
        itemId="two-sum"
        center={<nav aria-label="Problem pagination">2 of 14</nav>}
      />,
    );

    const bar = container.querySelector('.overview-book-crumb-bar');
    const center = container.querySelector('.overview-book-crumb-bar__center');
    expect(center?.contains(screen.getByRole('navigation', { name: 'Problem pagination' }))).toBe(
      true,
    );
    expect(bar?.children[0]).toBe(container.querySelector('.overview-book-crumb'));
    expect(bar?.children[1]).toBe(center);
    expect(bar?.children[2]).toBe(container.querySelector('.overview-book-crumb-bar__tools'));
  });

  it('omits the center slot when none is given', () => {
    const { container } = render(<ProblemBookCrumbBar itemId="two-sum" />);
    expect(container.querySelector('.overview-book-crumb-bar__center')).toBeNull();
  });

  it('keeps Guide and appearance when the catalog trail is empty', () => {
    const { container } = render(<ProblemBookCrumbBar itemId="missing" />);

    expect(container.querySelector('.overview-book-crumb')).toBeNull();
    expect(container.querySelector('.overview-book-crumb-bar__tools')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Clear' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Book appearance/ })).toBeTruthy();
  });

  it('opens the learner’s study canvas for this problem from the Canvas face', () => {
    render(<ProblemBookCrumbBar itemId="prep-math-add-binary" />);
    const face = screen.getByRole('link', { name: 'Open your study canvas' });
    expect(face.getAttribute('href')).toBe('/interview?view=ideas&canvas=prep-math-add-binary');
    clearPendingCanvasAddition();
    fireEvent.click(face);
    expect(mocks.enterCanvas).toHaveBeenCalledWith({
      view: 'ideas',
      canvas: 'prep-math-add-binary',
    });
    // The canvas is the problem's own: nothing is queued for the collaboration board.
    expect(peekPendingCanvasAddition()).toBeNull();
  });

  it('opens the Canvas menu from the chevron with a new-tab entry', () => {
    render(<ProblemBookCrumbBar itemId="prep-math-add-binary" />);
    fireEvent.click(screen.getByRole('button', { name: 'Canvas options' }));
    const newTab = screen.getByRole('menuitem', { name: /Open in a new tab/i });
    expect(newTab.getAttribute('href')).toBe('/interview?view=ideas&canvas=prep-math-add-binary');
    expect(newTab.getAttribute('target')).toBe('_blank');
  });

  it('starts on as Clear and toggles to Guide when cleared', () => {
    render(<ProblemBookCrumbBar itemId="two-sum" />);
    const clear = screen.getByRole('button', { name: 'Clear' });
    expect(clear.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(clear);
    expect(screen.getByRole('button', { name: 'Guide' }).getAttribute('aria-pressed')).toBe(
      'false',
    );
  });

  it('opens appearance popover with themes and text size', () => {
    render(<ProblemBookCrumbBar itemId="two-sum" />);
    fireEvent.click(screen.getByRole('button', { name: /^Book appearance/ }));
    expect(screen.getByRole('dialog', { name: 'Book appearance' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Gray' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('meter', { name: 'Text size' }).getAttribute('aria-valuenow')).toBe(
      '3',
    );
    expect(
      screen.getByRole('button', { name: 'Increase text size' }).hasAttribute('disabled'),
    ).toBe(false);
    fireEvent.click(screen.getByRole('radio', { name: 'Night' }));
    expect(screen.getByRole('radio', { name: 'Night' }).getAttribute('aria-checked')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Decrease text size' }));
    expect(screen.getByRole('meter', { name: 'Text size' }).getAttribute('aria-valuenow')).toBe(
      '2',
    );
  });
});
