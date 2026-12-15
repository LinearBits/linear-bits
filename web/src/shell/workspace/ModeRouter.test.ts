import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { registerSurfaceSlots, surfaceSlots } from '@/components/shared/surfaceSlotRegistry';
import type { CanvasMode } from '@/core';
import { AuthProvider } from '@/shell/auth';
import { WorkspaceProvider } from '@/store/workspace';
import type { HubCanvasBodyProps } from '@/surfaces/learning/learn/hub/HubCanvasContext';
import { LearningHubCanvas } from '@/surfaces/learning/learn/hub/LearningHubCanvas';
import { PlanProvider } from '@/surfaces/learning/learn/plans/PlanContext';
import { ModeRouter, resolveRuntimeErrorRecovery, type ModeRouterProps } from './ModeRouter';
import { resolveWorkspaceFallbackTarget, resolveWorkspaceSurface } from './surface';

// The back/home affordances for problem-focused and standalone surfaces now
// live in the global AppHeader, not in LearningStudioShell's own tree — spy
// on useAppHeader so tests can assert the title/back wiring is still correct.
const appHeaderCalls: unknown[] = [];
vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: (config: unknown) => appHeaderCalls.push(config),
  AppHeaderActions: ({ children }: { children: ReactNode }) => children,
  // Studio chrome reads the folded-header breakpoint; this render is desktop-width.
  useHeaderSmallScreen: () => false,
}));

const originalLearningHubCanvas = surfaceSlots.LearningHubCanvas;

beforeAll(() => {
  registerSurfaceSlots({
    LearningHubCanvas: (props) => createElement(LearningHubCanvas, props as HubCanvasBodyProps),
  });
});

afterAll(() => registerSurfaceSlots({ LearningHubCanvas: originalLearningHubCanvas }));

function renderRouter(ui: ReactNode) {
  appHeaderCalls.length = 0;
  return renderToStaticMarkup(
    createElement(
      AuthProvider,
      null,
      createElement(WorkspaceProvider, null, createElement(PlanProvider, null, ui)),
    ),
  );
}

function lastAppHeaderCall() {
  return appHeaderCalls[appHeaderCalls.length - 1];
}

describe('resolveWorkspaceSurface', () => {
  function surface(overrides: Partial<Parameters<typeof resolveWorkspaceSurface>[0]> = {}) {
    return resolveWorkspaceSurface({
      activeTrackId: null,
      activeCategoryId: null,
      problemFocused: true,
      mode: 'learn',
      ready: true,
      pluginLoading: false,
      ...overrides,
    });
  }

  it.each([
    { activeTrackId: 'data-structures', activeCategoryId: null, expected: 'track-board' },
    {
      activeTrackId: 'data-structures',
      activeCategoryId: 'two-pointers',
      expected: 'category-board',
    },
    { activeTrackId: null, activeCategoryId: 'two-pointers', expected: 'category-board' },
  ] as const)(
    'routes browsing state to $expected',
    ({ activeTrackId, activeCategoryId, expected }) => {
      expect(surface({ activeTrackId, activeCategoryId, problemFocused: false })).toBe(expected);
    },
  );

  it('routes problem-backed visualize mode to the canvas surface', () => {
    expect(surface({ mode: 'visualize' })).toBe('canvas');
  });

  it('keeps the free canvas path available when no problem is focused', () => {
    expect(surface({ problemFocused: false, mode: 'visualize', ready: false })).toBe('canvas');
  });

  it.each([
    { pluginLoading: true, expected: 'loading' },
    { runtimeError: true, expected: 'error' },
    { pluginLoading: false, expected: 'empty' },
  ] as const)(
    'routes unavailable problem-backed visualize mode to $expected',
    ({ pluginLoading, runtimeError, expected }) => {
      expect(
        surface({
          mode: 'visualize',
          ready: false,
          pluginLoading: !!pluginLoading,
          ...(runtimeError ? { runtimeError: true } : {}),
        }),
      ).toBe(expected);
    },
  );

  it.each([
    { mode: 'play' as CanvasMode, expected: 'play' },
    { mode: 'learn' as CanvasMode, expected: 'learn' },
  ] as const)('routes ready $mode mode to $expected', ({ mode, expected }) => {
    expect(surface({ mode })).toBe(expected);
  });

  it('keeps learn mode inside the studio shell while loading or errored', () => {
    expect(surface({ mode: 'learn', ready: false, pluginLoading: true })).toBe('learn');
    expect(surface({ mode: 'learn', ready: false, runtimeError: true })).toBe('learn');
  });

  it('routes reading and quiz items into the learn studio when mode is learn', () => {
    expect(surface({ mode: 'learn', itemKind: 'reading' })).toBe('learn');
    expect(surface({ mode: 'learn', itemKind: 'quiz' })).toBe('learn');
  });

  it.each([
    { pluginLoading: true, expected: 'loading' },
    { pluginLoading: false, expected: 'empty' },
  ] as const)('routes unavailable study mode to $expected', ({ pluginLoading, expected }) => {
    expect(surface({ mode: 'play', ready: false, pluginLoading })).toBe(expected);
  });
});

describe('resolveWorkspaceFallbackTarget', () => {
  it.each([
    { activeTrackId: 'data-structures', activeCategoryId: null, expected: 'catalog' },
    { activeTrackId: null, activeCategoryId: 'arrays', expected: 'catalog' },
    { activeTrackId: null, activeCategoryId: null, expected: 'home' },
  ] as const)(
    'routes fallback actions to $expected',
    ({ activeTrackId, activeCategoryId, expected }) => {
      expect(resolveWorkspaceFallbackTarget({ activeTrackId, activeCategoryId })).toBe(expected);
    },
  );
});

describe('resolveRuntimeErrorRecovery', () => {
  it.each([
    {
      input: { customInput: { nums: [1] }, inputId: 'sample', firstInputId: 'sample' },
      expected: 'reset-custom-input',
    },
    {
      input: { customInput: null, inputId: 'other', firstInputId: 'sample' },
      expected: 'first-sample',
    },
    { input: { customInput: null, inputId: 'sample', firstInputId: 'sample' }, expected: 'none' },
    { input: { customInput: null, inputId: 'sample', firstInputId: undefined }, expected: 'none' },
  ] as const)('returns $expected', ({ input, expected }) => {
    const { customInput, inputId, firstInputId } = input;
    expect(
      resolveRuntimeErrorRecovery({
        customInput,
        inputId,
        ...(firstInputId !== undefined ? { firstInputId } : {}),
      }),
    ).toBe(expected);
  });
});

describe('ModeRouter fallbacks', () => {
  const plugin: NonNullable<ModeRouterProps['plugin']> = {
    meta: {
      id: 'demo',
      title: 'Demo',
      difficulty: 'Easy',
      tags: [],
      summary: 'Demo',
    },
    inputs: [
      { id: 'sample', label: 'Sample', value: 1 },
      { id: 'other', label: 'Other', value: 2 },
    ],
    record: () => [],
    View: () => null,
  };

  const props: ModeRouterProps = {
    activeTrackId: null,
    activeCategoryId: null,
    problemFocused: true,
    mode: 'learn',
    pluginLoading: true,
    plugin: null,
    item: {
      id: 'missing',
      kind: 'problem',
      title: 'Missing problem',
      pluginId: 'missing',
      tags: [],
      status: 'todo',
      prereqs: [],
      courseId: 'data-structures',
      topicId: 'arrays',
      curriculumRole: 'practice',
      requiredForCompletion: true,
      skillIds: ['arrays'],
      learningObjectives: ['Solve it.'],
      contentVersion: 'v1',
    },
    inputId: 'sample',
    selectInput: () => {},
    customInput: null,
    setCustomInput: () => {},
    frames: [],
    runtimeError: null,
    player: {} as ModeRouterProps['player'],
    frame: undefined,
    backToBrowse: () => {},
    goHome: () => {},
  };

  it('renders the two-column problem page inside the Learning Studio shell', () => {
    const html = renderRouter(createElement(ModeRouter, props));
    expect(html).toContain('data-testid="problem-columns-pending"');
    expect(html).not.toContain('Loading animation');
    expect(html).toContain('learning-studio-shell');
    expect(html).not.toContain('Problem studio');
  });

  it('renders an unavailable state inside the studio shell', () => {
    const html = renderRouter(
      createElement(ModeRouter, { ...props, activeCategoryId: 'arrays', pluginLoading: false }),
    );
    expect(html).toContain('data-testid="problem-columns-pending"');
    expect(html).not.toContain('Loading animation');
    expect(html).toContain('learning-studio-shell');
    expect(html).not.toContain('not bound to an interactive preview');
    expect(lastAppHeaderCall()).toEqual(
      expect.objectContaining({ onBack: expect.any(Function), backLabel: 'Back to learning' }),
    );
  });

  it('renders recorder failures as a runtime error state inside the studio', () => {
    const html = renderRouter(
      createElement(ModeRouter, { ...props, pluginLoading: false, runtimeError: 'bad input' }),
    );
    expect(html).toContain('role="status"');
    expect(html).toContain('Preview could not render');
    expect(html).toContain('bad input');
  });

  it('offers to reset custom input after recorder failures', () => {
    const html = renderRouter(
      createElement(ModeRouter, {
        ...props,
        plugin,
        pluginLoading: false,
        customInput: { nums: [1] },
        runtimeError: 'bad input',
      }),
    );
    expect(html).toContain('Reset custom input');
  });

  it('offers to use the first sample after a selected sample fails', () => {
    const html = renderRouter(
      createElement(ModeRouter, {
        ...props,
        plugin,
        pluginLoading: false,
        inputId: 'other',
        runtimeError: 'bad input',
      }),
    );
    expect(html).toContain('Use first sample');
  });

  it('sends unavailable standalone context back home', () => {
    const html = renderRouter(createElement(ModeRouter, { ...props, pluginLoading: false }));
    expect(html).toContain('data-testid="problem-columns-pending"');
    expect(html).not.toContain('Loading animation');
    // The back affordance now lives in the global AppHeader, driven by this
    // page's declared onBack — assert the wiring instead of rendered text.
    expect(lastAppHeaderCall()).toEqual(
      expect.objectContaining({ onBack: props.backToBrowse, backLabel: 'Back to learning' }),
    );
  });
});
