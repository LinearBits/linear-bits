import { describe, expect, it } from 'vitest';
import { linkifyMarkdown, listProp, prop } from './articleBlockFields';

describe('article block field helpers', () => {
  it('turns a typed Markdown citation link into an anchor', () => {
    expect(linkifyMarkdown('See [the paper](https://example.org/p?a=1&b=2).')).toBe(
      'See <a href="https://example.org/p?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">the paper</a>.',
    );
    expect(linkifyMarkdown('[Notes](/learn/articles)')).toBe('<a href="/learn/articles">Notes</a>');
  });

  it('leaves unsafe or protocol-relative targets as typed', () => {
    expect(linkifyMarkdown('[x](javascript:alert(1))')).toBe('[x](javascript:alert(1))');
    expect(linkifyMarkdown('[x](//evil.example)')).toBe('[x](//evil.example)');
  });

  it('reads only string props and string list items', () => {
    const block = { id: 'b', type: 't', content: '', props: { title: 'T', n: 3, items: ['a', 2] } };
    expect(prop(block, 'title')).toBe('T');
    expect(prop(block, 'n')).toBe('');
    expect(listProp(block, 'items')).toEqual(['a']);
    expect(listProp(block, 'missing')).toEqual([]);
  });
});
