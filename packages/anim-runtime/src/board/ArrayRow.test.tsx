import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrayRow } from './ArrayRow';

const count = (html: string, needle: string) => html.split(needle).length - 1;

describe('ArrayRow', () => {
  it('reserves a pointer band above and below every cell by default', () => {
    const html = renderToStaticMarkup(<ArrayRow values={[1, 2, 3]} />);
    expect(count(html, 'class="arow-slot above')).toBe(3);
    expect(count(html, 'class="arow-slot below')).toBe(3);
    expect(count(html, 'class="arow-cell')).toBe(3);
  });

  it('drops the bands for a row that never carries pointers', () => {
    const html = renderToStaticMarkup(<ArrayRow values={[1, 2, 3]} pointerSpace={false} />);
    expect(html).not.toContain('arow-slot');
    expect(count(html, 'class="arow-cell')).toBe(3);
  });

  it('keeps pointer order, placement and trailing arrows at the right edge', () => {
    const html = renderToStaticMarkup(
      <ArrayRow
        values={[10, 20]}
        pointers={[
          { i: 1, label: 'below' },
          { i: -1, label: 'hidden pointer', place: 'above' },
          { i: 1, label: 'long above label', place: 'above' },
          { i: 1, label: 'next', place: 'above' },
        ]}
      />,
    );
    expect(html).toContain(
      'long above label ▼</span><span class="arow-ptr ptr-accent above">next ▼',
    );
    expect(html).toContain('class="arow-ptr ptr-accent below">below ▲');
    expect(html).not.toContain('hidden pointer');
  });

  it('wraps a long row onto lines of three grid rows each, or one without bands', () => {
    const values = Array.from({ length: 40 }, (_, i) => i);
    const banded = renderToStaticMarkup(<ArrayRow values={values} />);
    // Cell 39 sits on a later line, in that line's middle (cell) row.
    const cellRow = (html: string) => {
      const match = /grid-row:(\d+);grid-column:\d+"><span class="arow-val">39</.exec(html);
      return Number(match?.[1]);
    };
    const line = (cellRow(banded) - 2) / 3;
    expect(line).toBeGreaterThan(0);
    expect(Number.isInteger(line)).toBe(true);
    const bare = renderToStaticMarkup(<ArrayRow values={values} pointerSpace={false} />);
    expect(cellRow(bare)).toBe(line + 1);
  });
});
