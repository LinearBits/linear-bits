/**
 * @vitest-environment happy-dom
 */
import { render, screen } from '@testing-library/react';
import { fireEvent, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ProblemBriefPoint } from '@/content/problemBriefs';
import { CodeStudioContentContext } from '@/surfaces/learning/learn/studio/hooks/codeStudioContextStore';
import { BriefStatements, ProblemCaseIo } from './ProblemBriefBody';
import { BriefGuidedText } from './BriefGuidedText';

const POINTS: ProblemBriefPoint[] = [
  { kind: 'description', label: 'Description', text: 'Count the ways to reach stair n.' },
  { kind: 'notes', label: 'Notes', text: 'Each landing depends on the previous two.' },
  {
    kind: 'equation',
    label: 'Equation',
    text: 'dp[i] = dp[i - 1] + dp[i - 2]',
    code: true,
  },
];

function equationByText(text: string) {
  return screen.getByText((_, node) => {
    return node?.tagName === 'CODE' && (node.textContent ?? '') === text;
  });
}

describe('BriefStatements', () => {
  it('gives inline expressions a soft color in description prose', () => {
    const { container } = render(
      <BriefStatements
        points={[
          {
            kind: 'description',
            label: 'Recognize It',
            text: 'When k>0, use (j − i) × min(height[i], height[j]) for the area.',
          },
        ]}
      />,
    );

    const math = [...container.querySelectorAll('.problem-brief-inline-math')].map(
      (node) => node.textContent,
    );
    expect(math).toEqual(['k>0', '(j − i) × min(height[i], height[j])']);
  });

  it('replaces mnemonic animal nouns with inline pictograph icons', () => {
    render(
      <BriefStatements
        points={[
          {
            kind: 'description',
            label: 'Recognize It',
            text: 'Race a tortoise and hare through numbered doors.',
          },
        ]}
      />,
    );

    expect(screen.getByRole('img', { name: 'tortoise' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'hare' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'doors' })).toBeTruthy();
    expect(screen.queryByText('tortoise')).toBeNull();
    expect(screen.getByText(/Race a/)).toBeTruthy();
  });

  it('renders ordered, labelled timeline points with spaced equations as code', () => {
    render(<BriefStatements points={POINTS} />);

    expect(screen.getByRole('list', { name: 'Problem brief' })).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText('Description')).toBeTruthy();
    expect(screen.getByText('Notes')).toBeTruthy();
    expect(screen.getByText('Equation')).toBeTruthy();
    const equation = equationByText('dp[i] = dp[i − 1] + dp[i − 2]');
    expect(equation.tagName).toBe('CODE');
    expect(equation.className).toContain('problem-brief-timeline__code--equation');
    expect(equation.querySelector('[data-eq-kind="lhs"]')?.textContent).toBe('dp');
    expect(equation.querySelector('[data-eq-kind="op"]')?.textContent).toBe('=');
    expect(equation.querySelectorAll('[data-eq-kind="ident"]').length).toBeGreaterThan(0);
  });

  it('pretty-spaces glued bitwise equations', () => {
    render(
      <BriefStatements
        points={[
          {
            kind: 'equation',
            label: 'Equation',
            text: 'rightBit = x&-x',
            code: true,
          },
        ]}
      />,
    );

    expect(equationByText('rightBit = x & −x').tagName).toBe('CODE');
  });

  it('renders Applications as the timeline item under Watch Out', () => {
    render(
      <BriefStatements
        points={[
          {
            kind: 'pitfall',
            label: 'Watch Out',
            text: 'Skipping repeats only on the anchor records the same trio twice.',
          },
          {
            kind: 'applications',
            label: 'Applications',
            text: 'Ledger cleanup: list every distinct trio of line items that nets to zero, once each.',
          },
        ]}
      />,
    );

    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0]?.getAttribute('data-brief-kind')).toBe('pitfall');
    expect(items[1]?.getAttribute('data-brief-kind')).toBe('applications');
    expect(within(items[1]!).getByText('Applications')).toBeTruthy();
    expect(within(items[1]!).getByText(/Ledger cleanup/)).toBeTruthy();
  });

  it('omits the timeline when no points exist', () => {
    const { container } = render(<BriefStatements points={[]} />);
    expect(container.childElementCount).toBe(0);
  });

  it('renders remember recipes as a compact jigsaw of step pieces', () => {
    render(
      <BriefStatements
        points={[
          {
            kind: 'recipe',
            label: 'Remember',
            text: 'xor 1..n and arr; rightBit=x&-x; xor each bucket; nums[x-1]==x decides order',
            code: true,
          },
        ]}
      />,
    );

    expect(screen.getByText('Remember')).toBeTruthy();
    const cluster = screen.getByRole('group', { name: 'Recall recipe steps' });
    const stage = cluster.querySelector('.recipe-recall-canvas__stage');
    expect(stage?.getAttribute('data-step-count')).toBe('4');
    expect(stage?.getAttribute('data-layout')).toBe('jigsaw');
    expect(cluster.querySelectorAll('.recipe-recall-node')).toHaveLength(4);
    expect(cluster.querySelectorAll('.recipe-recall-piece__shape')).toHaveLength(4);
    expect(cluster.querySelectorAll('.recipe-recall-canvas__edge')).toHaveLength(0);
    expect(within(cluster).getByText('01')).toBeTruthy();
    expect(within(cluster).getByText('04')).toBeTruthy();
    expect(cluster.querySelectorAll('.recipe-recall-node__bead')).toHaveLength(4);
    expect(within(cluster).getByText('rightBit = x & -x')).toBeTruthy();
    expect(within(cluster).getByText('xor each bucket')).toBeTruthy();
    expect(screen.queryByText(/xor 1\.\.n and arr; rightBit/)).toBeNull();
  });

  it('renders bounds as a compact chip row', () => {
    render(
      <BriefStatements
        points={[
          {
            kind: 'description',
            label: 'Recognize It',
            text: 'Two sorted arrays must produce the values they have in common.',
          },
          {
            kind: 'constraints',
            label: 'Bounds',
            text: '1 ≤ n, m ≤ 10⁴ · both arrays sorted ↑',
            items: ['1 ≤ n, m ≤ 10⁴', 'both arrays sorted ↑', '−10⁹ ≤ aᵢ, bⱼ ≤ 10⁹'],
          },
        ]}
      />,
    );

    expect(screen.getByText('Bounds')).toBeTruthy();
    const bounds = screen.getByRole('list', { name: 'Input bounds' });
    expect(bounds.className).toContain('problem-brief-bounds');
    expect(within(bounds).getByText('1 ≤ n, m ≤ 10⁴')).toBeTruthy();
    expect(within(bounds).getByText('both arrays sorted ↑')).toBeTruthy();
    expect(within(bounds).getByText('−10⁹ ≤ aᵢ, bⱼ ≤ 10⁹')).toBeTruthy();
    expect(bounds.querySelectorAll('.problem-brief-bounds__chip')).toHaveLength(3);

    fireEvent.mouseEnter(within(bounds).getByText('−10⁹ ≤ aᵢ, bⱼ ≤ 10⁹').closest('li')!);
    expect(
      screen.getByRole('dialog', { name: 'Integer limits for −10⁹ ≤ aᵢ, bⱼ ≤ 10⁹' }),
    ).toBeTruthy();
  });

  it('places Notes and Remember side by side when both exist', () => {
    render(
      <BriefStatements
        points={[
          {
            kind: 'description',
            label: 'Description',
            text: 'Find the duplicate and missing values.',
          },
          { kind: 'notes', label: 'Notes', text: 'XOR splits the pair into two buckets.' },
          {
            kind: 'equation',
            label: 'Equation',
            text: 'rightBit = x & -x',
            code: true,
          },
          {
            kind: 'recipe',
            label: 'Remember',
            text: 'xor 1..n and arr; rightBit=x&-x; xor each bucket',
            code: true,
          },
        ]}
      />,
    );

    const pair = screen.getByRole('group', { name: 'Notes and Remember' });
    expect(pair.className).toContain('problem-brief-timeline__pair');
    expect(within(pair).getByText('Notes')).toBeTruthy();
    expect(within(pair).getByText('Remember')).toBeTruthy();
    expect(within(pair).getByText('XOR splits the pair into two buckets.')).toBeTruthy();
    expect(screen.getByText('Equation')).toBeTruthy();
    const timeline = screen.getByRole('list', { name: 'Problem brief' });
    expect(timeline.querySelectorAll(':scope > .problem-brief-timeline__item')).toHaveLength(3);
    expect(timeline.querySelector('.problem-brief-timeline__item--pair')).toBeTruthy();
  });
});

describe('BriefGuidedText', () => {
  it('keeps expression color and word controls in guided mode', () => {
    const text = 'When k>0, use height[i] to update the range.';
    const { container } = render(
      <BriefGuidedText text={text} pointIndex={0} guided marks={new Set()} onToggle={() => {}} />,
    );

    expect(container.textContent).toBe(text);
    expect(container.querySelectorAll('.problem-brief-inline-math').length).toBeGreaterThan(0);
    expect(
      container.querySelector('button.brief-guided-word.problem-brief-inline-math'),
    ).toBeTruthy();
  });
});

/** Rendered value text per port — values are split into syntax-token spans. */
function ioValues(kind: 'input' | 'output'): string[] {
  return [...document.querySelectorAll(`.example-io-node--${kind} .example-io-value`)].map(
    (node) => node.textContent ?? '',
  );
}

describe('ProblemCaseIo', () => {
  it('reads · inside a tree array as an empty slot, not a field separator', () => {
    render(<ProblemCaseIo input="[1,2,3,·,5,·,4]" output="[1, 3, 4]" />);
    // Splitting on every · rendered `"[1,2,3,"`, `,5,` and `,4]` as three rows.
    expect(ioValues('input').join(' ')).not.toContain('"[1,2,3,');
    expect(ioValues('input').join(' ')).toMatch(/1, 2, 3, null, 5, null, 4/);
  });

  it('renders input and output as two interlocked jigsaw pieces', () => {
    render(<ProblemCaseIo input={{ nums: [1, 2, 3], target: 4 }} output={2} />);

    const group = screen.getByRole('group', { name: 'Example input/output' });
    expect(within(group).getByText('Input')).toBeTruthy();
    expect(within(group).getByText('Output')).toBeTruthy();
    expect(group.querySelectorAll('.example-io-node')).toHaveLength(2);
    expect(group.querySelector('.example-io-piece--input .puzzle-piece')).toBeTruthy();
    expect(group.querySelector('.example-io-piece--output .puzzle-piece')).toBeTruthy();
    expect(
      [...group.querySelectorAll('.example-io-piece')].map((piece) =>
        piece.getAttribute('data-latched'),
      ),
    ).toEqual(['true', 'true']);
    expect(group.querySelector('.example-io-canvas__flow')?.getAttribute('data-edge-count')).toBe(
      '1',
    );
    expect(screen.queryByText('nums')).toBeNull();
    expect(ioValues('input')).toEqual(['[1, 2, 3]', '4']);
    expect(ioValues('output')).toEqual(['2']);
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Example walkthrough')).toBeNull();
    expect(screen.queryByText(/Object/)).toBeNull();
  });

  it('keeps large or mixed data readable as compact values without var names', () => {
    render(<ProblemCaseIo input={{ mode: 'quick', size: 4, valid: true }} output={2} />);

    expect(screen.getByRole('group', { name: 'Example input/output' })).toBeTruthy();
    expect(screen.queryByText('mode')).toBeNull();
    expect(screen.queryByText('size')).toBeNull();
    expect(screen.queryByText('valid')).toBeNull();
    expect(screen.getByText('quick')).toBeTruthy();
    expect(screen.getByText('4')).toBeTruthy();
    expect(screen.getByText('true')).toBeTruthy();
  });

  it('renders bare arrays as a single dense line without index keys', () => {
    const { container } = render(<ProblemCaseIo input={[1, 2, 2, 4]} output={[0, 1]} />);

    expect(ioValues('input')).toEqual(['[1, 2, 2, 4]']);
    expect(ioValues('output')).toEqual(['[0, 1]']);
    expect(container.querySelector('.example-io-field__key')).toBeNull();
  });

  it('colors value tokens, with brackets keyed by depth', () => {
    const { container } = render(<ProblemCaseIo input="(1+(4+5+2)-3)" output={23} />);

    const input = container.querySelector('.example-io-node--input .example-io-code')!;
    expect(input.textContent).toBe('(1+(4+5+2)-3)');
    expect([...input.querySelectorAll('.io-tok--num')].map((n) => n.textContent)).toEqual([
      '1',
      '4',
      '5',
      '2',
      '3',
    ]);
    expect(
      [...input.querySelectorAll('.io-tok--bracket')].map((n) => n.getAttribute('data-depth')),
    ).toEqual(['0', '1', '1', '0']);
    expect(input.querySelectorAll('.io-tok--op')).toHaveLength(4);
    expect(container.querySelector('.example-io-node--output .io-tok--num')?.textContent).toBe(
      '23',
    );
  });

  it('shows one tab per case and swaps both values on select', async () => {
    const onSelectCase = vi.fn();
    render(
      <ProblemCaseIo
        cases={[
          { id: 'a', input: { mode: 'quick', size: 4, valid: true }, output: 1 },
          { id: 'b', input: { mode: 'full', size: 8, valid: false }, output: 2 },
        ]}
        selectedId="a"
        onSelectCase={onSelectCase}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs.map((tab) => tab.getAttribute('aria-label'))).toEqual(['Case 1', 'Case 2']);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    expect(tabs[0]!.tabIndex).toBe(0);
    expect(tabs[1]!.tabIndex).toBe(-1);
    expect(screen.getByRole('tabpanel').getAttribute('aria-labelledby')).toBe(tabs[0]!.id);
    expect(ioValues('input')).toEqual(['quick', '4', 'true']);

    await fireEvent.keyDown(tabs[0]!, { key: 'ArrowRight' });
    expect(onSelectCase).toHaveBeenCalledWith('b');
    await fireEvent.keyDown(tabs[0]!, { key: 'End' });
    expect(onSelectCase).toHaveBeenLastCalledWith('b');
  });

  it('pretty-prints a nested JSON input whole and can fold it to one line', async () => {
    const employees = (name: string, salary: number) => ({
      employees: [
        { id: 1, name, salary },
        { id: 2, name: `${name} II`, salary: salary + 5 },
      ],
    });
    const { container } = render(
      <ProblemCaseIo
        cases={[
          { id: 'a', input: employees('Joe', 85000), output: 1 },
          { id: 'b', input: employees('Ann', 100), output: 2 },
        ]}
        selectedId="a"
      />,
    );

    const toggle = screen.getByRole('button', { name: 'Pretty-print input' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    const block = container.querySelector('.example-io-node--input .example-io-code--block')!;
    const lines = [...block.querySelectorAll('.example-io-code__text')].map((n) => n.textContent);
    expect(lines[0]).toBe('{');
    expect(lines.join('\n')).not.toContain('…');
    expect(block.querySelector('.io-tok--key')?.textContent).toBe('"employees"');
    expect(block.querySelectorAll('.example-io-code__gutter')).toHaveLength(lines.length);

    await fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(container.querySelector('.example-io-code--block')).toBeNull();
    expect(JSON.parse(ioValues('input')[0]!)).toEqual(employees('Joe', 85000));
  });

  it('offers no format toggle when pretty-printing would not add lines', () => {
    render(<ProblemCaseIo input={[1, 2, 3]} output={6} />);
    expect(screen.queryByRole('button', { name: 'Pretty-print input' })).toBeNull();
  });

  it('renders compact structured shorthand values from input pairs and arrays', () => {
    render(
      <ProblemCaseIo
        input="nums=[2, 7, 11, 15] · target=9 · note=two-sum target"
        output="10"
        label="Example 1"
      />,
    );

    expect(screen.queryByText('nums')).toBeNull();
    expect(document.querySelector('.example-io-field__key')).toBeNull();
    expect(ioValues('input')).toEqual(['[2, 7, 11, 15]', '9', 'two-sum target']);
  });

  it('keeps output visible when explicitly empty', () => {
    render(<ProblemCaseIo input="alpha" output="" />);

    expect(screen.getByText('Output')).toBeTruthy();
    expect(screen.getByText('No output')).toBeTruthy();
  });

  it('formats equation-like inline values as expression code blocks', () => {
    const { container } = render(
      <ProblemCaseIo input="dp[i] = dp[i - 1] + dp[i - 2]" output="fib(i)" />,
    );

    const expression = container.querySelector('.example-io-node--input .example-io-value')!;
    expect(expression.tagName).toBe('CODE');
    expect(expression.textContent).toBe('dp[i] = dp[i - 1] + dp[i - 2]');
    expect(expression.querySelector('.io-tok--ident')?.textContent).toBe('dp');
  });

  it('expands shorthand delimited inputs into readable values', () => {
    render(<ProblemCaseIo input="[2, 7, 11, 15] · t=9" output="pair found" label="Example 1" />);

    expect(screen.queryByText('input')).toBeNull();
    expect(screen.queryByText('t')).toBeNull();
    expect(ioValues('input')).toEqual(['[2, 7, 11, 15]', '9']);
    expect(ioValues('output')).toEqual(['pair found']);
  });

  it('keeps a clear output node when output is absent', () => {
    render(<ProblemCaseIo input="alpha" />);

    const group = screen.getByRole('group', { name: 'Example input/output' });
    expect(group.querySelectorAll('.example-io-node')).toHaveLength(2);
    expect(screen.getByText('Output')).toBeTruthy();
    expect(screen.getByText('No expected output')).toBeTruthy();
  });

  it('optionally hides the empty output node when requested', () => {
    render(<ProblemCaseIo input="alpha" showOutputWhenMissing={false} />);

    const group = screen.getByRole('group', { name: 'Example input/output' });
    expect(group.querySelectorAll('.example-io-node')).toHaveLength(1);
    expect(screen.queryByText('Output')).toBeNull();
    expect(group.querySelector('.example-io-canvas__flow')?.getAttribute('data-edge-count')).toBe(
      '0',
    );
    // A lone piece has nothing to seat into, so it carries no joint.
    expect(group.querySelector('.example-io-piece')?.getAttribute('data-latched')).toBe('false');
  });

  it('describes the answer inside the output piece', () => {
    const { container } = render(
      <ProblemCaseIo
        input={[1, 2, 3]}
        output="8 subsets"
        note="Every element is either in or out, so 3 elements give 2³ = 8 subsets."
      />,
    );

    const note = container.querySelector('.example-io-node--output .example-io-node__note');
    expect(note?.textContent).toBe(
      'Every element is either in or out, so 3 elements give 2³ = 8 subsets.',
    );
    expect(container.querySelector('.example-io-node--input .example-io-node__note')).toBeNull();
  });

  it('labels output notes as reference guidance for an alternative method', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      { lang: 'go', file: 'variants/backtrack.go', text: 'func solve() {}' },
    ];
    const { container } = render(
      <CodeStudioContentContext.Provider
        value={{
          variants,
          active: 1,
          setActive: vi.fn(),
          code: variants[1],
          reference: variants[0]!.text,
          sourceState: 'ready',
          retrySource: vi.fn(),
          hasReassemble: false,
          timeLabel: undefined,
          spaceLabel: undefined,
          streak: 0,
          theme: 'light',
        }}
      >
        <ProblemCaseIo input={[1, 2, 3]} output="8 subsets" note="The reference method branches." />
      </CodeStudioContentContext.Provider>,
    );

    expect(
      container.querySelector('.example-io-node--output .example-io-node__note')?.textContent,
    ).toBe('Reference walkthrough: The reference method branches.');
  });

  it('swaps the description with the selected walkthrough', async () => {
    render(
      <ProblemCaseIo
        cases={[
          { id: 'a', input: [1, 2, 3], output: '8 subsets', note: 'Three elements branch twice.' },
          { id: 'b', input: [1, 2], output: '4 subsets', note: 'Two elements branch once.' },
        ]}
      />,
    );

    expect(screen.getByText('Three elements branch twice.')).toBeTruthy();

    await fireEvent.click(screen.getAllByRole('tab')[1]!);

    expect(screen.getByText('Two elements branch once.')).toBeTruthy();
    expect(screen.queryByText('Three elements branch twice.')).toBeNull();
  });

  it('renders equation-like brief text as code even when no code flag is provided', () => {
    render(
      <BriefStatements
        points={[
          {
            kind: 'equation',
            label: 'Equation',
            text: 'f(n) = f(n - 1) + f(n - 2)',
          },
        ]}
      />,
    );

    const code = equationByText('f(n) = f(n − 1) + f(n − 2)');
    expect(code.tagName).toBe('CODE');
    expect(code.querySelector('[data-eq-kind="fn"]')?.textContent).toBe('f');
    expect(code.querySelector('[data-eq-kind="lhs"]')).toBeNull();
  });

  it.each(['ext-go-leaderboard', 'ext-go-first-thermostat'])(
    'copies only the live stdin for %s and keeps the worked output separate',
    async (id) => {
      const { getPackProblemStudy, loadPackAnimation } = await import('@/core/packAnimations');
      const { inputs } = await loadPackAnimation(id);
      const { stdin, stdout } = getPackProblemStudy(id)!.brief!.example;
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      render(<ProblemCaseIo input={inputs[0]!.value} output={stdout.trimEnd()} />);
      fireEvent.click(screen.getByRole('button', { name: 'Copy input value' }));
      expect(writeText).toHaveBeenLastCalledWith(stdin);
      fireEvent.click(screen.getByRole('button', { name: 'Copy output value' }));
      expect(writeText).toHaveBeenLastCalledWith(stdout.trimEnd());
    },
  );

  it('copies a single port value from the node action', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<ProblemCaseIo input={{ nums: [1, 2] }} output={3} />);

    await fireEvent.click(screen.getByRole('button', { name: 'Copy input value' }));
    expect(writeText).toHaveBeenCalledWith(JSON.stringify({ nums: [1, 2] }, null, 2));

    await fireEvent.click(screen.getByRole('button', { name: 'Copy output value' }));
    expect(writeText).toHaveBeenCalledWith('3');
  });

  it('lists all inputs as tabs and updates output on select', async () => {
    const onSelectCase = vi.fn();
    render(
      <ProblemCaseIo
        cases={[
          { id: 'a', input: { nums: [1, 2, 2, 4] }, output: 'dup 2, missing 3' },
          { id: 'b', input: { nums: [2, 7, 11, 15] }, output: 'pair found' },
        ]}
        selectedId="a"
        onSelectCase={onSelectCase}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(2);
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('true');
    expect(ioValues('output')).toEqual(['dup 2, missing 3']);
    expect(
      [...document.querySelectorAll('.example-io-node--output .io-tok--num')].map(
        (n) => n.textContent,
      ),
    ).toEqual(['2', '3']);
    expect(screen.getByText('Input')).toBeTruthy();

    await fireEvent.click(tabs[1]!);
    expect(onSelectCase).toHaveBeenCalledWith('b');
  });

  it('shows long and short param arrays in the same field style', async () => {
    const multi = render(
      <ProblemCaseIo
        cases={[
          { id: 'a', input: { height: [1, 8, 6, 2, 5, 4, 8, 3] }, output: 49 },
          { id: 'b', input: { height: [1, 2, 4, 3] }, output: 4 },
          { id: 'c', input: { tree: [7, 3, 15, null, null, 9, 20] }, output: 3 },
          {
            id: 'd',
            input: { tree: [3, 5, 1, 6, 2, 0, 8, null, null, 7, 4], p: 5, q: 1 },
            output: 3,
          },
          { id: 'e', input: { nums: [9, 6, 4, 2, 3, 5, 7, 0, 1] }, output: 8 },
        ]}
      />,
    );

    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(5);
    expect(tabs.map((tab) => tab.textContent)).toEqual(['1', '2', '3', '4', '5']);
    expect(tabs[0]?.closest('[role="tablist"]')?.getAttribute('aria-orientation')).toBe('vertical');

    const shown: string[] = [];
    for (const tab of tabs) {
      await fireEvent.click(tab);
      shown.push(ioValues('input').join(' · '));
    }
    expect(shown).toEqual([
      '[1, 8, 6, 2, 5, 4, 8, 3]',
      '[1, 2, 4, 3]',
      '[7, 3, 15, null, null, 9, 20]',
      '[3, 5, 1, 6, 2, 0, 8, null, null, 7, 4] · 5 · 1',
      '[9, 6, 4, 2, 3, 5, 7, 0, 1]',
    ]);
    expect(shown.every((value) => !value.includes('{"'))).toBe(true);
    expect(shown.every((value) => !/(?:nums|height|tree|p|q)\s*:/.test(value))).toBe(true);

    multi.unmount();

    // Single-case body shows the array only — no param name.
    const solo = render(<ProblemCaseIo input={{ height: [1, 8, 6, 2, 5, 4, 8, 3] }} output={49} />);
    expect(solo.queryByText('height')).toBeNull();
    expect(ioValues('input')).toEqual(['[1, 8, 6, 2, 5, 4, 8, 3]']);
  });

  it('updates output when selectedId changes across cases', () => {
    const { rerender } = render(
      <ProblemCaseIo
        cases={[
          { id: 'a', input: 'alpha', output: 'one' },
          { id: 'b', input: 'beta', output: 'two' },
        ]}
        selectedId="a"
      />,
    );

    expect(screen.getByText('one')).toBeTruthy();
    rerender(
      <ProblemCaseIo
        cases={[
          { id: 'a', input: 'alpha', output: 'one' },
          { id: 'b', input: 'beta', output: 'two' },
        ]}
        selectedId="b"
      />,
    );
    expect(screen.getByText('two')).toBeTruthy();
    expect(screen.getAllByRole('tab')[1]!.getAttribute('aria-selected')).toBe('true');
  });
});
