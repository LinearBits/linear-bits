import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { VizStatRow } from './vizKit';
import { SortInspector } from './sortInspector';
import { createSortRecorder } from './sortRecorder';
import { medianFromHeaps } from './dualHeapBoard';

describe('SortInspector', () => {
  it('renders default sort metrics', () => {
    const html = renderToStaticMarkup(
      <SortInspector
        frame={{
          move: { type: 'INIT', note: '', caption: '' },
          state: { comparisons: 2, swaps: 1, sortedFrom: 3, values: [1, 2, 3] },
        }}
        selectedNode={null}
      />,
    );
    expect(html).toContain('comparisons');
    expect(html).toContain('swaps');
    expect(html).toContain('[1, 2, 3]');
  });

  it('supports custom metric and extra rows', () => {
    const html = renderToStaticMarkup(
      <SortInspector
        frame={{
          move: { type: 'INIT', note: '', caption: '' },
          state: { comparisons: 0, swaps: 0, sortedFrom: 0, values: [4] },
        }}
        selectedNode={null}
        metricLabel="writes"
        metricValue={() => 5}
        hideSorted
        extra={() => <VizStatRow k="phase" v="sort" />}
      />,
    );
    expect(html).toContain('writes');
    expect(html).toContain('phase');
  });
});

describe('sortRecorder & medianFromHeaps', () => {
  it('exposes live comparisons, swaps, and sortedFrom getters', () => {
    const rec = createSortRecorder([3, 1, 2]);
    expect(rec.comparisons).toBe(0);
    expect(rec.swaps).toBe(0);
    expect(rec.sortedFrom).toBe(3);
    rec.incCompare();
    rec.incCompare();
    rec.incSwap();
    rec.setSortedFrom(1);
    expect(rec.comparisons).toBe(2);
    expect(rec.swaps).toBe(1);
    expect(rec.sortedFrom).toBe(1);
  });

  it('returns high heap root when high has more elements than low', () => {
    expect(medianFromHeaps([1], [2, 3])).toBe(2);
    expect(medianFromHeaps([3, 1], [5])).toBe(3);
    expect(medianFromHeaps([2], [4])).toBe(3);
    expect(medianFromHeaps([], [])).toBe(0);
  });
});
