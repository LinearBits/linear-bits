// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type State = { status: string; data: unknown; reason: string | null };

const { gate, tools, calls } = vi.hoisted(() => ({
  gate: { current: 'open' },
  tools: { current: {} as Record<string, State> },
  calls: [] as Array<[string, unknown]>,
}));

vi.mock('@/hooks/useMlInsight', () => ({
  useMlGate: () => ({ gate: gate.current, owner: gate.current === 'open' ? 'u1' : null }),
  useMlTool: (module: string, payload: unknown) => {
    calls.push([module, payload]);
    if (payload === null) return { status: 'idle', data: null, reason: null };
    return tools.current[module] ?? { status: 'loading', data: null, reason: null };
  },
}));

import { RunSolutionInsight, resetSolutionInsightMemoryForTests } from './RunSolutionInsight';

const ready = (data: unknown): State => ({ status: 'ready', data, reason: null });
const off: State = { status: 'unavailable', data: null, reason: 'pad ML service not configured' };

const CODE = 'for i in range(n):\n  for j in range(n):\n    pass';

function answer(time: string, approach = 'two_pointers', confidence = 0.9) {
  tools.current = {
    approach: ready({ approach, confidence, top: [], signals: [] }),
    complexity: ready({
      time,
      confidence,
      top: [],
      space: null,
    }),
    codelang: ready({ lang: 'python', confidence: 0.99, top: [] }),
  };
}

function asked(module: string) {
  return calls.filter(([name, payload]) => name === module && payload !== null);
}

describe('RunSolutionInsight', () => {
  beforeEach(() => {
    gate.current = 'open';
    tools.current = {};
    calls.length = 0;
    resetSolutionInsightMemoryForTests();
  });

  it('renders nothing and asks nothing for a guest', () => {
    gate.current = 'closed';
    answer('O(n^2)');
    const { container } = render(<RunSolutionInsight code={CODE} lang="python" />);
    expect(container.firstChild).toBeNull();
    expect(asked('approach')).toEqual([]);
  });

  it('compares the passing code with the reference bound without leaving the results', () => {
    answer('O(n^2)');
    render(<RunSolutionInsight code={CODE} lang="py" referenceTime="O(n)" />);

    const line = screen.getByTestId('run-solution-insight');
    expect(line.textContent).toContain('Your solution reads as Two pointers in O(n²) time');
    expect(line.textContent).toContain('the reference runs in O(n).');
    expect(line.textContent).toContain('Estimated from the code, not measured.');
    // A link would open the Reference toggle, which clears the green suite report.
    expect(screen.queryByRole('button', { name: 'See the reference' })).toBeNull();
    // The same bodies the Analyze popover sends, the language tool included, so
    // opening it after the pass is a cache hit.
    expect(asked('approach')[0]?.[1]).toEqual({ code: CODE, lang: 'python' });
    expect(asked('complexity')[0]?.[1]).toEqual({ code: CODE, lang: 'python' });
    expect(asked('codelang')[0]?.[1]).toEqual({ code: CODE });
  });

  it('says so when the bound matches, and reads the bound alone without a reference', () => {
    answer('O(n)');
    const { unmount } = render(
      <RunSolutionInsight code={CODE} lang="python" referenceTime="O(n)" />,
    );
    expect(screen.getByTestId('run-solution-insight').textContent).toContain(
      'the same bound as the reference.',
    );
    unmount();

    resetSolutionInsightMemoryForTests();
    render(<RunSolutionInsight code={CODE} lang="python" />);
    expect(screen.getByTestId('run-solution-insight').textContent).toContain('in O(n) time.');
  });

  it('stays quiet while loading, when the route is closed, and for low-confidence guesses', () => {
    const { rerender } = render(<RunSolutionInsight code={CODE} lang="python" />);
    expect(screen.queryByTestId('run-solution-insight')).toBeNull();

    tools.current = { approach: off, complexity: off, codelang: off };
    rerender(<RunSolutionInsight code={`${CODE}\n# 2`} lang="python" />);
    expect(screen.queryByTestId('run-solution-insight')).toBeNull();

    answer('O(n^2)', 'two_pointers', 0.3);
    rerender(<RunSolutionInsight code={`${CODE}\n# 3`} lang="python" />);
    expect(screen.queryByTestId('run-solution-insight')).toBeNull();
  });

  it('asks once per passing snapshot and keeps a dismissal for that snapshot', () => {
    answer('O(n^2)');
    const first = render(<RunSolutionInsight code={CODE} lang="python" />);
    expect(screen.getByTestId('run-solution-insight')).toBeTruthy();
    first.unmount();

    // The same code passes again: shown from memory, no new request.
    calls.length = 0;
    const second = render(<RunSolutionInsight code={`${CODE}\n`} lang="python" />);
    expect(screen.getByTestId('run-solution-insight')).toBeTruthy();
    expect(asked('approach')).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss the solution estimate' }));
    expect(screen.queryByTestId('run-solution-insight')).toBeNull();
    second.unmount();

    render(<RunSolutionInsight code={CODE} lang="python" />);
    expect(screen.queryByTestId('run-solution-insight')).toBeNull();

    // An edited solution is a new snapshot and is read afresh.
    calls.length = 0;
    render(<RunSolutionInsight code={`${CODE}\nprint(1)`} lang="python" />);
    expect(asked('approach')).toHaveLength(1);
  });
});
