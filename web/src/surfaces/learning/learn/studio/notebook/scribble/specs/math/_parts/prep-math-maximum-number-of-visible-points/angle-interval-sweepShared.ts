export const blankRow = ['', '', '', '', '', '', '', '', ''];

export const chart = {
  kind: 'grid' as const,
  rowLabels: ['A', 'B', 'C', 'D', 'E'],
  colLabels: ['0', '45', '90', '135', '180', '225', '270', '315', '360'],
  cells: [blankRow, blankRow, blankRow, blankRow, blankRow],
};

/* Each gnome's range of view starts, one fill per piece (columns are every 45°). */
export const ranges = [
  { r: 0, c: 6, c2: 8, tone: 'blue' as const, style: 'fill' as const },
  { r: 0, c: 0, tone: 'blue' as const, style: 'fill' as const },
  { r: 1, c: 7, c2: 8, tone: 'purple' as const, style: 'fill' as const },
  { r: 1, c: 0, c2: 1, tone: 'purple' as const, style: 'fill' as const },
  { r: 2, c: 1, c2: 3, tone: 'pink' as const, style: 'fill' as const },
  { r: 3, c: 2, c2: 4, tone: 'orange' as const, style: 'fill' as const },
  { r: 4, c: 3, c2: 5, tone: 'teal' as const, style: 'fill' as const },
];

export const column = (c: number) => ({
  r: 0,
  c,
  r2: 4,
  c2: c,
  tone: 'ink' as const,
  style: 'ring' as const,
});
