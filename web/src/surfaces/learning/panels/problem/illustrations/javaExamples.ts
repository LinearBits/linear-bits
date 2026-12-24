export type ExampleRow = {
  label: string;
  values: string[];
  focus: number[];
  muted: number[];
};

export type JavaExample = {
  caption: string;
  result: string;
  rows?: ExampleRow[];
  diagram?: 'mirror' | 'gap' | 'compass' | 'intervals' | 'tree' | 'roads' | 'critical';
};

function row(
  label: string,
  values: string,
  focus: number[] = [],
  muted: number[] = [],
): ExampleRow {
  return { label, values: values.split(' '), focus, muted };
}

export const javaExamples: Readonly<Record<string, JavaExample>> = {
  'telemetry-gap': {
    diagram: 'gap',
    caption: 'Subtract as long, then take the absolute value.',
    result: '27',
  },
  'rover-heading': {
    diagram: 'compass',
    caption: 'Follow each turn from north.',
    result: 'SOUTH',
  },
  'active-tickets': {
    caption: 'Remove the first match. Skip missing 99.',
    rows: [
      row('Add', '15 22 15', [0]),
      row('−15, +30', '22 15 30', [0]),
      row('−99, −22', '15 30', [0, 1]),
    ],
    result: '15 30',
  },
  'trail-elevation': {
    caption: 'For days 0–2, subtract prefix 0 from prefix 3.',
    rows: [
      row('Change', '4 −2 7 0 3', [0, 1, 2]),
      row('Prefix', '0 4 2 9 9 12', [0, 3]),
      row('Totals', '9 −2 10', [0]),
    ],
    result: '9 -2 10',
  },
  'exhibit-votes': {
    caption: 'Ant and bee tie. Ant comes first alphabetically.',
    rows: [
      row('Votes', 'bee ant bee owl ant', [1, 4]),
      row('Tally', 'ant×2 bee×2 owl×1', [0, 1]),
      row('Winner', 'ant 2', [0, 1]),
    ],
    result: 'ant 2',
  },
  'anagram-shelves': {
    caption: 'Three keys. The largest group has three words.',
    rows: [row('aet', 'tea eat ate', [0, 1, 2]), row('ant', 'tan nat'), row('abt', 'bat')],
    result: '3 3',
  },
  'budget-window': {
    caption: 'The longest window within 4 costs 2 + 0 + 1 = 3.',
    rows: [
      row('Charges', '2 1 3 2 0 1', [3, 4, 5]),
      row('Length 4', '3 + 2 + 0 + 1 = 6', [], [8]),
      row('Length 3', '2 + 0 + 1 = 3', [6]),
    ],
    result: '3',
  },
  'ferry-pairs': {
    caption: 'Limit 6. Send 6 alone, then pair the ends.',
    rows: [
      row('Trip 1', '6', [0]),
      row('Trip 2', '1 + 5 = 6', [0, 2]),
      row('Trip 3', '2 + 4 = 6', [0, 2]),
    ],
    result: '3',
  },
  'mirror-serial': {
    diagram: 'mirror',
    caption: 'All pairs match. The bounds cross at 3 and 2.',
    result: 'YES',
  },
  'stepping-stones': {
    caption: 'Skip stone 2. Add the next three counts.',
    rows: [
      row('Stone', '0 1 2 3 4', [0, 4], [2]),
      row('Ways', '3 2 0 1 1', [0]),
      row('From 0', '2 + 0 + 1 = 3', [6]),
    ],
    result: '3',
  },
  'odometer-snapshot': {
    caption: 'The alias changes the original. The copy keeps 127.',
    rows: [
      row('Alias', '120 + 7 → 127', [4]),
      row('Copy', '127', [0]),
      row('Original', '127 + 12 → 139', [4]),
    ],
    result: '139 127',
  },
  'prefix-counter': {
    caption: 'Count words that start with each prefix.',
    rows: [
      row('ca', 'car cart cat', [0, 1, 2]),
      row('car', 'car cart', [0, 1]),
      row('z', '0 matches', [0]),
    ],
    result: '3 2 0',
  },
  'dispatch-desk': {
    caption: 'Each zero serves the oldest waiting request.',
    rows: [
      row('Events', '0 31 20 0 5 0 0 0', [3, 5, 6], [0, 7]),
      row('Queue', '31 → 20 → 5', [0]),
      row('Served', '31 20 5', [0, 1, 2]),
    ],
    result: '31 20 5',
  },
  'coldest-window': {
    caption: 'Slide by one. The deque front gives each minimum.',
    rows: [
      row('Readings', '4 2 12 3 1 5', [1, 2, 3]),
      row('Window', '2 12 3', [0]),
      row('Minima', '2 2 1 1', [1]),
    ],
    result: '2 2 1 1',
  },
  'rank-stations': {
    caption: 'Sort by score, then by ID. Bay wins the tie.',
    rows: [row('Station', 'bay west arch dock', [0, 1]), row('Score', '9 9 5 −2', [0, 1])],
    result: 'bay west arch dock',
  },
  'delivery-windows': {
    caption: 'The range 5–9 spans sorted indices 1 through 4.',
    rows: [
      row('Sorted', '1 5 5 7 9 12', [1, 2, 3, 4]),
      row('Range', '5–9 0–0 10–20', [0]),
      row('Count', '4 0 1', [0]),
    ],
    result: '4 0 1',
  },
  'cable-islands': {
    caption: 'A cable only counts if it joins two groups.',
    rows: [
      row('Cable', '0–1 1–2 0–2 3–4 4–3', [0, 1, 3], [2, 4]),
      row('Groups', '5 4 4 3 3', [0, 1, 3]),
      row('Islands', '0,1,2 3,4 5', [0, 1, 2]),
    ],
    result: '3',
  },
  'rope-splicing': {
    caption: 'Join the shortest two each time. Pay 5 + 9 + 15.',
    rows: [
      row('Heap', '2 3 4 6', [0, 1]),
      row('After 5', '4 5 6', [0, 1]),
      row('After 9', '6 9', [0, 1]),
    ],
    result: '29',
  },
  'rescue-zones': {
    caption: 'Flood each group. Ignore diagonals.',
    rows: [row('', 'A A · ·', [0, 1]), row('', '· A · B', [1, 3]), row('', 'C · · B', [0, 3])],
    result: '3',
  },
  'station-distances': {
    diagram: 'roads',
    caption: 'Start at 0 and 3. Neither reaches 4 or 5.',
    result: '0 1 1 0 -1 -1',
  },
  'choose-demos': {
    caption: 'Two subsets total 5 minutes.',
    rows: [
      row('Demos', '1 2 3 4'),
      row('Choice 1', '1 + 4 = 5', [0, 2]),
      row('Choice 2', '2 + 3 = 5', [0, 2]),
    ],
    result: '2',
  },
  'robot-routes': {
    caption: 'Count routes by moving right or down.',
    rows: [row('', '2 1 1', [0]), row('', '1 # 1', [], [1]), row('', '1 1 1', [2])],
    result: '2',
  },
  'shift-flags': {
    caption: 'A second toggle switches 0 and 3 back off.',
    rows: [
      row('Toggle', '0 3 0 2 3', [3]),
      row('Employee', '0 2 3', [1]),
      row('Shift', 'off on off', [1]),
    ],
    result: '1',
  },
  'meter-tokens': {
    caption: 'Add valid int readings. Reject text and overflow.',
    rows: [
      row('Valid', '12 −3 +4', [0, 1, 2]),
      row('Invalid', 'x7 9999999999'),
      row('Sum', '12 − 3 + 4 = 13', [6]),
    ],
    result: '13 2',
  },
  'window-distinct': {
    caption: 'The final window contains three different tags.',
    rows: [
      row('Tags', 'red blue red red green blue', [3, 4, 5]),
      row('Window', 'red green blue', [0, 1, 2]),
      row('Distinct', '2 2 2 3', [3]),
    ],
    result: '2 2 2 3',
  },
  'shuttle-departures': {
    caption: 'Find the first departure at or after the query.',
    rows: [
      row('Ask 20', '15 40', [1]),
      row('Ask 20', '15 25 40', [1]),
      row('Ask 41', '15 40 → −1', [3]),
    ],
    result: '40 25 -1',
  },
  'dock-schedule': {
    diagram: 'intervals',
    caption: 'Only 1–4 and 3–6 overlap. Merge them.',
    result: '1:6 8:10 12:15',
  },
  'sensor-overlap': {
    caption: 'Keep the three channels shared by both receivers.',
    rows: [
      row('A', '3 9 12 20', [0, 1, 3]),
      row('B', '3 7 9 20', [0, 2, 3]),
      row('Both', '3 9 20', [0, 1, 2]),
    ],
    result: '3 3:20',
  },
  'gauge-gap-fill': {
    caption: 'Carry readings forward. Keep the first gap.',
    rows: [row('Log', '– 4 – – −2 –', [1, 4]), row('Filled', '– 4 4 4 −2 −2', [2, 3, 5])],
    result: '- 4 4 4 -2 -2',
  },
  'frost-spread': {
    caption: 'Cold spreads one cell per hour. Eight freeze.',
    rows: [
      row('Start', '3 7 9 4 6'),
      row('Hour 2', '3 −2 −2 −2 1', [1, 2, 3]),
      row('', '−2 −2 −2 −2 −2', [0, 1, 2, 3, 4]),
    ],
    result: '8',
  },
  'garage-tariff': {
    caption: '15 minutes is free. Cap the van at 8 hours.',
    rows: [
      row('Stay', 'C70 B15 V600 C16 B200', [1, 2]),
      row('Hours', '2 0 8 1 4', [1, 2]),
      row('Fee', '6 0 40 3 4', [1, 2]),
    ],
    result: '53 1',
  },
  'price-rule-chain': {
    caption: 'Apply the four rules in order to each base price.',
    rows: [
      row('Rules', '−20 +5 −25% cap60'),
      row('From 100', '80 85 63 60', [3]),
      row('From 50', '30 35 26 26', [3]),
    ],
    result: '60 3 26 3',
  },
  'archive-drawers': {
    diagram: 'tree',
    caption: 'Find 40 in three steps. Then try 75 and 50.',
    result: '3 2 1',
  },
  'rail-yard': {
    caption: 'Drop cars above 40. Reverse the links.',
    rows: [
      row('Cars', '11 12 13 14 15', [], [1, 3]),
      row('Weight', '30 55 20 41 10', [], [1, 3]),
      row('Reverse', '15 → 13 → 11', [0, 2, 4]),
    ],
    result: '15 13 11',
  },
  'whiteboard-undo': {
    caption: 'Drawing 2 clears redo. Redo restores 2.',
    rows: [row('Undo 9', '4 | 9', [2]), row('Draw 2', '4 2 | ∅', [1]), row('Undo 2', '4 | 2', [2])],
    result: '4 2',
  },
  'carry-on-bins': {
    caption: 'When weight exceeds 20, remove the heaviest bag.',
    rows: [
      row('Board', '12 5 6 4 9 3', [], [0, 4]),
      row('Checked', '12 9', [0, 1]),
      row('In bins', '5 + 6 + 4 + 3 = 18', [8]),
    ],
    result: '2 18',
  },
  'build-critical-path': {
    diagram: 'critical',
    caption: 'Build 0, 2 and 3 in order. Total time is 8 min.',
    result: '8',
  },
  'snowed-in-courier': {
    caption: 'Go around the building and shovel once.',
    rows: [
      row('', 'S # · · #', [0]),
      row('', '· # X # T', [0, 4], [2]),
      row('', '· · · # ·', [0, 1, 2, 3, 4]),
    ],
    result: '1',
  },
  'greenhouse-modes': {
    caption: 'With a switch fee of 5, heat wins at hour 4.',
    rows: [
      row('Mode', 'Vent Heat Mist', [1]),
      row('Hour 3', '13 17 13'),
      row('Hour 4', '22 19 22', [1]),
    ],
    result: '19',
  },
  'drone-zones': {
    caption: 'Assign each drone a different zone.',
    rows: [
      row('Drone 0', '1 2 9', [1]),
      row('Drone 1', '1 9 9', [0]),
      row('Drone 2', '9 2 3', [2]),
    ],
    result: '6',
  },
  'length-buckets': {
    caption: 'Group by length. Keep the original order.',
    rows: [
      row('Length 2', 'ox go', [0, 1]),
      row('Length 3', 'sun sky', [0, 1]),
      row('Length 4', 'tree moon', [0, 1]),
    ],
    result: '2 ox go\n3 sun sky\n4 tree moon',
  },
  'shard-sums': {
    caption: 'Read futures in shard order. Add the sums.',
    rows: [
      row('Shard 0', '4 −1 6 → 9', [4]),
      row('Shard 1', '2 8 → 10', [3]),
      row('Shard 2', '3 5 → 8', [3]),
    ],
    result: '9 10 8\n27',
  },
  'tag-tally': {
    caption: 'Merge all four posts. Break ties by tag name.',
    rows: [
      row('Tag', 'go java rust zig', [0, 1, 2]),
      row('Count', '3 3 1 1', [0, 1, 2]),
      row('Top 3', 'go java rust', [0, 1, 2]),
    ],
    result: 'go 3\njava 3\nrust 1',
  },
};

export function javaExampleFor(id: string): JavaExample | undefined {
  if (!id.startsWith('ext-java-')) return undefined;
  const key = id.slice('ext-java-'.length);
  return Object.hasOwn(javaExamples, key) ? javaExamples[key] : undefined;
}
