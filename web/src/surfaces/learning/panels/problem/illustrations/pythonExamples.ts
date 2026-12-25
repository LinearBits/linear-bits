import { row, scene, type PracticeExample } from './practiceExample';

export const pythonExamples: Readonly<Record<string, PracticeExample>> = {
  'missing-readings': scene('Skip NA. Zero is a valid reading.', '0 3', [
    row('Log', 'NA 8 0 NA 3', [2], [0, 3]),
    row('Recorded', '8 0 3', [1]),
  ]),
  'clock-offsets': scene('Wrap at midnight. A full day changes nothing.', '22:15', [
    row('Start', '23:30'),
    row('+45 min', '00:15', [0]),
    row('−120 min', '22:15', [0]),
  ]),
  'independent-grid': scene('Each update changes only one row.', '11 0 -2', [
    row('Row 0', '0 7 4', [1, 2]),
    row('Row 1', '0 0 0'),
    row('Row 2', '0 −2 0', [1]),
  ]),
  'orchard-harvest': scene(
    'The two squares share the center plot.',
    '12\n28',
    [row('', '1 2 3', [0, 1]), row('', '4 5 6', [0, 1, 2]), row('', '7 8 9', [1, 2])],
    'Top left 12  ·  Bottom right 28',
  ),
  'supply-shortages': scene('Subtract stock. Keep only positive shortages.', 'pad=1 pen=2', [
    row('Item', 'pad pen tape clip', [0, 1]),
    row('Needed', '2 3 1 0', [0, 1]),
    row('Stock', '1 1 1 1'),
  ]),
  'anagram-groups': scene(
    'Sort the letters to find each group’s key.',
    'eat tea ate\ntan nat\nbat',
    [row('aet', 'eat tea ate', [0, 1, 2]), row('ant', 'tan nat'), row('abt', 'bat')],
    '3 groups in arrival order',
  ),
  'load-trays': scene('Capacity 6. Start a new tray before overflow.', '3', [
    row('Tray 1', '2 + 4 = 6', [4]),
    row('Tray 2', '1 + 4 = 5', [4]),
    row('Tray 3', '3', [0]),
  ]),
  'shortest-target-run': scene('The last two values reach the target of 7.', '2', [
    row('Values', '2 3 1 2 4 3', [4, 5]),
    row('Shortest', '4 + 3 = 7', [0, 2]),
  ]),
  'two-counters': scene('Apply each change to its own counter.', '1 10', [
    row('A', '3 − 2 = 1', [4]),
    row('B', '8 + 2 = 10', [4]),
  ]),
  'nested-box-weights': scene(
    'Multiply each item by its nesting depth.',
    '27',
    [row('Item', '1 4 6'), row('Depth', '1 2 3'), row('Weight', '1 8 18', [0, 1, 2])],
    '1 + 8 + 18 = 27',
  ),
  'class-day-plan': scene('Add minutes separately for each day.', '14 0 15', [
    row('Day 0', '5 + 9 = 14', [4]),
    row('Day 1', '0', [0]),
    row('Day 2', '12 + 3 = 15', [4]),
  ]),
  'prefix-word-counts': scene('Count matching words for each prefix.', '3\n1\n1\n0', [
    row('Word', 'car cat cart dog', [0, 1, 2]),
    row('Prefix', 'ca cart d x', [0]),
    row('Matches', '3 1 1 0', [0]),
  ]),
  'window-coolest': scene('The smallest reading in each window wins.', '1 1 2 2', [
    row('Readings', '5 1 4 2 7 3', [1, 2, 3]),
    row('Window', '1 4 2', [0]),
    row('Minima', '1 1 2 2', [1]),
  ]),
  'signal-spread': scene('Both towers start at 0. The last houses wait 2.', '2', [
    row('', '0 1 2 #', [0, 2]),
    row('', '1 # 2 1', [2]),
    row('', '2 2 1 0', [0, 1, 3]),
  ]),
  'delivery-window': scene('Include both endpoints and repeated times.', '3\n2', [
    row('Times', '1 3 3 5 8 8', [1, 2, 3]),
    row('Range', '3–5 8–8', [0]),
    row('Count', '3 2', [0]),
  ]),
  'truck-capacity': scene('Capacity 14 needs six days. 15 needs five.', '15', [
    row('Day', '1 2 3 4 5'),
    row('Loads', '1–5 6–7 8 9 10', [0]),
    row('Weight', '15 13 8 9 10', [0]),
  ]),
  'priority-alerts': scene('Keep the three highest scores, including ties.', '9 9 7', [
    row('Scores', '4 9 2 9 7 1', [1, 3, 4]),
    row('Top 3', '9 9 7', [0, 1, 2]),
  ]),
  'network-groups': scene('The third cable repeats an existing link.', '4 3 3 2', [
    row('Cable', '0–1 2–3 1–0 1–2', [], [2]),
    row('Groups', '4 3 3 2', [2]),
  ]),
  'workshop-order': scene('Choose the smallest ready workshop each time.', '0 1 2 3 4', [
    row('Ready', '0 1', [0]),
    row('After 1', '2 3', [0]),
    row('Order', '0 1 2 3 4', [2, 3]),
  ]),
  'largest-field': scene('Field B has four cells. Diagonals do not join.', '4', [
    row('', 'A A · B', [3]),
    row('', 'A · · B', [3]),
    row('', '· · B B', [2, 3]),
  ]),
  'garden-paths': scene('Add paths from above and left. Skip the rock.', '2', [
    row('', '1 1 1', [0]),
    row('', '1 # 1', [], [1]),
    row('', '1 1 2', [2]),
  ]),
  'bracket-strings': scene(
    'Never close more pairs than you have opened.',
    '((()))\n(()())\n(())()\n()(())\n()()()',
    [row('', '((())) (()()) (())()'), row('', '()(()) ()()()')],
    '5 balanced strings',
  ),
  'hex-checksum': scene('The two identical bytes cancel under XOR.', 'a3', [
    row('Bytes', 'A1 0F 0F 02', [1, 2]),
    row('XOR', 'A1 → AE → A1 → A3', [6]),
  ]),
  'run-length': scene('Count each run. Leave a single b as b.', 'a3bc2d3', [
    row('Input', 'a a a b c c d d d', [0, 1, 2, 4, 5, 6, 7, 8]),
    row('Runs', 'a3 b c2 d3', [0, 2, 3]),
  ]),
  'splice-commands': scene('Replace, reverse the first three, then delete.', '88 99 50', [
    row('Splice', '10 99 88 50', [1, 2]),
    row('Reverse', '88 99 10 50', [0, 1, 2]),
    row('Delete', '88 99 10 50', [], [2]),
  ]),
  'badge-kits': scene('Two kits use four pins. One pin remains.', '2 1', [
    row('Part', 'pin clip cord'),
    row('Per kit', '2 1 1'),
    row('In bin', '5 2 2', [0]),
  ]),
  'longest-flat-stretch': scene('Two runs last three steps. Keep the earlier one.', '7 3', [
    row('Trail', '4 4 7 7 7 2 5 5 5', [2, 3, 4]),
    row('First', '7 7 7', [0, 1, 2]),
    row('Later', '5 5 5'),
  ]),
  'topk-rolling-floor': scene('The smallest of the top three is the cutoff.', '8 12 25 25', [
    row('Incoming', '12 30 8 25 40 19', [], [5]),
    row('Top 3', '25 30 40', [0]),
    row('Cutoffs', '8 12 25 25', [2, 3]),
  ]),
  'recipe-scaling': scene(
    'Multiply by 3/2. Convert flour to a mixed number.',
    'flour 1 1/8\nsugar 3\nsalt 1/4',
    [
      row('Ingredient', 'flour sugar salt'),
      row('Before', '3/4 2 1/6'),
      row('Scaled', '9/8 3 1/4', [0, 1, 2]),
    ],
    'flour 1 1/8  ·  sugar 3  ·  salt 1/4',
  ),
  'stamp-turns': scene('Two right turns, then a left-to-right flip.', 'c..\nab#', [
    row('Start', 'ab# c..'),
    row('Turn × 2', '..c #ba'),
    row('Flip', 'c.. ab#', [0, 1]),
  ]),
  'assembly-costs': scene(
    'Part 0 uses two each of parts 1 and 2.',
    '38 11 11 2',
    [row('Part', '0 1 2 3'), row('Own cost', '5 3 7 2'), row('Full cost', '38 11 11 2', [0])],
    '5 + 2 × 11 + 2 × 11 = 38',
  ),
  'shelf-paths': scene(
    'To reach 35, turn left, right, then left.',
    'LRL\nroot\nmissing\nRR',
    [
      row('Find 35', '50 → 30 → 40 → 35', [6]),
      row('Query', '35 50 60 80', [0]),
      row('Path', 'LRL root missing RR', [0]),
    ],
    'LRL  ·  root  ·  missing  ·  RR',
  ),
  'parcel-runs': scene('Reverse within each destination run.', 'A2 A1 B5 B4 B3 A6 C8 C7', [
    row('Before', 'A1 A2 B3 B4 B5 A6 C7 C8', [2, 3, 4]),
    row('After', 'A2 A1 B5 B4 B3 A6 C8 C7', [2, 3, 4]),
  ]),
  'undo-redo': scene('Redo restores bug. Typing now clears redo.', 'fix the bug now', [
    row('Erase', 'fix the'),
    row('Undo', 'fix the bug', [2]),
    row('Undo', 'fix the', [1]),
  ]),
  'ski-tickets': scene('Only the climb from 2 to 3 costs a ticket.', '1', [
    row('', '5 6 9 1', [0, 3]),
    row('', '4 # # 2', [0, 3]),
    row('', '3 3 2 3', [0, 1, 2, 3]),
  ]),
  'leaderboard-ranks': scene(
    'Tied players share a rank and skip a place.',
    '1 ana\n2 cyd\n2 eli\n4 bo\n4 dan',
    [
      row('Name', 'ana cyd eli bo dan'),
      row('Points', '300 300 300 280 280', [0, 1, 2]),
      row('Penalty', '25 40 40 10 10', [0]),
    ],
    'Ranks  1  2  2  4  4',
  ),
  'metro-route': scene('Both routes take three hops. Choose 1 over 2.', '0 1 3 5', [
    row('First', '0 → 1 → 3 → 5', [2]),
    row('Other', '0 → 2 → 3 → 5', [], [2]),
  ]),
  'sheet-recalc': scene(
    'C1 and D1 form a cycle. F1 depends on D1.',
    'A1 4\nB1 10\nC1 #CYCLE\nD1 #CYCLE\nE1 20\nF1 #CYCLE',
    [
      row('Values', 'A1=4 B1=10 E1=20', [0, 1, 2]),
      row('Cycle', 'C1 ↔ D1', [0, 2]),
      row('Blocked', 'F1 → D1', [0]),
    ],
    'C1, D1 and F1 return #CYCLE',
  ),
  'notice-layout': scene(
    'Square the unused widths. The last line is free.',
    '10\nbake sale\nat the main\ngate',
    [
      row('Line 1', 'bake sale', [0, 1]),
      row('Line 2', 'at the main', [0, 1, 2]),
      row('Line 3', 'gate'),
    ],
    '3² + 1² = 10',
  ),
  'meter-log': scene('Reject decimals, negatives and extra fields.', 'm1 120\nm2 60\nrejected 3', [
    row('m1', '120'),
    row('m2', '45 + 15 = 60', [4]),
    row('Rejected', '4.5 −3 30+kwh', [], [0, 1, 2]),
  ]),
  'sensor-batches': scene('Batch 2 has the largest sum. Count from 1.', '10 17 5\n2', [
    row('Batch 1', '4 + 1 + 5 = 10', [6]),
    row('Batch 2', '9 + 2 + 6 = 17', [6]),
    row('Batch 3', '5', [0]),
  ]),
  'nested-rollback': scene('The inner failure restores b. The outer commits.', 'a=2 b=5 c=3', [
    row('Outer', 'a=2 b=5'),
    row('Inner', 'a=2 b=7', [], [1]),
    row('Restore', 'a=2 b=5', [1]),
  ]),
  'traced-power': scene(
    'Follow calls to 0, then return in reverse.',
    'power(3, 5)\n  power(3, 4)\n    power(3, 2)\n      power(3, 1)\n        power(3, 0)\n        = 1\n      = 3\n    = 9\n  = 81\n= 243',
    [row('Exponent', '5 4 2 1 0', [4]), row('Return', '243 81 9 3 1', [0])],
    '3⁵ = 243',
  ),
  'cooperative-downloads': scene(
    'Tasks take turns. Bo finishes first.',
    'ann bo cy ann cy cy\n8 2 3\nbo ann cy',
    [
      row('Turns', 'ann bo cy ann cy cy', [1]),
      row('Totals', '8 2 3'),
      row('Finish', 'bo ann cy', [0]),
    ],
    'Totals in input order  ·  8 2 3',
  ),
  'typed-min-stacks': scene('Pop fig. Pear becomes the smallest word.', '9\nfig\nfig\npear', [
    row('Integers', '10 9', [1]),
    row('Words', 'pear fig', [1]),
    row('After pop', 'pear', [0]),
  ]),
  'install-order': scene(
    'Install dependencies first. Break ties by name.',
    'db json http web app',
    [row('Ready', 'db json', [0]), row('Next', 'json http web', [0]), row('Last', 'app', [0])],
  ),
};
