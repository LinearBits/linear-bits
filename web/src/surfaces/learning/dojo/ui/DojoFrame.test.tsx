/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoDialogStore', () => ({
  useDojoDialog: () => ({ open: true }),
  useDojoDialogSelector: (selector: (s: { open: boolean; identity: null }) => unknown) =>
    selector({ open: true, identity: null }),
}));

vi.mock('@/content/dojo/dojoRegistry', () => ({
  getDojoGame: () => undefined,
}));

const levelRowRenders = vi.hoisted(() => ({ count: 0 }));

// LevelRow is the only Tooltip caller passing `className="w-full"`, so counting
// those renders counts level rows without exporting the row component.
vi.mock('@linearbits/design/components', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@linearbits/design/components')>();
  const { createElement } = await import('react');
  return {
    ...actual,
    Tooltip: (props: Parameters<typeof actual.Tooltip>[0]) => {
      if (props.className === 'w-full') levelRowRenders.count += 1;
      return createElement(actual.Tooltip, props);
    },
  };
});

import { DojoFrame } from './DojoFrame';
import { DOJO_COMPACT_LEVELS_QUERY, DOJO_MOBILE_VIEWPORT_QUERY } from '../useDojoMobileViewport';

function stubMatchMedia(matches: (query: string) => boolean) {
  const listeners = new Set<() => void>();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      get matches() {
        return matches(query);
      },
      media: query,
      onchange: null,
      addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
      addListener: (listener: () => void) => listeners.add(listener),
      removeListener: (listener: () => void) => listeners.delete(listener),
      dispatchEvent: vi.fn(),
    })),
  );
  return {
    emit() {
      listeners.forEach((listener) => listener());
    },
  };
}

describe('DojoFrame problem identity', () => {
  beforeEach(() => {
    document.title = 'Recall Dojos · LinearBits';
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('owns and restores the dialog document title on unmount', () => {
    stubMatchMedia(() => false);
    const onRestart = vi.fn();

    const { unmount } = render(
      <DojoFrame
        gameId="problem:binary-search"
        levels={[
          {
            id: 'problem:binary-search:recognize',
            title: 'Recognize the pattern',
            index: 0,
            unlocked: true,
            completed: false,
            stars: 1,
          },
        ]}
        activeLevelId="problem:binary-search:recognize"
        onSelectLevel={() => undefined}
        completedCount={0}
        levelCount={5}
        totalStars={0}
        maxStars={15}
        onRestart={onRestart}
        identity={{
          title: 'Binary Search',
          concept: 'Problem Dojo · Easy · binary search',
          c1: '#0f766e',
          c2: '#15803d',
        }}
      >
        <div>Stage</div>
      </DojoFrame>,
    );

    expect(screen.getByRole('button', { name: 'Show levels' })).toBeTruthy();
    expect(document.querySelector('.dojo-frame__levels--collapsed')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show levels' }));
    expect(screen.getByRole('button', { name: 'Collapse levels' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Restart level' }));
    expect(onRestart).toHaveBeenCalledOnce();
    expect(document.title).toBe('Recognize the pattern · Binary Search · LinearBits');
    unmount();
    expect(document.title).toBe('Recall Dojos · LinearBits');
  });

  it('leaves the level rows alone when the frame re-renders with identical props', () => {
    stubMatchMedia(() => false);
    const levels = [
      {
        id: 'first',
        title: 'First level',
        index: 0,
        unlocked: true,
        completed: true,
        stars: 3 as const,
      },
      {
        id: 'second',
        title: 'Second level',
        index: 1,
        unlocked: true,
        completed: false,
        stars: 0 as const,
      },
    ];
    const identity = { title: 'Binary Search', c1: '#0f766e', c2: '#15803d' };
    const onSelectLevel = () => undefined;
    const frame = () => (
      <DojoFrame
        defaultLevelsOpen
        gameId="problem:binary-search"
        levels={levels}
        activeLevelId="first"
        onSelectLevel={onSelectLevel}
        completedCount={1}
        levelCount={2}
        totalStars={3}
        maxStars={6}
        onRestart={() => undefined}
        identity={identity}
      >
        <div>Stage</div>
      </DojoFrame>
    );

    const { rerender } = render(frame());
    expect(screen.getAllByRole('tab')).toHaveLength(2);
    const rows = levelRowRenders.count;
    expect(rows).toBeGreaterThan(0);

    rerender(frame());
    expect(levelRowRenders.count).toBe(rows);
  });

  it('starts the level rail collapsed below a wide desktop', () => {
    stubMatchMedia((query) => query === DOJO_COMPACT_LEVELS_QUERY);

    render(
      <DojoFrame
        gameId="problem:binary-search"
        levels={[
          {
            id: 'first',
            title: 'First level',
            index: 0,
            unlocked: true,
            completed: false,
            stars: 0,
          },
        ]}
        activeLevelId="first"
        onSelectLevel={() => undefined}
        completedCount={0}
        levelCount={5}
        totalStars={0}
        maxStars={15}
        onRestart={() => undefined}
        identity={{ title: 'Binary Search', c1: '#0f766e', c2: '#15803d' }}
      >
        <div>Stage</div>
      </DojoFrame>,
    );

    expect(screen.getByRole('button', { name: 'Show levels' })).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Levels' })).toBeNull();
    expect(document.querySelector('.dojo-frame__levels--collapsed')).toBeTruthy();
  });

  it('collapses an open level rail when the window shrinks', () => {
    let compact = false;
    const media = stubMatchMedia((query) => compact && query === DOJO_COMPACT_LEVELS_QUERY);

    render(
      <DojoFrame
        gameId="problem:binary-search"
        levels={[
          {
            id: 'first',
            title: 'First level',
            index: 0,
            unlocked: true,
            completed: false,
            stars: 0,
          },
        ]}
        activeLevelId="first"
        onSelectLevel={() => undefined}
        completedCount={0}
        levelCount={5}
        totalStars={0}
        maxStars={15}
        onRestart={() => undefined}
        identity={{ title: 'Binary Search', c1: '#0f766e', c2: '#15803d' }}
      >
        <div>Stage</div>
      </DojoFrame>,
    );

    expect(screen.getByRole('button', { name: 'Show levels' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show levels' }));
    expect(screen.getByRole('button', { name: 'Collapse levels' })).toBeTruthy();
    compact = true;
    act(() => media.emit());
    expect(screen.getByRole('button', { name: 'Show levels' })).toBeTruthy();
  });

  it('traps the mobile level drawer, closes after selection, and gives Escape to the drawer', () => {
    stubMatchMedia((query) => query === DOJO_MOBILE_VIEWPORT_QUERY);

    function MobileFrame() {
      const [activeLevelId, setActiveLevelId] = useState('first');
      return (
        <DojoFrame
          gameId="problem:binary-search"
          levels={[
            {
              id: 'first',
              title: 'First level',
              index: 0,
              unlocked: true,
              completed: false,
              stars: 0,
            },
            {
              id: 'second',
              title: 'Second level',
              index: 1,
              unlocked: true,
              completed: false,
              stars: 0,
            },
          ]}
          activeLevelId={activeLevelId}
          onSelectLevel={setActiveLevelId}
          completedCount={0}
          levelCount={2}
          totalStars={0}
          maxStars={6}
          onRestart={() => undefined}
          identity={{ title: 'Binary Search', c1: '#0f766e', c2: '#15803d' }}
        >
          <button type="button">Board action</button>
        </DojoFrame>
      );
    }

    render(<MobileFrame />);
    expect(screen.getByRole('button', { name: 'Show levels' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show levels' }));

    expect(screen.getByRole('dialog', { name: 'Levels' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Collapse levels' }));
    expect(document.querySelector('.dojo-frame__main')?.hasAttribute('inert')).toBe(true);

    const first = screen.getByRole('tab', { name: /First level$/ });
    const second = screen.getByRole('tab', { name: /Second level$/ });
    first.focus();
    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(second);
    expect(screen.getByRole('dialog', { name: 'Levels' })).toBeTruthy();

    const leakedGameKey = vi.fn();
    window.addEventListener('keydown', leakedGameKey);
    fireEvent.keyDown(second, { key: 'h' });
    expect(leakedGameKey).not.toHaveBeenCalled();
    window.removeEventListener('keydown', leakedGameKey);

    fireEvent.click(second);
    expect(screen.queryByRole('dialog', { name: 'Levels' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Show levels' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show levels' }));

    fireEvent.click(screen.getByRole('button', { name: 'Show levels' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Levels' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Show levels' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Show levels' }));
  });
});
