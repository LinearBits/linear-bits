// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/store/storageKeys';

type State = { status: string; data: unknown; reason: string | null };

const { gate, tools, calls, insights } = vi.hoisted(() => ({
  gate: { current: 'open' },
  tools: { current: {} as Record<string, State> },
  calls: [] as Array<[string, unknown]>,
  insights: {
    allowed: true,
    planName: 'Pro',
    request: vi.fn(() => false),
  },
}));

const copyText = vi.hoisted(() => vi.fn(async (_text: string) => true));
vi.mock('@/platform/clipboard', () => ({ copyText }));

vi.mock('@/hooks/useMlInsight', () => ({
  useMlGate: () => ({ gate: gate.current, owner: gate.current === 'open' ? 'u1' : null }),
  useMlTool: (module: string, payload: unknown) => {
    calls.push([module, payload]);
    return tools.current[module] ?? { status: 'loading', data: null, reason: null };
  },
}));

vi.mock('@/surfaces/learning/learn/premium/useProCodeInsights', () => ({
  useProCodeInsights: () => ({
    allowed: insights.allowed,
    planName: insights.planName,
    requestAccess: insights.request,
  }),
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => ({
    canMark: true,
    canSave: true,
    needsSignIn: false,
    planUnresolved: false,
    requireAccount: () => true,
  }),
}));

import { CodeInsightPopover, SnippetAnalyzePopover } from './CodeInsightPopover';
import { approachLabel, canonicalLang } from '@/hooks/codeInsight';

const ready = (data: unknown): State => ({ status: 'ready', data, reason: null });

function openPanel(
  code = 'def f(xs):\n  return sorted(xs)',
  lang = 'java',
  props: { lastRunMs?: number | null; onJump?: (line: number) => void } = {},
) {
  render(<CodeInsightPopover code={code} lang={lang} {...props} />);
  fireEvent.click(screen.getByRole('button', { name: /Analyze code/ }));
}

describe('CodeInsightPopover', () => {
  beforeEach(() => {
    localStorage.clear();
    gate.current = 'open';
    tools.current = {};
    calls.length = 0;
    insights.allowed = true;
    insights.planName = 'Pro';
    insights.request.mockReset();
    insights.request.mockImplementation(() => insights.allowed);
  });

  afterEach(() => {
    cleanup();
  });

  it('hides the trigger for guests', () => {
    gate.current = 'guest';
    const { container } = render(<CodeInsightPopover code="x = 1" lang="python" />);
    expect(container.firstChild).toBeNull();
    expect(calls).toEqual([]);
  });

  it('asks nothing until the popover opens', () => {
    render(<CodeInsightPopover code="x = 1" lang="python" />);
    expect(calls).toEqual([]);
  });

  it('shows approach, complexity, runtime drivers, functions, methods used, and a language mismatch', () => {
    const onJump = vi.fn();
    tools.current = {
      approach: ready({
        approach: 'two_pointers',
        confidence: 0.72,
        top: [],
        signals: ['while lo < hi', 'lo += 1'],
      }),
      complexity: ready({
        time: 'O(n log n)',
        confidence: 0.81,
        top: [],
        space: 'O(1)',
      }),
      codelang: ready({ lang: 'python', confidence: 0.94, top: [] }),
    };
    openPanel('def f(xs):\n  return sorted(xs)', 'java', { lastRunMs: 14, onJump });

    expect(calls).toContainEqual([
      'approach',
      { code: 'def f(xs):\n  return sorted(xs)', lang: 'java' },
    ]);
    expect(calls).toContainEqual(['codelang', { code: 'def f(xs):\n  return sorted(xs)' }]);
    expect(screen.getByText('Two pointers')).toBeTruthy();
    expect(screen.getByText('O(n log n)')).toBeTruthy();
    expect(screen.getByText('O(1)')).toBeTruthy();
    expect(screen.getByText('14ms')).toBeTruthy();
    expect(screen.getByText('sorting')).toBeTruthy();
    expect(screen.getByText('sorted()')).toBeTruthy();
    expect(screen.getByText(/Looks like Python, but the editor is set to/).textContent).toContain(
      'Java',
    );
    expect(screen.getByText('Signals: while lo < hi · lo += 1')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Machine learning' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /f\(\)\s*L1/ }));
    expect(onJump).toHaveBeenCalledWith(1);
  });

  it('expands the outline and copies an analysis without source text', async () => {
    const off = { status: 'unavailable', data: null, reason: 'pad_unconfigured' };
    tools.current = { approach: off, complexity: off, codelang: off };
    const code = Array.from(
      { length: 7 },
      (_, i) => `def task${i}():\n  return sorted([41, 52])`,
    ).join('\n');
    openPanel(code, 'python');
    expect(screen.queryByText('task6()')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show 1 more functions' }));
    expect(screen.getByText('task6()')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Show fewer functions' }));
    expect(screen.queryByText('task6()')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Copy analysis' }));
    await waitFor(() => expect(screen.getByText('Copied analysis')).toBeTruthy());
    expect(copyText.mock.calls.at(-1)?.[0]).toContain('task6');
    expect(copyText.mock.calls.at(-1)?.[0]).not.toContain('41, 52');
  });

  it('keeps analysis on the requested snapshot until explicitly refreshed', () => {
    const off = { status: 'unavailable', data: null, reason: 'pad_unconfigured' };
    tools.current = { approach: off, complexity: off, codelang: off };
    const view = render(<CodeInsightPopover code="def old(): pass" lang="python" />);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze code' }));
    const code = 'def fresh(): pass';
    view.rerender(<CodeInsightPopover code={code} lang="python" />);
    expect(screen.getByText('old()')).toBeTruthy();
    expect(calls).not.toContainEqual(['codelang', { code }]);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze current code' }));
    expect(calls).toContainEqual(['codelang', { code }]);
    expect(screen.getByText('fresh()')).toBeTruthy();
    expect(screen.queryByText('old()')).toBeNull();
  });

  it('falls back to static method and complexity analysis when ML tools are unavailable', () => {
    const off = { status: 'unavailable', data: null, reason: 'pad_unconfigured' };
    tools.current = { approach: off, complexity: off, codelang: off };
    openPanel('def f(xs):\n  return sorted(xs)', 'python');

    expect(screen.getByText('Sort first')).toBeTruthy();
    expect(screen.getByText('O(n log n)')).toBeTruthy();
    expect(screen.getByText('f()')).toBeTruthy();
    expect(screen.getByText('sorted()')).toBeTruthy();
    // A static read alone is not a model answer, so it wears no ML mark.
    expect(screen.queryByRole('img', { name: 'Machine learning' })).toBeNull();
  });

  it('says so quietly when every tool is unavailable and static structure is empty', () => {
    const off = { status: 'unavailable', data: null, reason: 'pad_unconfigured' };
    tools.current = { approach: off, complexity: off, codelang: off };
    openPanel('x = 1', 'python');
    expect(screen.getByText('Analysis is unavailable right now.')).toBeTruthy();
  });

  it('does not spend a request on empty code', () => {
    openPanel('   ');
    expect(screen.getByText('Write some code to analyze.')).toBeTruthy();
    expect(calls.every(([, payload]) => payload === null)).toBe(true);
  });
});

describe('SnippetAnalyzePopover', () => {
  beforeEach(() => {
    localStorage.clear();
    gate.current = 'open';
    const off = { status: 'unavailable', data: null, reason: 'pad_unconfigured' };
    tools.current = { approach: off, complexity: off, codelang: off };
    calls.length = 0;
    insights.allowed = true;
    insights.request.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('opens an upward popover on a snippet and reads the latest stored run time', () => {
    localStorage.setItem(
      STORAGE_KEYS.LESSON_RUN_HISTORY('snip-two-sum', 'lesson-go'),
      JSON.stringify([
        {
          id: 'r1',
          at: 1000,
          outcome: 'pass',
          timeMs: 19,
          stdout: '[0 1]',
          stderr: '',
          stdin: '',
          code: 'func twoSum() {}',
        },
      ]),
    );
    const code = [
      'func twoSum(nums []int, target int) []int {',
      '  seen := make(map[int]int)',
      '  for i, v := range nums {',
      '    seen[v] = i',
      '  }',
      '  return nil',
      '}',
    ].join('\n');
    render(<SnippetAnalyzePopover code={code} lang="go" itemId="snip-two-sum" />);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze code' }));

    expect(screen.getByRole('dialog', { name: 'Analyze code' })).toBeTruthy();
    expect(screen.getByText('Hash lookup')).toBeTruthy();
    expect(screen.getAllByText('O(n)')).toHaveLength(2);
    expect(screen.getByText('19ms')).toBeTruthy();
    expect(screen.getByText('1 loop')).toBeTruthy();
    expect(screen.getByText('twoSum()')).toBeTruthy();
    expect(screen.getByText('make()')).toBeTruthy();
    expect(screen.getByText('hash map')).toBeTruthy();
  });

  it('closes the snippet panel when access changes and requires a fresh click to analyze again', () => {
    const view = render(<SnippetAnalyzePopover code="def old(): pass" lang="python" />);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze code' }));
    expect(screen.getByRole('dialog', { name: 'Analyze code' })).toBeTruthy();
    const next = <SnippetAnalyzePopover code="def fresh(): pass" lang="python" />;
    view.rerender(next);
    expect(screen.getByRole('button', { name: 'Analyze current code' })).toBeTruthy();
    calls.length = 0;
    insights.allowed = false;
    view.rerender(<SnippetAnalyzePopover code="def fresh(): pass" lang="python" />);
    expect(screen.queryByRole('dialog', { name: 'Analyze code' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Analyze current code' })).toBeNull();
    const locked = screen.getByRole('button', { name: 'Analyze code (locked)' });
    expect(locked.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(locked);
    expect(insights.request).toHaveBeenCalledTimes(1);
    insights.allowed = true;
    view.rerender(<SnippetAnalyzePopover code="def fresh(): pass" lang="python" />);
    expect(screen.queryByRole('dialog', { name: 'Analyze code' })).toBeNull();
    expect(calls).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze code' }));
    expect(calls).toContainEqual(['codelang', { code: 'def fresh(): pass' }]);
  });

  it('routes locked clicks through useProCodeInsights', () => {
    insights.allowed = false;
    render(<SnippetAnalyzePopover code="func main() {}" lang="go" itemId="snip-locked" />);
    fireEvent.click(screen.getByRole('button', { name: 'Analyze code (locked)' }));
    expect(insights.request).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog', { name: 'Analyze code' })).toBeNull();
  });
});

describe('code insight helpers', () => {
  it('normalises language ids and approach labels', () => {
    expect(canonicalLang('JS')).toBe('javascript');
    expect(canonicalLang('golang')).toBe('go');
    expect(canonicalLang(undefined)).toBe('');
    expect(approachLabel('dynamic_programming')).toBe('Dynamic programming');
    expect(approachLabel('sliding_window')).toBe('Sliding window');
    expect(approachLabel('bfs')).toBe('BFS');
  });
});
