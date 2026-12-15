/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openDojo, resetDojoDialogForTests } from '@/store/dojo/dojoDialogStore';
import { DojoShellProvider } from '@/store/dojo/dojoShell';

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: () => undefined,
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ setTheme: vi.fn() }),
}));

vi.mock('@/store/workspace/workspace', () => ({
  applyStoredAppearanceBeforePaint: vi.fn(),
  normalizeTheme: (t: string) => t,
  readStorageDefaults: () => ({ theme: 'light' }),
}));

import { TwoPointersDojoPage } from '@/surfaces/learning/dojo/games/two-pointers/TwoPointersDojoPage';
import { DojoFrame } from './DojoFrame';
import type { DojoStars } from './shared';

describe('DojoFrame compact chrome', () => {
  beforeEach(() => {
    resetDojoDialogForTests();
    openDojo({ gameId: 'two-pointers' });
    document.title = 'Recall Dojos · LinearBits';
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
  });

  it('plays a catalog game in the arena, named after its level', () => {
    const { unmount } = render(
      <DojoShellProvider>
        <div style={{ width: 800, height: 600 }}>
          <TwoPointersDojoPage />
        </div>
      </DojoShellProvider>,
    );

    expect(document.querySelector('.dojo-arena')?.getAttribute('style')).toContain('--dojo-c1');
    expect(document.querySelector('.dojo-frame')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Show levels' })).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Levels' })).toBeTruthy();
    expect(
      screen.getByRole('group', { name: 'Controls — press the key or click it' }),
    ).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(document.title).toBe('First squeeze · Pincer · LinearBits');

    unmount();
    expect(document.title).toBe('Recall Dojos · LinearBits');
  });

  it('updates and restores the dialog title when the active level changes', () => {
    resetDojoDialogForTests();
    openDojo({ gameId: 'two-pointers' });
    document.title = 'Recall Dojos · LinearBits';

    function Harness() {
      const [activeLevelId, setActiveLevelId] = useState('first');
      return (
        <DojoFrame
          gameId="two-pointers"
          levels={[
            {
              id: 'first',
              title: 'First level',
              index: 0,
              unlocked: true,
              completed: false,
              stars: 0 as DojoStars,
            },
            {
              id: 'second',
              title: 'Second level',
              index: 1,
              unlocked: true,
              completed: false,
              stars: 0 as DojoStars,
            },
          ]}
          activeLevelId={activeLevelId}
          onSelectLevel={setActiveLevelId}
          completedCount={0}
          levelCount={2}
          totalStars={0}
          maxStars={6}
          onRestart={() => undefined}
        >
          <div>Game stage</div>
        </DojoFrame>
      );
    }

    const { unmount } = render(
      <DojoShellProvider>
        <Harness />
      </DojoShellProvider>,
    );

    expect(screen.queryByRole('heading', { level: 1 })).toBeNull();
    expect(document.title).toBe('First level · Pincer · LinearBits');

    fireEvent.click(screen.getByRole('button', { name: 'Show levels' }));
    fireEvent.click(screen.getByRole('tab', { name: /Second level$/ }));
    expect(document.title).toBe('Second level · Pincer · LinearBits');

    unmount();
    expect(document.title).toBe('Recall Dojos · LinearBits');
  });
});
