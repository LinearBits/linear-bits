/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LessonBlockView } from './LessonBlockView';
import KatexMath from './KatexMath';
import { protectLessonMath, restoreLessonMath, restoreLessonMathSource } from './lessonMath';

const lift = (text: string) => {
  const { text: out, spans } = protectLessonMath(text);
  return restoreLessonMath(out, spans);
};

describe('protectLessonMath', () => {
  it('lifts inline and display math, keeping TeX underscores away from markdown', () => {
    expect(lift('As $x_1 \\to c$, we get:\n\n$$\\lim_{x \\to 1} f(x) = 2$$\n\ndone')).toEqual([
      'As ',
      { tex: 'x_1 \\to c', display: false },
      ', we get:\n\n',
      { tex: '\\lim_{x \\to 1} f(x) = 2', display: true },
      '\n\ndone',
    ]);
  });

  it('leaves currency, escaped dollars, code spans and unclosed math as text', () => {
    for (const text of [
      'Costs $5 and $10 today',
      'Pay \\$3 now',
      'Run `echo $HOME` then `$PATH`',
      'A lone $x without a close',
      'Spaced $ x $ is not math',
    ]) {
      const { spans } = protectLessonMath(text);
      expect(spans, text).toEqual([]);
    }
    expect(protectLessonMath('Pay \\$3 now').text).toBe('Pay $3 now');
  });
});

describe('protectLessonMath edge cases', () => {
  const lifted = (text: string) => protectLessonMath(text).spans.map((span) => span.tex);

  it('keeps a currency dollar as text when math follows later', () => {
    expect(lifted('Pay $5 for $x$')).toEqual(['x']);
    expect(lifted('It costs $5, so $n$ apples')).toEqual(['n']);
    expect(lifted('price $3.50 vs $x$')).toEqual(['x']);
  });

  it('leaves link targets, code spans and escaped backslashes intact', () => {
    const link = protectLessonMath('[docs](https://example.com/a$b$c) and $x$');
    expect(link.text.startsWith('[docs](https://example.com/a$b$c) and ')).toBe(true);
    expect(link.spans.map((span) => span.tex)).toEqual(['x']);
    expect(lifted('``a $x$ b``')).toEqual([]);
    expect(lifted('Press ` then $x^2$')).toEqual(['x^2']);
    expect(lifted('\\\\$x$')).toEqual(['x']);
  });

  it('restores math source for text that must stay literal', () => {
    const { text, spans } = protectLessonMath('a $x$ b $$y$$');
    expect(restoreLessonMathSource(text, spans)).toBe('a $x$ b $$y$$');
  });
});

describe('lesson math rendering', () => {
  it('typesets math inside bold text without breaking the bold', async () => {
    const { container } = render(
      <LessonBlockView
        block={{ kind: 'prose', text: '**Value AT $x = c$?** Then $f(x)$.' }}
        lessonId="ext-math-limits"
        lessonTitle="Limits"
        topicId="ext-math-topic"
        microVisual={false}
        microLanguage={null}
        blockIndex={0}
        onOpenProblem={() => {}}
      />,
    );
    const bold = container.querySelector('strong');
    expect(bold?.textContent).toContain('Value AT');
    expect(container.textContent).not.toContain('**');
    await screen.findAllByText((_, node) => node?.classList.contains('katex') ?? false);
    expect(bold?.querySelector('.katex')).toBeTruthy();
    expect(container.querySelectorAll('.lesson-math')).toHaveLength(2);
  });
});

describe('KaTeX output', () => {
  it('never turns lesson TeX into links or raw HTML', () => {
    const { container } = render(
      <KatexMath
        tex={'\\href{javascript:alert(1)}{x} + \\url{https://e.com} \\htmlClass{x}{y}'}
        display={false}
      />,
    );
    expect(container.querySelector('a, [href], [src]')).toBeNull();
    const attributes = [...container.querySelectorAll('*')].flatMap((node) =>
      node.getAttributeNames(),
    );
    expect(attributes.filter((name) => name.startsWith('on'))).toEqual([]);
  });
});

describe('LessonBlockView interactive study tools', () => {
  it('supports active recall self-check on keyPoints blocks', () => {
    render(
      <LessonBlockView
        block={{
          kind: 'keyPoints',
          points: ['Maintain the invariant.', 'Shrink left when invalid.'],
        }}
        lessonId="l1"
        lessonTitle="Window"
        topicId="t1"
        microVisual={false}
        microLanguage={null}
        blockIndex={0}
        onOpenProblem={() => {}}
      />,
    );
    expect(screen.getByText('Maintain the invariant.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Self-check/i }));
    expect(screen.getByTestId('keypoints-recall-count').textContent).toBe('0/2 recalled');
    fireEvent.click(screen.getByRole('button', { name: 'Reveal key point 1' }));
    expect(screen.getByTestId('keypoints-recall-count').textContent).toBe('1/2 recalled');
    expect(screen.getByText('Maintain the invariant.')).toBeTruthy();
  });

  it('supports interactive step tracing on steps blocks and row filtering on table blocks', () => {
    const { container } = render(
      <>
        <LessonBlockView
          block={{
            kind: 'steps',
            steps: [
              { title: 'Expand', caption: 'Advance right pointer.' },
              { title: 'Repair', caption: 'Advance left pointer.' },
            ],
          }}
          lessonId="l1"
          lessonTitle="Window"
          topicId="t1"
          microVisual={false}
          microLanguage={null}
          blockIndex={1}
          onOpenProblem={() => {}}
        />
        <LessonBlockView
          block={{
            kind: 'table',
            withHeadings: true,
            rows: [
              ['Mode', 'Cost'],
              ['BFS', 'O(V + E)'],
              ['Dijkstra', 'O((V + E) log V)'],
              ['Bellman-Ford', 'O(V * E)'],
            ],
          }}
          lessonId="l1"
          lessonTitle="Graphs"
          topicId="t1"
          microVisual={false}
          microLanguage={null}
          blockIndex={2}
          onOpenProblem={() => {}}
        />
      </>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Trace steps' }));
    expect(container.querySelectorAll('[data-active-step="true"]')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Reset step trace' }));
    expect(container.querySelectorAll('[data-active-step="true"]')).toHaveLength(0);

    const filterInput = screen.getByRole('searchbox', { name: 'Filter table rows' });
    fireEvent.change(filterInput, { target: { value: 'dijkstra' } });
    expect(screen.getByText('Dijkstra')).toBeTruthy();
    expect(screen.queryByText('Bellman-Ford')).toBeNull();
  });
});
