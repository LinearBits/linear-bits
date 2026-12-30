/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render } from '@testing-library/react';
import { DraftRawView } from './DraftRawView';

afterEach(cleanup);

const block = (over: Record<string, unknown>) => ({
  key: 'k',
  type: 'unstyled',
  text: '',
  depth: 0,
  inlineStyleRanges: [],
  entityRanges: [],
  data: {},
  ...over,
});

describe('DraftRawView', () => {
  it('renders inline styles, headings, nested lists, quotes, code and links', () => {
    const raw = JSON.stringify({
      blocks: [
        block({ key: 'h', type: 'header-two', text: 'Plan' }),
        block({
          key: 'p',
          text: 'bold and 🙂 code',
          inlineStyleRanges: [
            { offset: 0, length: 4, style: 'BOLD' },
            { offset: 11, length: 4, style: 'CODE' },
          ],
        }),
        block({ key: 'l1', type: 'unordered-list-item', text: 'one' }),
        block({ key: 'l2', type: 'unordered-list-item', text: 'two deep', depth: 1 }),
        block({ key: 'l3', type: 'ordered-list-item', text: 'back' }),
        block({ key: 'q', type: 'blockquote', text: 'said' }),
        block({ key: 'c1', type: 'code-block', text: 'a' }),
        block({ key: 'c2', type: 'code-block', text: 'b' }),
        block({
          key: 'a',
          text: 'docs',
          entityRanges: [{ offset: 0, length: 4, key: 0 }],
        }),
      ],
      entityMap: { 0: { type: 'LINK', mutability: 'MUTABLE', data: { url: 'https://x.y' } } },
    });
    const { container } = render(<DraftRawView raw={raw} className="body" />);
    const root = container.querySelector('.draft-raw.body') as HTMLElement;
    expect(root.querySelector('h2')?.textContent).toBe('Plan');
    expect(root.querySelector('strong')?.textContent).toBe('bold');
    expect(root.querySelector('p code')?.textContent).toBe('code');
    expect(root.querySelector('ul > li > ul > li')?.textContent).toBe('two deep');
    expect(root.querySelector('ol > li')?.textContent).toBe('back');
    expect(root.querySelector('blockquote')?.textContent).toBe('said');
    expect(root.querySelector('pre code')?.textContent).toBe('a\nb');
    const link = root.querySelector('a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://x.y');
    expect(link.getAttribute('rel')).toContain('noopener');
  });

  it('drops unsafe link schemes and shows the empty node for blank documents', () => {
    const raw = JSON.stringify({
      blocks: [block({ key: 'a', text: 'x', entityRanges: [{ offset: 0, length: 1, key: 0 }] })],
      entityMap: { 0: { type: 'LINK', mutability: 'MUTABLE', data: { url: 'javascript:1' } } },
    });
    const { container } = render(<DraftRawView raw={raw} />);
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).toBe('x');
    const blank = render(
      <DraftRawView raw={JSON.stringify({ blocks: [block({})], entityMap: {} })} empty="nothing" />,
    );
    expect(blank.container.textContent).toBe('nothing');
    expect(render(<DraftRawView raw="not json" />).container.textContent).toBe('');
  });

  it('renders block types named after Object.prototype keys as paragraphs', () => {
    const types = ['constructor', '__proto__', 'toString', 'valueOf'];
    const raw = JSON.stringify({
      blocks: types.map((type, index) => block({ key: `b${index}`, type, text: type })),
      entityMap: {},
    });
    const { container } = render(<DraftRawView raw={raw} />);
    expect(container.querySelectorAll('p')).toHaveLength(4);
    expect(container.querySelector('ul, ol')).toBeNull();
  });

  it('draws an image the editor inserted, and a chip for one it cannot show', () => {
    const image = (key: string, entity: number) =>
      block({
        key,
        type: 'atomic',
        text: ' ',
        entityRanges: [{ offset: 0, length: 1, key: entity }],
      });
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const raw = JSON.stringify({
      blocks: [image('a', 0), image('b', 1)],
      entityMap: {
        0: { type: 'IMAGE', mutability: 'IMMUTABLE', data: { src: png } },
        1: { type: 'IMAGE', mutability: 'IMMUTABLE', data: { src: 'javascript:alert(1)' } },
      },
    });
    const { container } = render(<DraftRawView raw={raw} empty="nothing" />);
    expect(container.querySelector('img')?.getAttribute('src')).toBe(png);
    expect(container.querySelectorAll('img')).toHaveLength(1);
    expect(container.textContent).toBe('[image]');
  });
});
