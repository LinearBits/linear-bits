import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { highlightSnippetPlain, highlightSnippetShiki, peekSnippetShiki } from './shikiSnippet';

const core = vi.hoisted(() => ({ attempts: 0 }));

vi.mock('shiki/core', async (importOriginal) => {
  core.attempts += 1;
  if (core.attempts === 1) throw new Error('chunk failed');
  return importOriginal();
});

describe('highlightSnippetShiki highlighter memo', () => {
  it('retries the highlighter after a failed chunk load instead of staying plain', async () => {
    const plain = renderToStaticMarkup(<>{await highlightSnippetShiki('return true', 'go')}</>);
    expect(plain).not.toContain('hl-keyword');
    expect(core.attempts).toBe(1);

    const highlighted = renderToStaticMarkup(
      <>{await highlightSnippetShiki('return true', 'go')}</>,
    );
    expect(highlighted).toContain('hl-keyword');
    expect(core.attempts).toBe(2);
  });

  it('serves a repeat snippet from the cache, keyed by lang and gutter', async () => {
    const code = 'x := 1\nreturn x';
    expect(peekSnippetShiki(code, 'go')).toBeUndefined();
    const first = await highlightSnippetShiki(code, 'go');
    expect(peekSnippetShiki(code, 'go')).toBe(first);
    expect(await highlightSnippetShiki(code, 'go')).toBe(first);
    expect(peekSnippetShiki(code, 'go', { gutter: true })).toBeUndefined();
    expect(peekSnippetShiki(code, 'python')).toBeUndefined();
  });
});

describe('signature restyle', () => {
  const text = (code: string, lang: string) =>
    renderToStaticMarkup(<>{highlightSnippetPlain(code, lang)}</>)
      .replace(/<[^>]+>/g, '')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');

  it('keeps a Go method receiver and Rust `pub` in the displayed code', () => {
    expect(text('func (this *LRUCache) Get(key int) int {', 'go')).toBe(
      'func (this *LRUCache) Get(key int) int {',
    );
    expect(text('pub fn two_sum(nums: Vec<i32>) -> Vec<i32> {', 'rust')).toBe(
      'pub fn two_sum(nums: Vec<i32>) -> Vec<i32> {',
    );
    const html = renderToStaticMarkup(<>{highlightSnippetPlain('def solve(x):', 'python')}</>);
    expect(html).toContain(
      '<span class="hl-sig-kw">def</span> <span class="hl-sig-name">solve</span>',
    );
  });
});
