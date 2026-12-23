/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ImageIcon, ListChecksIcon } from 'lucide-react';
import {
  AsideWidgetDeck,
  asideStackMode,
  mergeReorderWithSavedOrder,
  nextActiveAfterHide,
} from './AsideWidgetDeck';
import { __resetAsideWidgetPrefsForTests, __setAsideWidgetPrefsForTests } from './asideWidgetPrefs';
import type { AsideWidget } from './types';

function makeWidget(id: string, title: string, order: number): AsideWidget {
  return {
    id,
    title,
    icon: id.startsWith('remember') ? ListChecksIcon : ImageIcon,
    order,
    description: `${title} preview`,
    body: <div data-testid={`body-${id}`}>{title} body</div>,
    Preview: () => <div data-testid={`preview-${id}`}>{title} preview</div>,
  };
}

const widgets = [
  makeWidget('memory-scene', 'Illustrate', 0),
  makeWidget('remember', 'Remember', 1),
  makeWidget('lowest-bit', 'Lowest set bit', 2),
];

const manyWidgets = [
  ...widgets,
  makeWidget('extra-a', 'Extra A', 3),
  makeWidget('extra-b', 'Extra B', 4),
];

describe('nextActiveAfterHide', () => {
  it('keeps the nearest remaining widget index', () => {
    expect(nextActiveAfterHide(['a', 'b', 'c'], 'b')).toBe('c');
    expect(nextActiveAfterHide(['a', 'b', 'c'], 'c')).toBe('b');
    expect(nextActiveAfterHide(['a', 'b', 'c'], 'a')).toBe('b');
    expect(nextActiveAfterHide(['a'], 'a')).toBeNull();
  });
});

describe('mergeReorderWithSavedOrder', () => {
  it('preserves unavailable saved ids in their existing slots', () => {
    expect(
      mergeReorderWithSavedOrder(
        ['remember', 'illustrate'],
        ['memory-a', 'illustrate', 'remember', 'memory-b'],
      ),
    ).toEqual(['memory-a', 'remember', 'illustrate', 'memory-b']);
  });
});

describe('asideStackMode', () => {
  it('marks the notebook Scene Book + sample-code pair', () => {
    expect(asideStackMode(['memory-scene', 'sample-code'])).toBe('scene-code');
    expect(asideStackMode(['sample-code', 'memory-scene'])).toBe('scene-code');
  });

  it('marks single-widget leaves and mixed stacks separately', () => {
    expect(asideStackMode(['memory-scene'])).toBe('scene');
    expect(asideStackMode(['sample-code'])).toBe('code');
    expect(asideStackMode(['memory-scene', 'sample-code', 'lowest-bit'])).toBe('mixed');
  });
});

describe('AsideWidgetDeck', () => {
  beforeEach(() => {
    __resetAsideWidgetPrefsForTests();
    __setAsideWidgetPrefsForTests({
      order: ['memory-scene', 'remember', 'lowest-bit', 'extra-a', 'extra-b'],
    });
  });

  it('stacks every visible widget in one scrollable column', () => {
    render(<AsideWidgetDeck widgets={widgets} />);

    expect(screen.getByTestId('body-memory-scene')).toBeTruthy();
    expect(screen.getByTestId('body-remember')).toBeTruthy();
    expect(screen.getByTestId('body-lowest-bit')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /next widget/i })).toBeNull();
    expect(screen.queryByText('1/3')).toBeNull();
    expect(document.querySelector('.aside-widget-deck__transport')).toBeNull();
    expect(document.querySelectorAll('.aside-widget-deck__slot--peek')).toHaveLength(0);

    const page = document.querySelector('.aside-widget-deck__page');
    expect(page?.className).toContain('aside-widget-deck__stack');
    expect(page?.getAttribute('data-aside-stack')).toBe('mixed');
    expect(page?.querySelectorAll('.aside-widget-deck__slot')).toHaveLength(3);
  });

  it('tags the Scene Book + sample-code pair for the facing-leaf split', () => {
    render(
      <AsideWidgetDeck
        widgets={[
          makeWidget('memory-scene', 'Scene Book', -40),
          makeWidget('sample-code', 'Solution code', -20),
        ]}
      />,
    );
    expect(
      document.querySelector('.aside-widget-deck__page')?.getAttribute('data-aside-stack'),
    ).toBe('scene-code');
  });

  it('keeps the column scrollable without equal-flex squeeze', () => {
    render(<AsideWidgetDeck widgets={widgets} />);

    const deck = document.querySelector('.aside-widget-deck');
    const page = document.querySelector('.aside-widget-deck__page');
    expect(deck?.className).toContain('overflow-hidden');
    expect(page?.className).toContain('nowheel');

    for (const body of document.querySelectorAll('.aside-widget-deck__body')) {
      expect(body.className).not.toMatch(/overflow-y-auto/);
      expect(body.className).not.toMatch(/\bflex-1\b/);
      expect(body.className).not.toMatch(/\bmin-h-0\b/);
    }
  });

  it('keeps a manage control without the transport pager', () => {
    render(<AsideWidgetDeck widgets={widgets} />);

    expect(screen.getByRole('button', { name: /manage widgets/i })).toBeTruthy();
    expect(screen.queryByLabelText('Problem pagination')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Aside widgets' })).toBeNull();
  });

  it('focuses the widget manager and restores the trigger on Escape', () => {
    render(<AsideWidgetDeck widgets={widgets} />);

    const trigger = screen.getByRole('button', { name: /manage widgets/i });
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: /manage aside widgets/i });
    expect(dialog.contains(document.activeElement)).toBe(true);

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /manage aside widgets/i })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('hides a widget from the column and keeps the remaining ones', () => {
    render(<AsideWidgetDeck widgets={widgets} />);

    fireEvent.click(screen.getByRole('button', { name: /manage widgets/i }));
    const dialog = screen.getByRole('dialog', { name: /manage aside widgets/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /hide remember/i }));

    expect(screen.queryByTestId('body-remember')).toBeNull();
    expect(screen.getByTestId('body-memory-scene')).toBeTruthy();
    expect(screen.getByTestId('body-lowest-bit')).toBeTruthy();
  });

  it('keeps widgets hidden on other problems when hiding one here', () => {
    __setAsideWidgetPrefsForTests({
      order: ['memory-scene', 'remember', 'lowest-bit', 'extra-a', 'extra-b'],
      hidden: ['extra-a'],
    });
    const { unmount } = render(<AsideWidgetDeck widgets={widgets} />);

    fireEvent.click(screen.getByRole('button', { name: /manage widgets/i }));
    const dialog = screen.getByRole('dialog', { name: /manage aside widgets/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /hide remember/i }));
    unmount();

    render(<AsideWidgetDeck widgets={manyWidgets} />);
    expect(screen.queryByTestId('body-extra-a')).toBeNull();
    expect(screen.queryByTestId('body-remember')).toBeNull();
    expect(screen.getByTestId('body-extra-b')).toBeTruthy();
  });

  it('restores a hidden widget from the manage popover', () => {
    render(<AsideWidgetDeck widgets={widgets} />);

    fireEvent.click(screen.getByRole('button', { name: /manage widgets/i }));
    const dialog = screen.getByRole('dialog', { name: /manage aside widgets/i });
    fireEvent.click(within(dialog).getByRole('button', { name: /hide illustrate/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show Illustrate' }));

    expect(screen.getByTestId('body-memory-scene')).toBeTruthy();
  });

  it('reorders the column from saved prefs', () => {
    __setAsideWidgetPrefsForTests({
      order: ['extra-a', 'extra-b', 'memory-scene', 'remember', 'lowest-bit'],
    });
    render(<AsideWidgetDeck widgets={manyWidgets} />);

    const titles = [
      ...document.querySelectorAll('.aside-widget-deck__page .aside-widget-deck__slot'),
    ].map((node) => node.getAttribute('aria-label'));
    expect(titles.slice(0, 3)).toEqual(['Extra A', 'Extra B', 'Illustrate']);
  });

  it('scroll-focuses a selected manage widget', () => {
    render(<AsideWidgetDeck widgets={manyWidgets} />);

    fireEvent.click(screen.getByRole('button', { name: /manage widgets/i }));
    const dialog = screen.getByRole('dialog', { name: /manage aside widgets/i });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Show Extra B preview' }));

    expect(screen.getByTestId('body-extra-b')).toBeTruthy();
  });

  it('docks pinned widgets below the column and never hides them', () => {
    const withPinned = [
      ...widgets,
      { ...makeWidget('memory-personal-cue', 'My memory cue', -10), pinned: true },
    ];
    __setAsideWidgetPrefsForTests({
      order: ['memory-scene', 'remember', 'lowest-bit'],
      hidden: ['memory-personal-cue'],
    });
    render(<AsideWidgetDeck widgets={withPinned} />);

    expect(screen.getByTestId('body-memory-personal-cue')).toBeTruthy();
    expect(document.querySelector('.aside-widget-deck__pinned')).toBeTruthy();
    expect(
      document
        .querySelector('.aside-widget-deck__page')
        ?.contains(screen.getByTestId('body-memory-personal-cue')),
    ).toBe(false);
    expect(screen.queryByRole('button', { name: /hide my memory cue/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /manage widgets/i }));
    const dialog = screen.getByRole('dialog', { name: /manage aside widgets/i });
    expect(within(dialog).queryByRole('button', { name: /hide my memory cue/i })).toBeNull();
    expect(within(dialog).getByLabelText(/my memory cue always visible/i)).toBeTruthy();
  });
});
