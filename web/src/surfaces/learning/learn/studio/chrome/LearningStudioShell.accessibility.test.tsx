/** @vitest-environment happy-dom */

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { LearningStudioShell } from './LearningStudioShell';

const workspaceState = vi.hoisted(() => ({
  present: false,
  focusCanvas: false,
  problemFocused: true,
  hubPage: 'gallery',
  activeTrackId: null,
  activeCategoryId: null,
  setActiveTrackId: vi.fn(),
  setActiveCategoryId: vi.fn(),
  setProblemFocused: vi.fn(),
  setHubPage: vi.fn(),
  enterWorkspace: vi.fn(),
  enterBrowse: vi.fn(),
  enterCourseMap: vi.fn(),
}));

vi.mock('@/lib/utils/useMediaQuery', () => ({
  useIsMobile: () => false,
  useMediaQuery: () => false,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceChrome: () => workspaceState,
  useWorkspaceNavigation: () => workspaceState,
}));

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  usePlan: () => ({ isRunning: false }),
  usePlanRunState: () => ({ isRunning: false }),
}));

vi.mock('./ProblemPager', () => ({ ProblemPagerKeys: () => null }));
vi.mock('./StudioStageKeys', () => ({ StudioStageKeys: () => null }));
vi.mock('./StudioTopBar', () => ({ StudioTopBar: () => null }));
vi.mock('./StudioStatusBar', () => ({
  StudioStatusBar: () => null,
}));

describe('LearningStudioShell without nested library rail', () => {
  beforeEach(() => {
    localStorage.clear();
    workspaceState.problemFocused = true;
  });

  afterEach(() => cleanup());

  it('does not mount a library dialog or rail', () => {
    render(
      <AppHeaderProvider>
        <LearningStudioShell problemFocused>
          <button tabIndex={0} type="button">
            Canvas control
          </button>
        </LearningStudioShell>
      </AppHeaderProvider>,
    );

    expect(screen.queryByRole('dialog', { name: 'Learning library' })).toBeNull();
    expect(screen.queryByLabelText(/search lessons/i)).toBeNull();
    expect(screen.getByRole('button', { name: 'Canvas control' })).toBeTruthy();
  });
});
