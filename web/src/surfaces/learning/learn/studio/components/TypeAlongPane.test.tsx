// @vitest-environment happy-dom

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { CanvasStaticProvider } from '@/surfaces/collaboration/canvas';
import type { CatalogItemAccessState } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { defaultPrefs, recordBest } from '@/store/typealong/typeAlongStats';
import {
  dispatchKey,
  getSession,
  patchPrefs,
  restartSession,
  setFlowMode,
} from '@/store/typealong/typeAlongSession';

const access = vi.hoisted(() => ({
  value: { state: 'open' } as CatalogItemAccessState,
}));
const insights = vi.hoisted(() => ({ allowed: true, request: vi.fn() }));

const doodle = vi.hoisted(() => ({ spec: null as unknown }));
vi.mock('./typealong/doodleCodeNotes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./typealong/doodleCodeNotes')>()),
  loadDoodleSpec: () => Promise.resolve(doodle.spec),
}));
vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({
    allowed: insights.allowed,
    planName: 'Pro',
    requestAccess: insights.request,
  }),
}));

vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return { ...actual, useCatalogItemAccess: () => access.value };
});

// Stubbed so the test asserts on the real PracticeAccessContext the pane
// publishes, without dragging in the notice's workspace/billing providers.
vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', async () => {
  const { usePracticeAccess } = await import('@/surfaces/learning/learn/premium/CatalogItemGate');
  return {
    PracticeLockedNotice: ({ drill }: { drill?: string }) => {
      const seen = usePracticeAccess();
      return (
        <div
          data-testid="practice-locked-notice"
          data-drill={drill}
          data-access={seen.state === 'locked' ? `locked:${seen.reason}` : seen.state}
        />
      );
    },
  };
});

const content = vi.hoisted(() => ({
  reference: 'func main() {\n\tx := 1\n}\n',
  variants: [
    { lang: 'go', text: 'func main() {\n\tx := 1\n}\n' },
    { lang: 'python', text: 'def main():\n    x = 1\n' },
  ],
  setActive: vi.fn(),
  sourceState: 'ready' as 'ready' | 'loading' | 'failed',
  retrySource: vi.fn(),
}));

vi.mock('../hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({
    reference: content.reference,
    code: { lang: 'go', text: content.reference },
    active: 0,
    variants: content.variants,
    setActive: content.setActive,
    timeLabel: 'O(n)',
    spaceLabel: 'O(1)',
    sourceState: content.sourceState,
    retrySource: content.retrySource,
  }),
}));

// The gate has to win before this ever runs — it is what installs the keyboard
// capture.
const paneSession = vi.hoisted(() => ({ spy: vi.fn() }));
vi.mock('./typealong/useTypeAlongPaneSession', () => ({
  useTypeAlongPaneSession: (...args: unknown[]) => {
    paneSession.spy(...args);
    return {
      announce: '',
      railWidth: 280,
      onRailResizeDown: () => undefined,
      onRailResizeMove: () => undefined,
      onRailResizeUp: () => undefined,
      onStudioMaximizePointerDown: () => undefined,
      persistPrefs: () => undefined,
      setPeek: () => undefined,
      restart: () => undefined,
      handleResetStats: () => undefined,
      handleKeyDown: () => undefined,
      handleText: () => undefined,
      now: () => 0,
    };
  },
}));

import { TypeAlongPane } from './TypeAlongPane';

const item = {
  id: 'two-sum',
  title: 'Two Sum',
  tags: [],
  difficulty: 'easy',
  kind: 'problem',
} as unknown as Item;

function renderPane({
  itemId = item.id,
  ...props
}: {
  hideChromeStats?: boolean;
  sessionId?: string;
  studioMaximized?: boolean;
  itemId?: string;
} = {}) {
  return render(
    <CanvasStaticProvider
      value={
        { plugin: { meta: { id: itemId }, inputs: [] }, item: { ...item, id: itemId } } as never
      }
    >
      <TypeAlongPane {...props} />
    </CanvasStaticProvider>,
  );
}

describe('TypeAlongPane practice gate', () => {
  beforeEach(() => {
    access.value = { state: 'open' };
    content.reference = 'func main() {\n\tx := 1\n}\n';
    content.sourceState = 'ready';
    content.retrySource.mockClear();
    content.setActive.mockClear();
    paneSession.spy.mockClear();
    insights.allowed = true;
    insights.request.mockClear();
    patchPrefs(defaultPrefs());
  });
  afterEach(cleanup);

  it('runs the typing drill for an entitled viewer and offers a hover-revealed copy button unless blind mode hides code', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    const view = renderPane();
    const editor = screen.getByRole('textbox');
    expect(editor).toBeTruthy();
    expect(
      within(editor).getByRole('group', { name: 'Selected solution complexity' }).textContent,
    ).toBe('Time O(n)Space O(1)');
    const copyBtn = within(editor).getByRole('button', { name: 'Copy code' });
    fireEvent.click(copyBtn);
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(content.reference));
    expect(within(editor).getByRole('button', { name: 'Code copied' })).toBeTruthy();

    patchPrefs({ blind: true });
    view.rerender(
      <CanvasStaticProvider
        value={
          { plugin: { meta: { id: item.id }, inputs: [] }, item: { ...item, id: item.id } } as never
        }
      >
        <TypeAlongPane />
      </CanvasStaticProvider>,
    );
    expect(within(screen.getByRole('textbox')).queryByRole('button', { name: /copy/i })).toBeNull();
    expect(paneSession.spy).toHaveBeenCalled();
    expect(screen.queryByTestId('typealong-locked')).toBeNull();
  });

  it('lays the doodle explainer notes over a Go source, with role glyphs', async () => {
    content.reference =
      'func f(nums []int) int {\n\tbest := 0\n\tfor _, n := range nums {\n\t\tbest = max(best, n)\n\t}\n\treturn best\n}';
    doodle.spec = {
      itemId: 'prep-arrays-two-sum',
      steps: [
        {
          scene: {
            kind: 'code',
            notes: [
              {
                match: 'best := 0',
                note: 'start low',
                tone: 'pink',
                role: 'setup',
                why: 'Nothing yet.',
              },
              {
                match: 'for _, n',
                note: 'walk once',
                tone: 'blue',
                role: 'loop',
                why: 'Each once.',
              },
              { match: 'return best', note: 'answer', tone: 'green', role: 'result', why: 'Done.' },
            ],
          },
        },
      ],
    };
    patchPrefs({ sectionNotes: true });
    const view = renderPane({ itemId: 'prep-arrays-two-sum' });
    await waitFor(() =>
      expect(view.container.querySelectorAll('[data-memory-cue="doodle"]')).toHaveLength(3),
    );
    const loop = view.container.querySelector('[data-code-role="loop"].tal-memory-note');
    expect(loop?.textContent).toContain('walk once');
    expect(loop?.textContent).toContain('Each once.');
    doodle.spec = null;
  });

  it('shows Two Sum memory cues above the relevant code lines only while Notes is on', async () => {
    content.reference = `func twoSum(nums []int, target int) []int {
\tseen := map[int]int{}
\tfor i, v := range nums {
\t\tif j, ok := seen[target-v]; ok {
\t\t\treturn []int{j, i}
\t\t}
\t\tseen[v] = i
\t}
\treturn nil
}`;
    patchPrefs({ sectionNotes: true });
    const view = renderPane({ itemId: 'prep-arrays-two-sum' });
    await waitFor(() =>
      expect(view.container.querySelectorAll('.tal-memory-note')).toHaveLength(5),
    );
    expect(
      view.container
        .querySelector('[data-memory-cue="cabinet"] .tal-memory-note__glyph')
        ?.getAttribute('data-code-role'),
    ).toBe('setup');
    expect(view.container.querySelector('.tal-sec__note')).toBeNull();

    patchPrefs({ sectionNotes: false });
    view.rerender(
      <CanvasStaticProvider
        value={
          {
            plugin: { meta: { id: 'prep-arrays-two-sum' }, inputs: [] },
            item: { ...item, id: 'prep-arrays-two-sum' },
          } as never
        }
      >
        <TypeAlongPane />
      </CanvasStaticProvider>,
    );
    expect(view.container.querySelector('.tal-memory-note')).toBeNull();
  });

  it.each([
    {
      itemId: 'two-sum-sorted',
      source:
        'lo, hi := 0, len(numbers)-1\nfor lo < hi {\n  sum := numbers[lo] + numbers[hi]\n  case sum == target:\n    return []int{lo + 1, hi + 1}\n}',
      cue: 'sorted-start',
    },
    {
      itemId: 'three-sum-core',
      source:
        'sort.Ints(nums)\nfor i := 0; i < n-2; i++ {\n  l, r := i+1, n-1\n  for l < r {\n    sum := nums[i] + nums[l] + nums[r]\n  }\n}',
      cue: 'three-pivot',
    },
  ])(
    'renders $itemId cues with role glyphs over its code when Notes is on',
    async ({ itemId, source, cue }) => {
      content.reference = source;
      patchPrefs({ sectionNotes: true });
      const view = renderPane({ itemId });
      await waitFor(() =>
        expect(view.container.querySelectorAll('.tal-memory-note').length).toBeGreaterThan(2),
      );
      expect(
        view.container.querySelector(`[data-memory-cue="${cue}"] .tal-memory-note__glyph`),
      ).toBeTruthy();
    },
  );

  it('shows the best the session recorded for this solution, not its list position', () => {
    const run = (wpm: number) => ({ wpm, accuracy: 100, mistakes: 0, seconds: 30, at: 1 });
    recordBest('two-sum', 0, run(11));
    recordBest('two-sum', 'go:variant-0', run(77));
    const { container } = renderPane();
    const tile = container.querySelector('[title="Your best WPM"]');
    expect(tile?.textContent).toContain('77');
    expect(tile?.textContent).not.toContain('11');
    window.localStorage.clear();
  });

  it('refreshes the best tile once a finished run records a new best', async () => {
    window.localStorage.clear();
    const { container } = renderPane({ sessionId: 'pane-best' });
    expect(container.querySelector('[title="Your best WPM"]')).toBeNull();
    // Session notifications are batched to a microtask.
    await act(async () => {
      for (const ch of 'funcmain(){x:=1}') dispatchKey('pane-best', ch);
    });
    // The first finished run sets the baseline best.
    const summary = getSession('pane-best')!.summary!;
    expect(container.querySelector('[title="Your best WPM"]')?.textContent).toContain(
      String(summary.wpm),
    );
    window.localStorage.clear();
  });

  it('takes keyboard focus back when Type again restarts a finished run', async () => {
    window.localStorage.clear();
    renderPane({ sessionId: 'pane-again' });
    const surface = screen.getByRole('textbox', { name: /Type the code/ });
    await act(async () => {
      for (const ch of 'funcmain(){x:=1}') dispatchKey('pane-again', ch);
    });
    expect(getSession('pane-again')!.summary).not.toBeNull();
    surface.blur();
    expect(document.activeElement).not.toBe(surface);
    await act(async () => restartSession('pane-again'));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /Type the code/ }));
    window.localStorage.clear();
  });

  it('keeps bar progress and misses run-wide across stepped sections', async () => {
    content.reference = 'a := 1\nif a > 0 {\n  b := 2\n}';
    const { container } = renderPane({ sessionId: 'pane-step' });
    await act(async () => setFlowMode('pane-step', 'stepped'));
    const units = getSession('pane-step')!.units;
    expect(units.length).toBeGreaterThan(1);
    await act(async () => {
      dispatchKey('pane-step', '#');
      for (const ch of units[0]!) if (ch.trim()) dispatchKey('pane-step', ch);
    });
    expect(getSession('pane-step')!.unitIndex).toBe(1);
    const progress = container.querySelector('.tal-bar [title="Progress through the solution"]');
    expect(progress?.textContent).not.toBe('0%');
    expect(container.querySelector('.tal-bar')?.textContent).toContain('1 miss');
    await act(async () => setFlowMode('pane-step', 'continuous'));
  });

  it('keeps basic typing open while the code guide asks a Free viewer for Pro', () => {
    insights.allowed = false;
    renderPane({ studioMaximized: true });
    expect(screen.getByRole('textbox')).toBeTruthy();
    expect(
      screen.getByText('The code map, explanations, and concepts are included with Pro.'),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole('tab', { name: 'Concepts with Pro' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open with Pro' }));
    expect(insights.request).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('dialog', { name: 'Concepts' })).toBeNull();
  });

  it('owns its session: created on mount, disposed on unmount', () => {
    const view = renderPane({ sessionId: 'pane-owned' });
    expect(getSession('pane-owned')?.inputs.reference).toBe(content.reference);
    view.unmount();
    expect(getSession('pane-owned')).toBeNull();
  });

  it('mounts no live clock when the external header owns live stats', () => {
    // The 400ms clock lives in the LiveWpm leaf, which only mounts with the
    // chrome stats — the pane itself never ticks.
    const { container } = renderPane({ hideChromeStats: true });
    expect(container.querySelector('[title="Words per minute (typed chars)"]')).toBeNull();
  });

  it('stamps editor color and reading preferences on the pane root', () => {
    patchPrefs({
      caretStyle: 'ring',
      focusSpotlight: 2,
      readingMode: 'wideMono',
      contrastBoost: true,
      sectionFx: true,
      stillMode: true,
    });
    const { container } = renderPane();
    const root = container.querySelector('.tal-root');

    expect(root?.getAttribute('data-caret')).toBe('ring');
    expect(root?.getAttribute('data-spotlight')).toBe('2');
    expect(root?.getAttribute('data-reading')).toBe('wideMono');
    expect(root?.getAttribute('data-contrast')).toBe('1');
    expect(root?.getAttribute('data-sectionfx')).toBe('1');
    expect(root?.getAttribute('data-still')).toBe('1');
  });

  it('withholds the complete source surface for a locked guest', () => {
    access.value = { state: 'locked', reason: 'sign-in' };
    renderPane();

    // The session hook — and with it the keyboard capture — never mounts.
    expect(paneSession.spy).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();

    const locked = screen.getByTestId('typealong-locked');
    expect(locked.textContent).not.toContain('func main()');
    expect(screen.getByTestId('practice-locked-notice')).toBeTruthy();
  });

  it('hands the notice the real reason even when mounted outside a gate', () => {
    access.value = { state: 'locked', reason: 'plan' };
    renderPane();
    const notice = screen.getByTestId('practice-locked-notice');
    expect(notice.getAttribute('data-drill')).toBe('Type-along');
    expect(notice.getAttribute('data-access')).toBe('locked:plan');
  });

  it('does not start a session while entitlements are still resolving', () => {
    access.value = { state: 'resolving' };
    renderPane();
    expect(paneSession.spy).not.toHaveBeenCalled();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('switches published languages from the in-surface dock', () => {
    renderPane();
    const group = screen.getByRole('group', { name: 'Language' });
    expect(within(group).getByRole('button', { name: 'GO' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    fireEvent.click(within(group).getByRole('button', { name: 'PY' }));
    expect(content.setActive).toHaveBeenCalledWith(1);
  });

  it('says there is no source for an open problem without source', () => {
    access.value = { state: 'open' };
    content.reference = '   ';
    renderPane();
    expect(screen.getByText('No source')).toBeTruthy();
    expect(screen.queryByTestId('practice-locked-notice')).toBeNull();
  });

  it('says the source is still loading, not that the problem has none', () => {
    content.reference = '';
    content.sourceState = 'loading';
    renderPane();
    expect(screen.getByText(/Preparing practice/)).toBeTruthy();
    expect(screen.queryByText('No source')).toBeNull();
  });

  it('offers Try again when the source failed to load', () => {
    content.reference = '';
    content.sourceState = 'failed';
    renderPane();
    expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy();
    expect(screen.queryByText('No source')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    expect(content.retrySource).toHaveBeenCalledTimes(1);
  });
});
