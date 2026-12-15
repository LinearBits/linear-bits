// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { PanelNodeBodyProps } from '@/core/panelNodeBodyTypes';
import {
  PracticeAccessContext,
  type CatalogItemAccessState,
} from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { mergeCatalogItemAccess } from '@/surfaces/learning/learn/premium/practiceAccess';
import { CanvasStaticContext, type CanvasStatic } from '@/surfaces/collaboration/canvas';
import { WorkspaceProvider } from '@/store/workspace';
import {
  CanvasCollabContext,
  type CanvasCollabApi,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { panelAccessBlocksBody, practicePanelDrill } from './panelAccess';

const mocks = vi.hoisted(() => ({
  access: { state: 'open' } as CatalogItemAccessState,
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async () => {
  const actual = await vi.importActual<
    typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')
  >('@/surfaces/learning/learn/premium/CatalogItemGate');
  return { ...actual, useCatalogItemAccess: () => mocks.access };
});

// The notice's own copy/CTA branching is pinned in its own suite; here only the
// substitution matters — that the drill body is gone and this took its place.
vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', () => ({
  PracticeLockedNotice: ({ drill }: { drill?: string }) => (
    <div data-testid="practice-locked">{drill}</div>
  ),
}));

vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojo', () => ({
  ProblemRecallDojoProvider: ({ children }: { children: ReactNode }) => (
    <div data-testid="problem-recall-provider">{children}</div>
  ),
}));

vi.mock('./problem/RunStudioBody', () => ({
  RunStudioBody: () => <div data-testid="run-body" />,
}));
vi.mock('./problem/BuildStudioBody', () => ({
  BuildStudioBody: () => <div data-testid="build-body" />,
}));
vi.mock('./problem/studioCanvasBodies', () => ({
  OverviewCanvasBody: () => <div data-testid="overview-body" />,
}));
vi.mock('@/surfaces/learning/learn/studio/CodeStudio', () => ({
  CodeStudioProvider: ({ children }: { children: ReactNode }) => (
    <div data-testid="code-studio-provider">{children}</div>
  ),
  CodeStudioBody: () => <div data-testid="code-studio-body" />,
  CodeStudioFooter: () => <div data-testid="code-studio-footer" />,
  CodeStudioToolbar: () => <div data-testid="code-studio-toolbar" />,
}));
vi.mock('./workbench/WorkbenchPanelBody', () => ({
  WorkbenchPanelBody: () => <div data-testid="workbench-body" />,
}));
vi.mock('./PanelBodyRouter', () => ({
  PanelBody: ({ kind }: { kind: string }) => <div data-testid="panel-router-body">{kind}</div>,
}));

const { PanelNodeBody } = await import('./PanelNodeBody');

const canvasStatic = { item: { id: 'problem-1' } } as CanvasStatic;

function renderPanel(
  kind: string,
  options: {
    canvas?: boolean;
    inheritedAccess?: CatalogItemAccessState;
    layoutHostMode?: boolean;
    collab?: Partial<CanvasCollabApi>;
  } = {},
) {
  const data = { kind, title: 'Panel', hideHeader: true };
  const props: PanelNodeBodyProps = {
    id: 'panel-1',
    data,
    headerProps: {
      id: 'panel-1',
      data,
      accent: 'var(--accent)',
      selected: false,
      collapsed: false,
      density: 'compact',
      mode: 'learn',
      showBigO: false,
      onToggleBigO: () => {},
      showSideToggle: false,
      sideOpen: false,
      sideLabel: '',
      onToggleSide: () => {},
    },
    headerDensity: 'compact',
    flushBody: false,
    vizCanvas: false,
    boardCanvas: false,
    narrowBody: false,
    showBigO: false,
    onBigOOpenChange: () => {},
    collapsed: false,
    ...(options.layoutHostMode ? { layoutHostMode: true } : {}),
  };
  const body = <PanelNodeBody {...props} />;
  const panel = (
    <WorkspaceProvider>
      {options.collab ? (
        <CanvasCollabContext.Provider value={options.collab as CanvasCollabApi}>
          {body}
        </CanvasCollabContext.Provider>
      ) : (
        body
      )}
    </WorkspaceProvider>
  );
  const withCanvas =
    options.canvas === false ? (
      panel
    ) : (
      <CanvasStaticContext.Provider value={canvasStatic}>{panel}</CanvasStaticContext.Provider>
    );
  return render(
    options.inheritedAccess ? (
      <PracticeAccessContext.Provider value={options.inheritedAccess}>
        {withCanvas}
      </PracticeAccessContext.Provider>
    ) : (
      withCanvas
    ),
  );
}

afterEach(() => {
  cleanup();
  mocks.access = { state: 'open' };
});

describe('mergeCatalogItemAccess', () => {
  it('always retains the stricter inherited or item-keyed verdict', () => {
    expect(
      mergeCatalogItemAccess({ state: 'open' }, { state: 'locked', reason: 'plan', read: true }),
    ).toEqual({ state: 'locked', reason: 'plan', read: true });
    expect(
      mergeCatalogItemAccess({ state: 'locked', reason: 'sign-in' }, { state: 'resolving' }),
    ).toEqual({ state: 'locked', reason: 'sign-in' });
    expect(
      mergeCatalogItemAccess({ state: 'resolving' }, { state: 'locked', reason: 'plan' }),
    ).toEqual({ state: 'locked', reason: 'plan' });
  });
});

describe('practicePanelDrill', () => {
  it('names each drill exactly as its own panel header does', () => {
    // A second vocabulary used to live in this file and called `build`
    // "Practice", so a locked **Build** panel announced "Practice is part of Pro".
    expect(practicePanelDrill('run')).toBe('Run');
    expect(practicePanelDrill('build')).toBe('Build');
  });

  it('resolves legacy aliases before deciding — saved boards still carry them', () => {
    expect(practicePanelDrill('typing')).toBe('Run');
    expect(practicePanelDrill('practice')).toBe('Run');
    expect(practicePanelDrill('assemble')).toBe('Build');
    expect(practicePanelDrill('reassemble')).toBe('Build');
    expect(practicePanelDrill('recall')).toBe('Build');
  });

  it('does not label non-drill panels as drills', () => {
    expect(practicePanelDrill('overview')).toBeNull();
    expect(practicePanelDrill('pattern')).toBeNull();
    expect(practicePanelDrill('cheatsheet')).toBeNull();
    expect(practicePanelDrill('notes')).toBeNull();
    expect(practicePanelDrill('viz')).toBeNull();
    expect(practicePanelDrill(undefined)).toBeNull();
    expect(practicePanelDrill('')).toBeNull();
  });
});

describe('panelAccessBlocksBody', () => {
  it('keeps hard locks closed but lets read-tier panels render', () => {
    expect(panelAccessBlocksBody({ state: 'locked', reason: 'plan' }, 'overview')).toBe(true);
    expect(panelAccessBlocksBody({ state: 'locked', reason: 'plan', read: true }, 'overview')).toBe(
      false,
    );
    // The Run panel is read-tier safe (migration 306: a Pro preview keeps the
    // editor and example tests; Run itself preflights the Pro prompt).
    expect(panelAccessBlocksBody({ state: 'locked', reason: 'plan', read: true }, 'run')).toBe(
      false,
    );
    expect(panelAccessBlocksBody({ state: 'locked', reason: 'plan', read: true }, 'build')).toBe(
      true,
    );
  });

  it.each(['overview', 'problem', 'static-illustration'])(
    'allows the presentation-safe %s panel at the read tier',
    (kind) => {
      expect(panelAccessBlocksBody({ state: 'locked', reason: 'plan', read: true }, kind)).toBe(
        false,
      );
    },
  );

  it.each([
    'code',
    'scratch',
    'collab-code',
    'workbench',
    'design-board',
    'viz',
    'interview-session',
    'interview-evaluation',
    'pattern',
    'bruteforce-compare',
    'block-sim',
    'complexity',
    'edgecases',
    'copy',
    'jigsaw',
    'design-mermaid',
    'unknown-panel',
    '',
    undefined,
  ])('blocks unsafe, unknown, or omitted %s panels at the read tier', (kind) => {
    expect(panelAccessBlocksBody({ state: 'locked', reason: 'plan', read: true }, kind)).toBe(true);
  });

  it('blocks layout-host composites at the read tier', () => {
    expect(
      panelAccessBlocksBody({ state: 'locked', reason: 'plan', read: true }, 'overview', true),
    ).toBe(true);
  });
});

describe('panels outside a route gate', () => {
  it('loads the legacy code shell only when a code panel opens', async () => {
    renderPanel('code');

    expect(await screen.findByTestId('code-studio-provider')).toBeTruthy();
    expect(screen.getByTestId('code-studio-body')).toBeTruthy();
    expect(screen.getByTestId('code-studio-footer')).toBeTruthy();
    expect(screen.getByTestId('problem-recall-provider')).toBeTruthy();
  });

  it('loads the default panel router for ordinary panel kinds', async () => {
    renderPanel('pattern');

    expect((await screen.findByTestId('panel-router-body')).textContent).toBe('pattern');
  });

  it('renders the drill for a viewer who may practise', async () => {
    renderPanel('run');

    expect(await screen.findByTestId('run-body')).toBeTruthy();
    expect(screen.getByTestId('problem-recall-provider')).toBeTruthy();
    expect(screen.queryByTestId('practice-locked')).toBeNull();
  });

  it('provides Recall Dojo to saved Build and Overview panels', async () => {
    const build = renderPanel('build');
    expect(await screen.findByTestId('build-body')).toBeTruthy();
    expect(screen.getByTestId('problem-recall-provider')).toBeTruthy();
    build.unmount();

    renderPanel('overview');
    expect(await screen.findByTestId('overview-body')).toBeTruthy();
    expect(screen.getByTestId('problem-recall-provider')).toBeTruthy();
  });

  it('withholds Run from a locked viewer', async () => {
    mocks.access = { state: 'locked', reason: 'plan' };
    renderPanel('run');

    expect(await screen.findByTestId('practice-locked')).toBeTruthy();
    expect(screen.queryByTestId('run-body')).toBeNull();
  });

  it('withholds a legacy `?panel=typing` deep link too — the alias is resolved first', async () => {
    mocks.access = { state: 'locked', reason: 'sign-in' };
    renderPanel('typing');

    expect((await screen.findByTestId('practice-locked')).textContent).toBe('Run');
    expect(screen.queryByTestId('run-body')).toBeNull();
  });

  it('withholds the absorbed build drills', async () => {
    mocks.access = { state: 'locked', reason: 'sign-in' };
    renderPanel('recall');

    expect((await screen.findByTestId('practice-locked')).textContent).toBe('Build');
    expect(screen.queryByTestId('build-body')).toBeNull();
  });

  it('withholds overview and reading panels behind a hard lock', async () => {
    mocks.access = { state: 'locked', reason: 'sign-in' };
    renderPanel('pattern');

    expect((await screen.findByTestId('practice-locked')).textContent).toBe('Content');
  });

  it('renders readable panels while keeping drills locked at the read tier', async () => {
    mocks.access = { state: 'locked', reason: 'sign-in', read: true };
    const overview = renderPanel('overview');

    expect(await screen.findByTestId('overview-body')).toBeTruthy();
    expect(screen.queryByTestId('practice-locked')).toBeNull();
    overview.unmount();

    const run = renderPanel('run');
    expect(await screen.findByTestId('run-body')).toBeTruthy();
    expect(screen.queryByTestId('practice-locked')).toBeNull();
    run.unmount();

    renderPanel('build');
    expect((await screen.findByTestId('practice-locked')).textContent).toBe('Build');
    expect(screen.queryByTestId('build-body')).toBeNull();
  });

  it('does not mount the legacy code shell at the read tier', async () => {
    mocks.access = { state: 'locked', reason: 'plan', read: true };
    renderPanel('code');

    expect((await screen.findByTestId('practice-locked')).textContent).toBe('Content');
    expect(screen.queryByTestId('code-studio-provider')).toBeNull();
    expect(screen.queryByTestId('code-studio-body')).toBeNull();
  });

  it('preserves an inherited hard lock when the item-keyed verdict is open', async () => {
    mocks.access = { state: 'open' };
    renderPanel('overview', {
      inheritedAccess: { state: 'locked', reason: 'sign-in' },
    });

    expect((await screen.findByTestId('practice-locked')).textContent).toBe('Content');
    expect(screen.queryByTestId('overview-body')).toBeNull();
  });

  it('fails closed when no canvas item identifies the panel', async () => {
    mocks.access = { state: 'open' };
    renderPanel('overview', { canvas: false });

    expect((await screen.findByTestId('practice-locked')).textContent).toBe('Content');
    expect(screen.queryByTestId('overview-body')).toBeNull();
  });

  it('renders no body while access is resolving', () => {
    mocks.access = { state: 'resolving' };
    renderPanel('run');

    expect(screen.getByTestId('catalog-panel-resolving')).toBeTruthy();
    expect(screen.queryByTestId('run-body')).toBeNull();
    expect(screen.queryByTestId('practice-locked')).toBeNull();
  });
});

describe('studio panels on an interview board', () => {
  const candidate = {
    session: { kind: 'interview', interview: { hideHints: true, hideSolutions: true } },
    role: 'guest',
    room: 'ROOM-1',
  } as Partial<CanvasCollabApi>;

  it('gives a candidate the workbench prompt without its Code Studio or visualizer', async () => {
    renderPanel('workbench', { collab: candidate });

    expect((await screen.findByTestId('panel-router-body')).textContent).toBe('problem');
    expect(screen.queryByTestId('workbench-body')).toBeNull();
    expect(screen.queryByTestId('code-studio-provider')).toBeNull();
  });

  it.each([
    ['code', 'code-studio-body'],
    ['run', 'run-body'],
    ['build', 'build-body'],
    ['overview', 'overview-body'],
  ])('keeps the %s panel from a candidate while solutions are hidden', async (kind, testId) => {
    renderPanel(kind, { collab: candidate });

    // Long enough for the mocked lazy body to have landed had it been rendered.
    await act(() => new Promise((resolve) => setTimeout(resolve, 30)));
    expect(screen.queryByTestId(testId)).toBeNull();
    expect(screen.queryByTestId('panel-router-body')).toBeNull();
  });

  it('shows the studio panels to the host and when the host allows solutions', async () => {
    const host = renderPanel('code', { collab: { ...candidate, role: 'host' } });
    expect(await screen.findByTestId('code-studio-body')).toBeTruthy();
    host.unmount();

    renderPanel('run', {
      collab: {
        ...candidate,
        session: { kind: 'interview', interview: { hideHints: true, hideSolutions: false } },
      } as Partial<CanvasCollabApi>,
    });
    expect(await screen.findByTestId('run-body')).toBeTruthy();
  });
});
