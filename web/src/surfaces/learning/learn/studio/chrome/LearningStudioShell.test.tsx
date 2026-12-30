import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkspaceProvider } from '@/store/workspace';
import { AppHeaderProvider } from '@/shell/AppHeaderContext';
import { LearningStudioShell } from './LearningStudioShell';

function renderShell(children: React.ReactNode) {
  return renderToStaticMarkup(
    <AppHeaderProvider>
      <WorkspaceProvider>{children}</WorkspaceProvider>
    </AppHeaderProvider>,
  );
}

const planState = vi.hoisted(() => ({ isRunning: false }));

vi.mock('@/surfaces/learning/learn/plans/PlanContext', () => ({
  // Only the run slice may be read here — a whole-plan read would re-render
  // this chrome on every completion toggle and save.
  usePlan: () => {
    throw new Error('read usePlanRunState(), not the whole plan context');
  },
  usePlanRunState: () => ({ isRunning: planState.isRunning }),
}));

vi.mock('./StudioTopBar', () => ({
  StudioTopBar: () => <div data-testid="studio-top-bar">StudioTopBar</div>,
}));

vi.mock('./ProblemPager', () => ({
  ProblemPagerKeys: () => null,
}));

describe('LearningStudioShell', () => {
  beforeEach(() => {
    planState.isRunning = false;
  });

  it('renders the stage without the retired dock outlets', () => {
    const html = renderShell(
      <LearningStudioShell problemFocused>
        <div>Canvas</div>
      </LearningStudioShell>,
    );

    expect(html).toContain('Canvas');
    expect(html).not.toContain('dock-outlet');
    expect(html).not.toContain('problem-pager-keys');
  });

  it('renders StudioTopBar when a plan is not running', () => {
    const html = renderShell(
      <LearningStudioShell problemFocused>
        <div>Canvas</div>
      </LearningStudioShell>,
    );
    expect(html).toContain('data-testid="studio-top-bar"');
  });

  it('hides StudioTopBar during a plan run', () => {
    planState.isRunning = true;
    const html = renderShell(
      <LearningStudioShell problemFocused>
        <div>Canvas</div>
      </LearningStudioShell>,
    );

    expect(html).not.toContain('data-testid="studio-top-bar"');
    expect(html).toContain('Canvas');
    expect(html).toContain('data-plan-running="true"');
  });

  it('keeps course context above focused work and out of the hub, presentation and plan runner', () => {
    const shell = (problemFocused: boolean, hideChrome = false) =>
      renderShell(
        <LearningStudioShell
          problemFocused={problemFocused}
          hideChrome={hideChrome}
          coursePath={<nav>Course path</nav>}
        >
          <main>My lesson</main>
        </LearningStudioShell>,
      );
    expect(shell(true)).toMatch(/Course path.*My lesson/);
    expect(shell(false)).not.toContain('Course path');
    expect(shell(true, true)).not.toContain('Course path');
    planState.isRunning = true;
    expect(shell(true)).not.toContain('Course path');
  });

  it('does not mount a nested library dialog or rail', () => {
    const html = renderShell(
      <LearningStudioShell problemFocused>
        <div>Canvas</div>
      </LearningStudioShell>,
    );

    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain('aria-label="Learning library"');
    expect(html).not.toContain('data-studio-library-search');
  });
});
