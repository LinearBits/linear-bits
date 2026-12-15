import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ArrayCanvas, replacedAt } from './array-canvas';

describe('ArrayCanvas', () => {
  it('renders string steps and numeric metadata used by design boards', () => {
    const html = renderToStaticMarkup(
      createElement(ArrayCanvas, {
        steps: ['select a slot', 'return the result'],
        step: 1,
        story: 'A car arrives.',
        meta: [
          { k: 'free', v: 2, tone: 'good' },
          { k: 'blocked', v: 0, tone: 'bad' },
        ],
        children: createElement('span', null, 'bays'),
      }),
    );
    expect(html).toContain('select a slot');
    expect(html).toContain('return the result');
    expect(html).toContain('class="is-yes"');
    expect(html).toContain('class="is-no"');
    expect(html).toContain('<strong>2</strong>');
  });
});

describe('replacedAt', () => {
  it('marks only the entries that changed, and an empty slot as a dot', () => {
    expect(replacedAt([1, 2, 3], [1, 2, 3])).toEqual([null, null, null]);
    expect(replacedAt([4, 3, 2, 1], [1, 3, 2, 4])).toEqual([4, null, null, 1]);
    expect(replacedAt([null, null, 2], [1, null, 6])).toEqual(['·', null, 2]);
    expect(replacedAt([0, 1, 0], [1, 1, 0])).toEqual([0, null, null]);
  });
});
