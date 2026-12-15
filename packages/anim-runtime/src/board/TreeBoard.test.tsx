import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NaryTreeBoard } from './NaryTreeBoard';
import { TreeBoard } from './TreeBoard';

function nodeX(tree: (number | null)[], value: number): number {
  const html = renderToStaticMarkup(<TreeBoard tree={tree} nodeClass={() => ''} />);
  const node = html.split('<g ').find((part) => part.includes(`>${value}</text>`));
  const x = /transform:translate\(([-\d.]+)px/.exec(node ?? '');
  if (!x) throw new Error(`node ${value} was not positioned`);
  return Number(x[1]);
}

describe('TreeBoard', () => {
  it('keeps a child in place when its parent appears later', () => {
    const before = nodeX([null, null, 7], 7);
    const after = nodeX([10, null, 7], 7);
    expect(before).toBeGreaterThan(0);
    expect(before).toBe(after);
  });

  it('guards NaryTreeBoard against cycles in children indices', () => {
    const html = renderToStaticMarkup(
      <NaryTreeBoard
        nodes={[
          { label: '0', children: [1] },
          { label: '1', children: [0] },
        ]}
        nodeClass={() => 'node'}
      />,
    );
    expect(html).toContain('<svg');
    expect(html).toContain('>0<');
    expect(html).toContain('>1<');
  });
});
