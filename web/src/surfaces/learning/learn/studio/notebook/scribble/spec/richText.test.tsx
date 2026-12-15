/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { richText } from './SpecGraphAndCodeScenes';
import type { SpecStep } from './scribbleSpec';
import { stepProblems } from './scribbleSpecRules';

function markup(text: string): HTMLElement {
  return render(<p>{richText(text)}</p>).container.firstElementChild as HTMLElement;
}

function captionProblems(paragraph: string): string[] {
  const step = {
    id: 'idea',
    label: 'Idea',
    title: 'One idea',
    tone: 'blue',
    body: [paragraph],
    scene: { kind: 'text', lines: ['x'] },
  } as unknown as SpecStep;
  const problems: string[] = [];
  stepProblems(problems, step, 0, null);
  return problems.filter((problem) => problem.includes('markup'));
}

describe('richText code spans', () => {
  afterEach(cleanup);

  it('renders backtick spans as inline code without the backticks', () => {
    const paragraph = markup('Explicit edge lists use `map[int][]int`; grids compute `(nr, nc)`.');
    const codes = [...paragraph.querySelectorAll('code.sx-rich-code')].map(
      (node) => node.textContent,
    );
    expect(codes).toEqual(['map[int][]int', '(nr, nc)']);
    expect(paragraph.textContent).not.toContain('`');
  });

  it('keeps code inside emphasis and highlights', () => {
    const paragraph = markup(
      'Every edge appends **both `adj[u]` and `adj[v]`** and [[blue|`q` stays FIFO]].',
    );
    expect(paragraph.querySelector('b code')?.textContent).toBe('adj[u]');
    expect(paragraph.querySelector('.sx-hl code')?.textContent).toBe('q');
    expect(paragraph.textContent).not.toContain('`');
  });

  it('highlights inside code spans', () => {
    const paragraph = markup('So `[[pink|j--]]` retires `16`, and `max(0, 0) + 1 = [[blue|1]]`.');
    const codes = [...paragraph.querySelectorAll('code.sx-rich-code')];
    expect(codes.map((node) => node.textContent)).toEqual(['j--', '16', 'max(0, 0) + 1 = 1']);
    expect(codes[0]?.querySelector('.sx-hl')?.textContent).toBe('j--');
    expect(codes[2]?.querySelector('.sx-hl')?.textContent).toBe('1');
    expect(paragraph.textContent).not.toMatch(/[`[\]|]/);
    expect(
      captionProblems('So `[[pink|j--]]` retires `16`, and `max(0, 0) + 1 = [[blue|1]]`.'),
    ).toEqual([]);
  });

  it('accepts balanced code spans and rejects a stray backtick', () => {
    expect(captionProblems('Loop while `l < r` so **`l`** never pairs with itself.')).toEqual([]);
    expect(captionProblems('Loop while `l < r so it never pairs with itself.')).toHaveLength(1);
  });
});
