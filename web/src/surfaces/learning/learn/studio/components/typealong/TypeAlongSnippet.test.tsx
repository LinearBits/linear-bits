/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import * as typeAlongSession from '@/store/typealong/typeAlongSession';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { setProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import {
  clearTypeAlongProgress,
  isTypeAlongRequired,
  typeAlongProgressSnapshot,
} from '@/store/persistence/typeAlongProgress';
import { closeQuickScratch, openQuickScratch } from '@/store/learn/quickScratchStore';
import { TypeAlongSnippet } from './TypeAlongSnippet';

const insights = vi.hoisted(() => ({
  allowed: true,
  request: vi.fn(() => true),
}));
const solutionLanguages = vi.hoisted(() => ({
  allowed: true,
  resolved: true,
  request: vi.fn(() => true),
}));
vi.mock('./doodleCodeNotes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./doodleCodeNotes')>()),
  loadDoodleSpec: () => Promise.resolve(null),
}));
vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({
    allowed: insights.allowed,
    planName: 'Pro',
    requestAccess: insights.request,
  }),
}));
vi.mock('@/surfaces/learning/learn/premium/ProSolutionLanguageGate', () => ({
  useProSolutionLanguageAccess: () => ({
    allowed: solutionLanguages.allowed,
    resolved: solutionLanguages.resolved,
    requestAccess: solutionLanguages.request,
  }),
}));

const siteConfig = vi.hoisted(() => ({
  freeSolutionLanguages: ['go'] as string[],
  flags: {} as Record<string, boolean>,
}));
vi.mock('@/platform/config/siteConfigContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/config/siteConfigContext')>();
  const { DEFAULT_SITE_CONFIG } = await import('@/lib/siteConfig');
  return {
    ...actual,
    useSiteConfig: () => ({
      ...actual.useSiteConfig(),
      config: {
        ...DEFAULT_SITE_CONFIG,
        freeSolutionLanguages: siteConfig.freeSolutionLanguages,
        featureFlags: { ...DEFAULT_SITE_CONFIG.featureFlags, ...siteConfig.flags },
      },
    }),
  };
});

vi.mock('@/lib/run/runnerSnippetSupport', () => ({
  runnerSnippetSupported: vi.fn(async () => true),
}));

/** Records the id the embedded run launcher asks the practice gate about. */
const gateProbe = vi.hoisted(() => ({
  askedFor: '',
  access: { state: 'open' } as { state: 'open' } | { state: 'locked'; reason: 'sign-in' | 'plan' },
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return {
    ...actual,
    useCatalogItemAccess: (itemId: string) => {
      gateProbe.askedFor = itemId;
      return gateProbe.access;
    },
  };
});

const SAMPLE = `func add(a, b int) int {
  return a + b
}`;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  gateProbe.access = { state: 'open' };
  insights.allowed = true;
  insights.request.mockClear();
  insights.request.mockImplementation(() => insights.allowed);
  solutionLanguages.allowed = true;
  solutionLanguages.resolved = true;
  solutionLanguages.request.mockClear();
  solutionLanguages.request.mockImplementation(() => solutionLanguages.allowed);
  siteConfig.freeSolutionLanguages = ['go'];
  siteConfig.flags = {};
});

describe('TypeAlongSnippet', () => {
  it('mounts a session and renders the code lines', () => {
    const { container } = render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-1" />);

    expect(container.querySelector('.tal-root--embed')).toBeTruthy();
    expect(container.querySelector('.tal-lines')).toBeTruthy();
    expect(container.textContent).toContain('func');
    expect(container.textContent).toContain('return');
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    expect(surface).toBeTruthy();
    expect(document.activeElement).not.toBe(surface);
  });

  it('keeps an ad-hoc canvas snippet out of saved typing progress', () => {
    const ensure = vi.spyOn(typeAlongSession, 'ensureSession');
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="board-code-1" saveProgress={false} />);
    expect(ensure.mock.lastCall?.[1].savePersonalization).toBe(false);
  });

  it('lets a canvas node control its own line-number gutter', () => {
    const onLineNumbersChange = vi.fn();
    const view = render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="board-code-gutter"
        lineNumbers={false}
        onLineNumbersChange={onLineNumbersChange}
      />,
    );
    expect(view.container.querySelector('.tal-gutter')).toBeNull();
    view.rerender(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="board-code-gutter"
        lineNumbers
        onLineNumbersChange={onLineNumbersChange}
      />,
    );
    expect(view.container.querySelector('.tal-gutter')).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: 'Hide line numbers' }));
    expect(onLineNumbersChange).toHaveBeenCalledWith(false);
  });

  it('keys stats and the line record per language when the caller gives no index', () => {
    const ensure = vi.spyOn(typeAlongSession, 'ensureSession');
    const view = render(<TypeAlongSnippet code="int x = 1;" lang="java" itemId="snip-lang" />);
    const keyOf = () => typeAlongSession.typeAlongStatsKey(ensure.mock.lastCall![1]);
    expect(keyOf()).toBe('java');

    view.rerender(<TypeAlongSnippet code="x = 1" lang="python" itemId="snip-lang" />);
    expect(keyOf()).toBe('python');

    view.rerender(<TypeAlongSnippet code="x = 1" lang="python" itemId="snip-lang" langIdx={2} />);
    expect(keyOf()).toBe(2);
  });

  it('shows the code read-only, with no type-along, while the typealong flag is off', () => {
    siteConfig.flags = { typealong: false };
    const ensure = vi.spyOn(typeAlongSession, 'ensureSession');
    const { container } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-off" />,
    );

    expect(container.textContent).toContain('func');
    expect(container.textContent).toContain('return');
    expect(container.querySelector('.tal-root--embed')).toBeNull();
    expect(screen.queryByRole('textbox', { name: /type the code/i })).toBeNull();
    expect(screen.queryByText('Type-along')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Restart type-along' })).toBeNull();
    expect(screen.queryByRole('switch', { name: /in-code notes/i })).toBeNull();
    expect(ensure).not.toHaveBeenCalled();
  });

  it.each([
    {
      curriculumItemId: 'two-sum-sorted',
      code: 'for left, value := range numbers {\n  complement := target - value\n  for low < high {\n    middle := low + (high-low)/2\n  }\n}',
      cue: 'sorted-midpoint',
    },
    {
      curriculumItemId: 'three-sum-core',
      code: 'previous := make(map[int]bool)\nfor third := first + 1; third < len(nums); third++ {\n  second := -nums[first] - nums[third]\n  if previous[second] {\n    result = append(result, []int{nums[first], second, nums[third]})\n  }\n}',
      cue: 'three-needed',
    },
  ])(
    'shows $curriculumItemId alternate cues with role glyphs in the embedded Memory control',
    async ({ curriculumItemId, code, cue }) => {
      const { container } = render(
        <TypeAlongSnippet
          code={code}
          lang="go"
          itemId={`aside-${curriculumItemId}`}
          curriculumItemId={curriculumItemId}
        />,
      );
      fireEvent.click(screen.getByRole('switch', { name: 'Show in-code notes' }));
      expect(await screen.findByRole('switch', { name: 'Hide line notes' })).toBeTruthy();
      await waitFor(() =>
        expect(
          container.querySelector(`[data-memory-cue="${cue}"] .tal-memory-note__glyph`),
        ).toBeTruthy(),
      );
      typeAlongSession.patchPrefs({ sectionNotes: false });
    },
  );

  it('keeps the in-code notes label when this source yields no memory room cues', async () => {
    const { container } = render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="aside-two-sum-sorted-other"
        curriculumItemId="two-sum-sorted"
      />,
    );
    fireEvent.click(screen.getByRole('switch', { name: 'Show in-code notes' }));
    await act(async () => {
      await import('./memoryRoomNotes');
    });
    expect(screen.getByRole('switch', { name: 'Hide in-code notes' })).toBeTruthy();
    expect(screen.queryByRole('switch', { name: /line notes/ })).toBeNull();
    expect(container.querySelector('.tal-memory-note')).toBeNull();
    typeAlongSession.patchPrefs({ sectionNotes: false });
  });

  it('does not mark the item type-along required just by rendering', () => {
    clearTypeAlongProgress();
    render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="ref-two-sum" curriculumItemId="two-sum" />,
    );
    // Reading the reference code must not revoke an already-earned completion.
    expect(isTypeAlongRequired(typeAlongProgressSnapshot(), 'two-sum')).toBe(false);
  });

  it('disposes the session on unmount', () => {
    const dispose = vi.spyOn(typeAlongSession, 'disposeSession');
    const { unmount } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-dispose" />,
    );
    expect(dispose).not.toHaveBeenCalled();
    unmount();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(dispose.mock.calls[0]?.[0]).toMatch(/^tal-snip-/);
  });

  it('restarts the run from the header control', async () => {
    const { container } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-restart" />,
    );
    expect(container.querySelector('.tal-snippet__head')).toBeTruthy();
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    const focusSpy = vi.spyOn(surface, 'focus');
    fireEvent.focus(surface);
    fireEvent.keyDown(surface, { key: 'f' });

    fireEvent.click(screen.getByRole('button', { name: /restart type-along/i }));

    await waitFor(() => expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true }));
    const meter = container.querySelector('[role="progressbar"]');
    expect(meter?.getAttribute('aria-valuenow')).toBe('0');
  });

  it('toggles explain from the compact header', () => {
    const patch = vi.spyOn(typeAlongSession, 'patchPrefs');
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-explain" />);
    fireEvent.click(screen.getByRole('switch', { name: /line explanations/i }));
    expect(patch).toHaveBeenCalled();
    expect(patch.mock.calls.at(-1)?.[0]).toHaveProperty('explain');
  });

  it('omits the 3D shape control unless the caller asks for it', () => {
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-no-shape" />);
    expect(screen.queryByRole('button', { name: 'Visualize code in 3D' })).toBeNull();
  });

  it('shows the 3D shape control when codeShape is on', async () => {
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-shape" codeShape />);
    const trigger = await screen.findByRole('button', { name: 'Visualize code in 3D' });
    expect(trigger.closest('.tal-snippet__head')).toBeTruthy();
    fireEvent.click(trigger);
    expect(await screen.findByRole('dialog', { name: 'Step inside your code' })).toBeTruthy();
  });

  it('routes 3D shape, notes, and explanations through the Pro prompt for a Free viewer', async () => {
    insights.allowed = false;
    const patch = vi.spyOn(typeAlongSession, 'patchPrefs');
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-locked" codeShape />);

    fireEvent.click(screen.getByRole('button', { name: 'Visualize code in 3D with Pro' }));
    fireEvent.click(await screen.findByRole('switch', { name: /in-code notes.*Pro/i }));
    fireEvent.click(screen.getByRole('switch', { name: /line explanations.*Pro/i }));

    expect(insights.request).toHaveBeenCalledTimes(3);
    expect(patch).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'Step inside your code' })).toBeNull();
  });

  it('shows a static language chip unless the caller asks for the language dock', () => {
    const { container, rerender } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-lang-chip" />,
    );
    expect(container.querySelector('.tal-snippet__lang')?.textContent).toBe('go');
    expect(screen.queryByRole('group', { name: 'Language' })).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Code language' })).toBeNull();

    rerender(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-lang-chip" languageSelect />,
    );
    expect(container.querySelector('.tal-snippet__lang')).toBeNull();
    expect(screen.queryByRole('combobox', { name: 'Code language' })).toBeNull();
    const group = screen.getByRole('group', { name: 'Language' });
    expect(within(group).getByRole('button', { name: 'GO' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
    expect(within(group).getByRole('button', { name: 'PY' })).toBeTruthy();
    expect(within(group).getByRole('button', { name: 'JAVA' })).toBeTruthy();
  });

  it('marks paid code languages and leaves the Free sample on Go after a locked click', () => {
    solutionLanguages.allowed = false;
    render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-free-languages" languageSelect />,
    );
    const group = screen.getByRole('group', { name: 'Language' });
    const before = localStorage.getItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE);

    fireEvent.click(within(group).getByRole('button', { name: 'PY — Pro' }));

    expect(solutionLanguages.request).toHaveBeenCalledWith('Python');
    expect(localStorage.getItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE)).toBe(before);
    expect(within(group).getByRole('button', { name: 'GO' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('lets Pro select a paid language from the sample', () => {
    setProgrammingLanguage('go');
    render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-pro-languages" languageSelect />,
    );

    const group = screen.getByRole('group', { name: 'Language' });
    fireEvent.click(within(group).getByRole('button', { name: 'PY' }));

    expect(solutionLanguages.request).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE)).toBe('"python"');
  });

  it('locks only the languages Site Config does not keep free', () => {
    solutionLanguages.allowed = false;
    siteConfig.freeSolutionLanguages = ['go', 'python'];
    setProgrammingLanguage('go');
    render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="test-snip-config-languages"
        languageSelect
      />,
    );
    const group = screen.getByRole('group', { name: 'Language' });

    expect(within(group).getByRole('button', { name: 'JAVA — Pro' })).toBeTruthy();
    fireEvent.click(within(group).getByRole('button', { name: 'PY' }));

    expect(solutionLanguages.request).not.toHaveBeenCalled();
    expect(localStorage.getItem(STORAGE_KEYS.PROGRAMMING_LANGUAGE)).toBe('"python"');
  });

  it('keeps the session when the snippet language changes', () => {
    const dispose = vi.spyOn(typeAlongSession, 'disposeSession');
    const { rerender } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-lang-sync" />,
    );
    expect(screen.getByRole('textbox', { name: /type the code/i })).toBeTruthy();

    rerender(
      <TypeAlongSnippet
        code={'def add(a, b):\n  return a + b\n'}
        lang="python"
        itemId="test-snip-lang-sync"
      />,
    );

    expect(dispose).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /type the code/i })).toBeTruthy();
    expect(screen.getByRole('textbox', { name: /type the code/i }).textContent).toContain('def');
  });

  it('floats a lone Edit & Run launcher over the code so it never pushes the page', async () => {
    const { container } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-run" />,
    );
    const trigger = await screen.findByRole('button', { name: /edit & run/i });
    expect(container.querySelector('.tal-snippet__body')).toBeTruthy();
    const dock = container.querySelector('.tal-snippet > .tal-snippet__run-dock');
    const float = dock?.querySelector('.snippet-run-float');
    expect(dock?.classList.contains('tal-snippet__run-dock--float')).toBe(true);
    expect(float).toBeTruthy();
    expect(trigger).toBe(float);
  });

  it('seats the launcher in a footer bar when a Run page target is known', async () => {
    const { container } = render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="test-snip-run-bar"
        onOpenRunPage={() => {}}
      />,
    );
    await screen.findByRole('button', { name: /edit & run/i });
    const dock = container.querySelector('.tal-snippet > .tal-snippet__run-dock');
    expect(dock?.classList.contains('tal-snippet__run-dock--float')).toBe(false);
  });

  it('omits the launcher when the caller supplies its own', () => {
    const { container } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-no-run" runLauncher={false} />,
    );
    expect(container.querySelector('.snippet-run-float')).toBeNull();
    expect(container.querySelector('.tal-snippet__run-dock')).toBeNull();
  });

  it('forwards the full Run workspace action to the launcher', async () => {
    const onOpenRunPage = vi.fn();
    render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="test-snip-run-page"
        onOpenRunPage={onOpenRunPage}
      />,
    );

    fireEvent.click(await screen.findByRole('button', { name: /edit & run/i }));
    const menu = await screen.findByRole('menu', { name: 'Edit & Run actions' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: /open run workspace/i }));
    expect(onOpenRunPage).toHaveBeenCalledTimes(1);
  });

  it('renders caller dock controls in the sticky run dock', async () => {
    const { container } = render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="test-snip-dock"
        dock={<span data-testid="extra-dock">pager</span>}
      />,
    );
    await screen.findByRole('button', { name: /edit & run/i });
    const dock = container.querySelector('.tal-snippet > .tal-snippet__run-dock');
    expect(dock).toBeTruthy();
    expect(dock?.classList.contains('tal-snippet__run-dock--float')).toBe(false);
    expect(dock?.querySelector('[data-testid="extra-dock"]')).toBeTruthy();
    expect(dock?.querySelector('.snippet-run-float')).toBeTruthy();
  });

  it('enlarges into a dialog and back without losing the typing session', async () => {
    const dispose = vi.spyOn(typeAlongSession, 'disposeSession');
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-enlarge" />);
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    fireEvent.focus(surface);
    fireEvent.keyDown(surface, { key: 'x' });
    // Session notifications are microtask-deferred.
    await waitFor(() => expect(surface.getAttribute('aria-label')).toMatch(/1 mistake/));

    fireEvent.click(screen.getByRole('button', { name: 'Enlarge type-along' }));
    const dialog = screen.getByRole('dialog', { name: 'Type-along' });
    const enlarged = within(dialog).getByRole('textbox', { name: /type the code/i });
    expect(enlarged.getAttribute('aria-label')).toMatch(/1 mistake/);
    expect(dialog.querySelector('.tal-snippet--enlarged.tal-snippet--fill')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Exit enlarged view' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Exit enlarged view' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(
      screen.getByRole('textbox', { name: /type the code/i }).getAttribute('aria-label'),
    ).toMatch(/1 mistake/);
    expect(dispose).not.toHaveBeenCalled();
  });

  it('steps out of the enlarged view when Quick Scratch opens over it', () => {
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-enlarge-scratch" />);
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge type-along' }));
    expect(screen.getByRole('dialog')).toBeTruthy();

    act(() => openQuickScratch());
    expect(screen.queryByRole('dialog')).toBeNull();
    act(() => closeQuickScratch());
  });

  it('leaves the enlarge control out when the caller opts out', () => {
    render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="test-snip-no-enlarge"
        enlargeable={false}
      />,
    );
    expect(screen.queryByRole('button', { name: 'Enlarge type-along' })).toBeNull();
  });

  // itemId here is a persistence key the embedding surface prefixed; the
  // catalog cannot resolve it, and an unresolvable id verdicts OPEN. The
  // launcher must be handed the curriculum item instead.
  it('gates its run launcher on the curriculum item, not the persistence key', async () => {
    gateProbe.askedFor = '';
    render(
      <TypeAlongSnippet
        code={SAMPLE}
        lang="go"
        itemId="aside-two-sum"
        curriculumItemId="two-sum"
      />,
    );
    await screen.findByRole('button', { name: /edit & run/i });
    expect(gateProbe.askedFor).toBe('two-sum');
  });

  it('derives the gate item from a prefixed key when no curriculum id is passed', async () => {
    gateProbe.askedFor = '';
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="copy-binary-search" />);
    await screen.findByRole('button', { name: /edit & run/i });
    expect(gateProbe.askedFor).toBe('binary-search');
  });

  it('renders an Analyze button in the footer dock that opens runtime and method insights', () => {
    const code = [
      'func twoSum(nums []int, target int) []int {',
      '  seen := make(map[int]int)',
      '  for i, v := range nums {',
      '    seen[v] = i',
      '  }',
      '  return nil',
      '}',
    ].join('\n');
    const { container } = render(
      <TypeAlongSnippet code={code} lang="go" itemId="test-snip-analyze" />,
    );
    const dock = container.querySelector('.tal-snippet__run-dock');
    expect(dock).toBeTruthy();
    const analyzeBtn = within(dock as HTMLElement).getByRole('button', { name: 'Analyze code' });
    fireEvent.click(analyzeBtn);

    const dialog = screen.getByRole('dialog', { name: 'Analyze code' });
    expect(within(dialog).getByText('Hash lookup')).toBeTruthy();
    expect(within(dialog).getAllByText('O(n)')).toHaveLength(2);
    expect(within(dialog).getByText('twoSum()')).toBeTruthy();
    expect(within(dialog).getByText('make()')).toBeTruthy();
  });

  it('locks the Analyze button and prompts for upgrade when code insights are plan-held', () => {
    insights.allowed = false;
    insights.request.mockReturnValue(false);
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-analyze-locked" />);
    const lockedBtn = screen.getByRole('button', { name: 'Analyze code (locked)' });
    fireEvent.click(lockedBtn);
    expect(insights.request).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'Analyze code' })).toBeNull();
  });

  it('renders a hover-revealed Copy code button on the surface that copies the snippet source', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-copy" />);
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    const copyBtn = within(surface).getByRole('button', { name: 'Copy code' });
    expect(copyBtn.classList.contains('tal-copy-code')).toBe(true);

    await act(async () => {
      fireEvent.click(copyBtn);
    });
    expect(writeText).toHaveBeenCalledWith(SAMPLE);
    expect(within(surface).getByRole('button', { name: 'Code copied' })).toBeTruthy();
  });

  it('creates no session from a render that never commits', () => {
    const ensure = vi.spyOn(typeAlongSession, 'ensureSession');
    renderToString(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="snip-uncommitted" />);
    expect(ensure).not.toHaveBeenCalled();
  });

  it('renders an empty fallback without creating a typing session', () => {
    const ensure = vi.spyOn(typeAlongSession, 'ensureSession');
    const { container } = render(<TypeAlongSnippet code="   " lang="go" itemId="empty" />);
    expect(container.querySelector('.tal-snippet--empty')).toBeTruthy();
    expect(container.querySelector('.tal-root--embed')).toBeNull();
    expect(ensure).not.toHaveBeenCalled();
  });
});

describe('TypeAlongSnippet start point and practice', () => {
  afterEach(() => typeAlongSession.patchPrefs({ lineNumbers: false }));

  it('starts from a line number in the gutter, leaving the lines above as given', async () => {
    typeAlongSession.patchPrefs({ lineNumbers: true });
    const { container } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-gutter" />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Start typing from line 2' }));

    await screen.findByText(/typing from/i);
    expect(screen.getByText('line 2')).toBeTruthy();
    expect(container.querySelector('[data-line="0"]')?.classList).toContain('tal-line--given');
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    for (const key of 'returna+b}') fireEvent.keyDown(surface, { key });
    await waitFor(() => expect(surface.getAttribute('aria-label')).toMatch(/100% done/));
  });

  it('opens the practice panel and starts from a line in its strip', async () => {
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-panel" />);
    fireEvent.click(screen.getByRole('button', { name: /practice|where to start/i }));
    const panel = await screen.findByRole('region', { name: 'Practice' });
    expect(within(panel).getByRole('button', { name: 'From the top' })).toBeTruthy();

    fireEvent.click(within(panel).getByRole('button', { name: /start from line 3/i }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Practice' })).toBeNull());
    expect(await screen.findByText('line 3')).toBeTruthy();
  });

  it('picks a span from the keyboard and drills just those lines', async () => {
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-pick" />);
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    fireEvent.keyDown(surface, { key: 'g', ctrlKey: true });
    expect(await screen.findByText('line 1 to the end')).toBeTruthy();

    // Typing keys belong to the picker while it is open.
    fireEvent.keyDown(surface, { key: 'f' });
    fireEvent.keyDown(surface, { key: 'ArrowDown', shiftKey: true });
    expect(await screen.findByText('lines 1–2')).toBeTruthy();
    fireEvent.keyDown(surface, { key: 'Enter' });

    expect(await screen.findByText(/drilling/i)).toBeTruthy();
    expect(surface.getAttribute('aria-label')).toMatch(/0 mistakes/);
  });

  it('counts whole runs and the share of lines typed on the header chip', async () => {
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-record" />);
    const surface = screen.getByRole('textbox', { name: /type the code/i });
    for (const key of 'funcadd(a,bint)int{returna+b}') fireEvent.keyDown(surface, { key });
    expect(
      await screen.findByRole('button', { name: 'Practice: typed 1 time, 100% of lines' }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /practice: typed/i }));
    const panel = await screen.findByRole('region', { name: 'Practice' });
    expect(within(panel).getByText('full run')).toBeTruthy();
    expect(within(panel).getByText('100%')).toBeTruthy();
    expect(within(panel).getByRole('button', { name: 'Reset record' })).toBeTruthy();
  });

  it('closes the picker on Escape without leaving the enlarged view', async () => {
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="test-snip-pick-esc" />);
    fireEvent.click(screen.getByRole('button', { name: 'Enlarge type-along' }));
    const dialog = screen.getByRole('dialog', { name: 'Type-along' });
    const surface = within(dialog).getByRole('textbox', { name: /type the code/i });
    fireEvent.keyDown(surface, { key: 'g', ctrlKey: true });
    await within(dialog).findByText('line 1 to the end');

    fireEvent.keyDown(surface, { key: 'Escape' });
    await waitFor(() => expect(within(dialog).queryByText('line 1 to the end')).toBeNull());
    expect(screen.getByRole('dialog', { name: 'Type-along' })).toBeTruthy();
  });
});

describe('TypeAlongSnippet practice gate', () => {
  it('withholds the typing surface from a locked viewer and banks nothing', () => {
    gateProbe.access = { state: 'locked', reason: 'plan' };
    const ensure = vi.spyOn(typeAlongSession, 'ensureSession');

    const { container } = render(
      <TypeAlongSnippet code={SAMPLE} lang="go" itemId="two-sum-sorted" />,
    );

    expect(screen.getByTestId('typealong-snippet-locked')).toBeTruthy();
    expect(container.textContent).not.toContain('func');
    expect(container.textContent).not.toContain('return');
    // No keyboard surface, so nothing can be typed…
    expect(screen.queryByRole('textbox', { name: /type the code/i })).toBeNull();
    // …and no session, so recordTypeAlongProgress can never fire against the
    // real catalog item and inflate a course-completion gate.
    expect(ensure).not.toHaveBeenCalled();
  });

  it('keeps the drill live for an entitled viewer', () => {
    gateProbe.access = { state: 'open' };
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="two-sum-sorted" />);
    expect(screen.getByRole('textbox', { name: /type the code/i })).toBeTruthy();
    expect(screen.queryByTestId('typealong-snippet-locked')).toBeNull();
  });

  it('asks the gate about the curriculum item, not the persistence key', () => {
    gateProbe.access = { state: 'open' };
    render(<TypeAlongSnippet code={SAMPLE} lang="go" itemId="aside-two-sum-sorted" />);
    expect(gateProbe.askedFor).toBe('two-sum-sorted');
  });
});
