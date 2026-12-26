import { row, scene, type PracticeExample } from './practiceExample';

export const mathExamples: Readonly<Record<string, PracticeExample>> = {
  'fill-the-hole': {
    diagram: 'hole',
    caption: 'Cancel x − 3. The line approaches 6 at x = 3.',
    result: 'hole 6',
  },
  'join-the-ramp': {
    diagram: 'ramp',
    caption: 'Both sides approach 7. The defined value is 9.',
    result: 'hole 7',
  },
  'ratio-at-infinity': scene('Divide by n². Only the leading terms survive.', '3/2', [
    row('Top', '6 −1/n 4/n²', [0], [1, 2]),
    row('Bottom', '4 0 7/n²', [0], [2]),
    row('Limit', '6/4 → 3/2', [2]),
  ]),
  'squeeze-corridor': {
    diagram: 'squeeze',
    caption: 'Both bounds meet at (2, 3), forcing the limit.',
    result: 'squeezed 3',
  },
  'tangent-offset': {
    diagram: 'tangent',
    caption: 'Slope 5 through (2, 3) gives intercept −7.',
    result: '5 -7',
    display: 'y = 5x − 7',
  },
  'product-rule-reading': scene('Add both terms of the product rule.', '-5', [
    row('u′ × v', '2 × 1 = 2', [4]),
    row('u × v′', '7 × −1 = −7', [4]),
    row('Sum', '2 − 7 = −5', [4]),
  ]),
  'garden-fence': {
    diagram: 'garden',
    caption: 'Split 11 as evenly as possible for integer sides.',
    result: '5 6 30',
  },
  'sliding-ladder': {
    diagram: 'ladder',
    caption: 'The fixed length gives 6 × 2 + 8 × dy/dt = 0.',
    result: '-3/2',
    display: 'dy/dt = −3/2',
  },
  'right-edge-rectangles': {
    diagram: 'rectangles',
    caption: 'Each width is 1. Use the height at the right edge.',
    result: '14/1',
    display: '1 + 4 + 9 = 14/1',
  },
  'signed-tank-change': scene('Subtract F(1) from F(3) for the net change.', '46', [
    row('F(1)', '2 − 1 + 1 = 2', [6]),
    row('F(3)', '54 − 9 + 3 = 48', [6]),
    row('Change', '48 − 2 = 46', [4]),
  ]),
  'endless-tail': {
    diagram: 'tail',
    caption: 'The area from 2 to infinity is finite since 3 > 1.',
    result: '3/4',
    display: 'F(∞) − F(2) = 0 − (−3/4) = 3/4',
  },
  'u-sub-power': scene(
    'With u = x² + 1, integrate u² from 1 to 2.',
    '7/3',
    [row('x', '0 1'), row('u', '1 2', [0, 1]), row('u³/3', '1/3 8/3', [0, 1])],
    '8/3 − 1/3 = 7/3',
  ),
  'geometric-sum': {
    diagram: 'geometric',
    caption: 'Each term is 2/5 of the one before it.',
    result: '5/3',
    display: '1 ÷ (1 − 2/5) = 5/3',
  },
  'exp-term-by-term': scene(
    'At x = 1, add the first four terms in sixths.',
    '8/3',
    [row('Power k', '0 1 2 3'), row('1/k!', '1 1 1/2 1/6'), row('Sixths', '6 6 3 1', [0, 1, 2, 3])],
    '16/6 = 8/3',
  ),
  'newton-square-root': scene(
    'Start at 1. Average x and 2/x at each step.',
    '3/2\n17/12\n577/408',
    [
      row('Step', '1 2 3'),
      row('Estimate', '3/2 17/12 577/408', [2]),
      row('Decimal', '1.5000 1.4167 1.4142', [2]),
    ],
    '√2 ≈ 1.4142',
  ),
  'alternating-bound': scene('At n = 3, the next term is below 1/10.', '3 31/36', [
    row('Terms n', '1 2 3', [2]),
    row('Bound', '1/4 1/9 1/16', [2]),
    row('Sum', '1 − 1/4 + 1/9', [0, 2, 4]),
  ]),
  'growth-ladder': scene(
    'Constant factors leave merge and heap tied.',
    'binary < merge = heap < bubble < brute',
    [row('Class', '1 2 2 3 4', [1, 2]), row('Growth', 'ln(x) x·ln(x) x·ln(x) x² 2ˣ', [1, 2])],
    'binary<merge=heap<bubble<brute',
  ),
  'limit-by-factoring': scene('Cancel x − 1 before substituting x = 1.', '3/2', [
    row('Top', 'x³−1 → x²+x+1', [2]),
    row('Bottom', 'x²−1 → x+1', [2]),
    row('At 1', '3 ÷ 2 = 3/2', [4]),
  ]),
  'batch-sweet-spot': scene(
    'Compare the integers on either side of √(7/3).',
    '2 19/2',
    [row('Batches', '1 2', [1]), row('Setup', '3 6', [1]), row('Waiting', '7 7/2', [1])],
    '6 + 7/2 = 19/2',
  ),
  odometer: {
    diagram: 'odometer',
    caption: 'Net change uses signs. Distance adds magnitudes.',
    result: '4/1\n12/1',
    display: 'Net 4/1  ·  Distance 12/1',
  },
  'tail-cutoff': scene('The denominator must reach 10,000 or more.', '71 1/10082', [
    row('Terms', '70 71', [1]),
    row('2N²', '9800 10082', [1]),
    row('Bound', '1/9800 1/10082', [1]),
  ]),
  'reciprocal-series': scene(
    'After the first two ones, add the last two terms.',
    '1 1 2 3 5 8',
    [
      row('C(x)', '1 − x − x²'),
      row('Index', '0 1 2 3 4 5', [3, 4, 5]),
      row('Terms', '1 1 2 3 5 8', [3, 4, 5]),
    ],
    '3 + 5 = 8',
  ),
  'divisible-by-any': {
    diagram: 'overlap',
    caption: 'Multiples of 6 appear in both groups.',
    result: '20',
    display: '15 + 10 − 5 = 20',
  },
  'lattice-detour': {
    diagram: 'detour',
    caption: 'The corner (1, 1) blocks 2 × 6 routes.',
    result: '8',
    display: '20 − 12 = 8 routes',
  },
  'dice-sum-odds': {
    diagram: 'dice',
    caption: 'Six of the 36 ordered pairs total 7.',
    result: '1/6\n7/1',
    display: 'Chance 1/6  ·  Mean 7/1',
  },
  'linear-congruence': scene(
    'Divide by 2. The two solutions differ by 5.',
    '4 2',
    [
      row('Original', '6x ≡ 4 mod 10'),
      row('Reduced', '3x ≡ 2 mod 5'),
      row('Solutions', '4 9', [0, 1]),
    ],
    'Smallest 4  ·  2 solutions',
  ),
};
