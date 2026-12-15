import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArrayBars } from './ArrayBars';
import { GridBoard, resolveGridCellSize } from './GridBoard';

it('keeps ragged and empty rows aligned and exposes interactive cells as buttons', () => {
  const html = renderToStaticMarkup(<GridBoard grid={[[1], [], [2, 3]]} onCellClick={() => {}} />);
  expect(html).toContain('repeat(2, 36px)');
  expect(html).toContain('grid-column:2;grid-row:3');
  expect(html.match(/<button type="button"/g)).toHaveLength(3);
  expect(html).toContain('role="group"');
  expect(renderToStaticMarkup(<GridBoard grid={[]} />)).not.toContain('repeat(0');
  expect(resolveGridCellSize(10, NaN, -5)).toBe(28);
});

it('keeps chart dimensions finite with a bad scale and clamps overflow', () => {
  const html = renderToStaticMarkup(<ArrayBars values={[2, 4, NaN]} max={0} height={Infinity} />);
  expect(html).toContain('height:180px');
  expect(html).toContain('height:50%');
  expect(html).not.toMatch(/NaN%|Infinity%/);
  expect(renderToStaticMarkup(<ArrayBars values={[8]} max={2} />)).toContain('height:100%');
});
