import type { SpecStep } from '../../../../spec/scribbleSpec';

const goCode =
  'func maxRectangleInHistogram(heights []int) int {\n\tbest := 0\n\tfor center := range heights {\n\t\tleft, right := center, center\n\t\tfor left > 0 && heights[left-1] >= heights[center] {\n\t\t\tleft--\n\t\t}\n\t\tfor right+1 < len(heights) && heights[right+1] >= heights[center] {\n\t\t\tright++\n\t\t}\n\t\tarea := heights[center] * (right - left + 1)\n\t\tif area > best {\n\t\t\tbest = area\n\t\t}\n\t}\n\treturn best\n}\n';

export const stepsPart2: SpecStep[] = [
  {
    id: 'cost',
    label: 'How slow it can get',
    title: 'When stretching gets slow',
    tone: 'red',
    body: [
      'In this city the stretches are short, because tall and short roofs mix. But if every roof were the **same height**, each building would stretch across the whole city.',
      'That is about n × n steps — fine for 6 buildings, painful for 100,000.',
    ],
    note: 'The waiting stack pushes and pops each building once, whatever the roofs look like.',
    scene: {
      kind: 'growth',
      headline: 'Worst case: every roof the same height',
      rows: [
        { left: '6 roofs', right: '30 steps' },
        { left: '1,000 roofs', right: '~1 million steps' },
        { left: '100,000 roofs', right: '~10 billion steps' },
      ],
      mood: 'worried',
      footer: 'The waiting stack: about 2 × n steps, every time.',
    },
  },
  {
    id: 'code',
    label: 'Doodles → code',
    title: 'From doodles to Go',
    tone: 'blue',
    body: [
      'The outer loop picks the building that sets the height. The two inner loops stretch left and right; the area is height × width.',
    ],
    note: 'right - left + 1 counts the buildings from l to r, both ends included.',
    scene: {
      kind: 'code',
      code: goCode,
      notes: [
        {
          match: 'best := 0',
          note: 'no mural painted yet',
          tone: 'pink',
          role: 'setup',
          why: 'No mural can hold a negative area, so 0 is a safe record to start beating — the first building replaces it.',
        },
        {
          match: 'for center := range heights',
          note: 'each building takes a turn',
          tone: 'purple',
          role: 'loop',
          why: 'The best mural is as tall as its shortest building, so trying each building as the height cannot miss it.',
        },
        {
          match: 'left, right := center, center',
          note: 'l and r start on the building',
          tone: 'purple',
          role: 'setup',
          why: 'The mural always covers its own building, so both edges start there and stretch outward.',
        },
        {
          match: 'for left > 0 && heights[left-1] >= heights[center]',
          note: 'tall enough on the left? step l',
          tone: 'blue',
          role: 'loop',
          why: 'A neighbour at least this tall can sit under the mural; the first shorter roof stops the stretch.',
        },
        {
          match: 'left--',
          note: 'l steps one building left',
          tone: 'blue',
          role: 'move',
          why: 'Building 4 (height 2) steps left over 6 and 5 until the 1 stops it.',
        },
        {
          match: 'for right+1 < len(heights) && heights[right+1] >= heights[center]',
          note: 'tall enough on the right? step r',
          tone: 'orange',
          role: 'loop',
          why: 'Same rule to the right; no stack remembers anything, so each building re-measures its own reach.',
        },
        {
          match: 'right++',
          note: 'r steps one building right',
          tone: 'orange',
          role: 'move',
          why: 'Building 2 (height 5) steps right onto the 6, giving a mural two buildings wide.',
        },
        {
          match: 'area := heights[center] * (right - left + 1)',
          note: 'height × buildings from l to r',
          tone: 'orange',
          role: 'update',
          why: 'The mural is as tall as this building and as wide as the stretch, l to r inclusive.',
        },
        {
          match: 'if area > best',
          note: 'bigger mural? new best',
          tone: 'pink',
          role: 'compare',
          why: 'Each building’s mural is compared with the record, so the biggest of the six wins.',
        },
        {
          match: 'best = area',
          note: 'new record: 5 × 2 = 10',
          tone: 'pink',
          role: 'update',
          why: 'Building 2’s turn gives 10, and no later building beats it.',
        },
        {
          match: 'return best',
          note: 'the biggest mural: 10',
          tone: 'pink',
          role: 'result',
          why: 'Every building had its turn as the height, so best is the biggest mural possible.',
        },
      ],
      cost: {
        time: 'each building may stretch the whole row → O(n²)',
        space: 'just center, left, right, best → O(1)',
      },
    },
  },
];
