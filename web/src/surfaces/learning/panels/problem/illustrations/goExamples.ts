import { row, scene, type PracticeExample } from './practiceExample';

export const goExamples: Readonly<Record<string, PracticeExample>> = {
  'invoice-in-cents': scene('Multiply the unit price, then add delivery.', '795', [
    row('Items', '240 × 3 = 720', [4]),
    row('Delivery', '720 + 75 = 795', [4]),
  ]),
  'stopwatch-readout': scene('Split the remainder into minutes and seconds.', '1:02:05', [
    row('Seconds', '3725'),
    row('Hours', '3600 + 125', [1]),
    row('Rest', '120 + 5', [2]),
  ]),
  'courier-quote': scene('12 kg rules out 3. The lower ID wins the tie.', '5 1440', [
    row('Courier', '7 3 5 8', [2], [1]),
    row('Limit kg', '20 10 15 50', [2], [1]),
    row('Cost', '1440 — 1440 2400', [0, 2]),
  ]),
  'temperature-window': scene('Subtract the prefix at 1 from the one at 3.', '5', [
    row('Changes', '3 −2 7 5', [1, 2]),
    row('Prefix', '0 3 1 8 13', [1, 3]),
    row('Sum', '8 − 3 = 5', [4]),
  ]),
  'playlist-rotation': scene('Move the final two tracks to the front.', '4 5 1 2 3', [
    row('Before', '1 2 3 4 5', [3, 4]),
    row('After', '4 5 1 2 3', [0, 1]),
  ]),
  'forked-timeline': scene(
    'Limit capacity to 2 before each append.',
    '10 20 99\n10 20 77\n10 20 30 40',
    [
      row('Branch A', '10 20 99', [2]),
      row('Branch B', '10 20 77', [2]),
      row('Original', '10 20 30 40', [2, 3]),
    ],
    'Original unchanged',
  ),
  'studio-peak-hours': scene('On day 0, three bookings overlap at 11.', '3 0 0 2 0 0 0', [
    row('Hour', '9 10 11 12', [2]),
    row('Day 0', '1 1 3 1', [2]),
    row('Day 3', '1 2 1 1', [1]),
  ]),
  'duplicate-parcel': scene('GX is the first parcel to repeat.', '2', [
    row('Index', '0 1 2 3 4', [2]),
    row('Scan', 'GX AX GX Q AX', [0, 2]),
  ]),
  'top-request': scene('Moon and sun tie. Moon sorts first.', 'moon 2', [
    row('Song', 'moon sky star sun', [0, 3]),
    row('Votes', '2 1 1 2', [0, 3]),
  ]),
  'sorted-ledger': scene('Drop the zero balance and sort the keys.', 'api:7\ndb:5', [
    row('ops', '10 − 10 = 0', [], [4]),
    row('db', '−4 + 9 = 5', [4]),
    row('api', '7', [0]),
  ]),
  'battery-ledger': scene('Stop before the first negative charge.', '2', [
    row('Change', '−2 +4 −8 +3', [0, 1], [2, 3]),
    row('Charge', '5 3 7 −1', [1, 2], [3]),
  ]),
  'gift-card-pair': scene('The best pair under 44 costs 39.', '39', [
    row('Prices', '5 12 19 26 34 41', [0, 4]),
    row('Too high', '5 + 41 = 46', [], [4]),
    row('Fits', '5 + 34 = 39', [4]),
  ]),
  'quiet-hours': scene('Three consecutive hours fit the limit of 7.', '3', [
    row('Noise', '3 1 4 1 5 9', [1, 2, 3]),
    row('Sum', '1 + 4 + 1 = 6', [6]),
  ]),
  'packet-halves': scene('Round down after each cut. Stop at 2.', '2', [
    row('Size', '9 → 4 → 2', [4]),
    row('Cuts', '0 → 1 → 2', [4]),
  ]),
  'amplifier-chain': scene('Square 729, then multiply by 3 modulo 1000.', '323', [
    row('Power', '0 1 3 6 12 13', [3, 4, 5]),
    row('Value', '1 3 27 729 441 323', [3, 4, 5]),
  ]),
  'batch-checksums': scene('Weight each value by its one-based position.', '21 0 17', [
    row('Batch 0', '4 + 2 + 15 = 21', [6]),
    row('Batch 1', 'Empty → 0', [2]),
    row('Batch 2', '−3 + 20 = 17', [4]),
  ]),
  'cancel-first-stop': scene('Remove the first 8. Keep the second one.', '3 4 8 9', [
    row('Route', '3 8 4 8 9', [3], [1]),
    row('Relink', '3 → 4 → 8 → 9', [0, 2]),
  ]),
  'parking-tariffs': scene(
    'The first bike stay is free. Cap the van fee.',
    '900\n0\n2000\n300\n3200',
    [
      row('Vehicle', 'car bike van bike'),
      row('Hours', '3 1 7 5', [1, 2]),
      row('Fee', '900 0 2000 300', [1, 2]),
    ],
    'Total 3200 cents',
  ),
  'price-tag-tree': scene('Follow the search path to the best fit.', '30 2\n-1\n60 1', [
    row('Limit 35', '40 → 20 → 30', [4]),
    row('Limit 5', '40 → 20 → 10', [], [0, 2, 4]),
    row('Limit 99', '40 → 60', [2]),
  ]),
  'prefix-directory': scene('Count words that begin with each prefix.', '3\n1\n1', [
    row('ca', 'car cart cat', [0, 1, 2]),
    row('cart', 'cart', [0]),
    row('do', 'dog', [0]),
  ]),
  'checkpoint-stack': scene('Each zero removes the latest checkpoint.', '10', [
    row('Commands', '10 20 0 30 0', [2, 4]),
    row('Undo 20', '10 20', [0], [1]),
    row('Undo 30', '10 30', [0], [1]),
  ]),
  'warmer-day': scene('Day 2 waits three days for 76 degrees.', '1 1 3 2 1 0', [
    row('Day', '0 1 2 3 4 5', [2, 5]),
    row('Temp', '73 74 75 71 69 76', [2, 5]),
    row('Wait', '1 1 3 2 1 0', [2]),
  ]),
  'steady-signal': scene('The longest run starts at 1. Its spread is 3.', '5 1', [
    row('Signal', '5 7 6 9 8 8 12 10', [1, 2, 3, 4, 5]),
    row('Spread', '9 − 6 = 3', [4]),
  ]),
  'first-thermostat': scene('Choose the first reading at least 18.', '2', [
    row('Index', '0 1 2 3 4 5', [2]),
    row('Reading', '1 8 18 18 26 40', [2]),
  ]),
  leaderboard: scene(
    'Sort by score. Bo wins the tie by name.',
    'ada 45\nbo 30\nkai 30\nzed 12',
    [row('Name', 'ada bo kai zed', [1, 2]), row('Score', '45 30 30 12', [1, 2])],
    'ada 45  ·  bo 30  ·  kai 30  ·  zed 12',
  ),
  'delivery-windows': scene('The first range covers indexes 2 to 4.', '3\n2\n0', [
    row('Sorted', '3 9 12 14 14 17 20', [2, 3, 4]),
    row('Range', '12–14 15–30 10–5', [0]),
    row('Count', '3 2 0', [0]),
  ]),
  'paint-batches': scene('Merge the two smallest. Pay 7 + 13 + 22.', '42', [
    row('Start', '2 5 6 9', [0, 1]),
    row('After 7', '6 7 9', [0, 1]),
    row('After 13', '9 13', [0, 1]),
  ]),
  'urgent-dispatch': scene(
    'Higher priority goes first. Break ties by arrival.',
    'B2\nC9\nA7\nD4\nidle',
    [
      row('Arrival', 'A7 B2 C9 D4'),
      row('Priority', '3 5 5 3', [1, 2]),
      row('Send', 'B2 C9 A7 D4 idle', [0, 1]),
    ],
  ),
  'ferry-network': scene('Three networks. The largest has three islands.', '3 3', [
    row('Network 1', '0 1 2', [0, 1, 2]),
    row('Network 2', '3 4'),
    row('Network 3', '5'),
  ]),
  'streetlight-hops': scene('Breadth-first search reaches 4 in three hops.', '3', [
    row('Start', '0 → 2 → 3 → 4', [0, 2, 4, 6]),
    row('Distance', '0 1 1 2 3', [4]),
  ]),
  'pond-count': scene('Each letter marks one edge-connected pond.', '3', [
    row('', 'A A · ·', [0, 1]),
    row('', '· A · B', [1, 3]),
    row('', 'C · · B', [0, 3]),
  ]),
  'wifi-reach': scene('Two routers start at 0. One desk is cut off.', '3 1', [
    row('', '0 1 2 # ?', [0], [4]),
    row('', '1 # 3 # #', [2]),
    row('', '2 3 2 1 0', [1, 4]),
  ]),
  'deployment-waves': scene(
    'Deploy ready services together. 5 and 6 cycle.',
    '3\n0 1\n2 4\n3\nstuck 2',
    [row('Wave 1', '0 1', [0, 1]), row('Wave 2', '2 4', [0, 1]), row('Wave 3', '3', [0])],
    '3 waves  ·  2 stuck',
  ),
  'toll-stairs': scene('Land on stairs 1, 2 and 4 for 1 + 2 + 1.', '4', [
    row('Stair', '0 1 2 3 4', [1, 2, 4]),
    row('Toll', '5 1 2 8 1', [1, 2, 4]),
    row('Best', '5 1 3 9 4', [4]),
  ]),
  'orchard-path': scene('Best route goes down twice, then right.', '14', [
    row('', '2 0 3 #', [0]),
    row('', '1 # 4 1', [0]),
    row('', '5 2 1 3', [0, 1, 2, 3]),
  ]),
  'lock-combos': scene(
    'Each group of three distinct digits sums to 9.',
    '1 2 6\n1 3 5\n2 3 4',
    [row('Choice 1', '1 2 6'), row('Choice 2', '1 3 5'), row('Choice 3', '2 3 4')],
    '3 combinations',
  ),
  'feature-flags': scene('Only bit 5 stays on. Its value is 32.', 'yes\nno\n32 1', [
    row('Bit', '5 4 3 2 1 0', [2]),
    row('Before', '1 0 1 0 0 1', [2]),
    row('After', '1 0 0 0 0 0', [0]),
  ]),
  'unicode-stamps': scene('Count distinct runes. The second a repeats.', '3', [
    row('Stamps', 'a 🌿 a é', [], [2]),
    row('Unique', 'a 🌿 é', [0, 1, 2]),
  ]),
  'sensor-log': scene('Reject the decimal and the nonnumeric token.', '15 2', [
    row('Valid', '12 −4 +7', [0, 1, 2]),
    row('Invalid', '3.5 x9', [], [0, 1]),
    row('Sum', '12 − 4 + 7 = 15', [6]),
  ]),
  'run-length-banner': scene('Write each run once. Omit counts of one.', 'a3bc4d', [
    row('Input', 'a a a b c c c c d', [0, 1, 2, 4, 5, 6, 7]),
    row('Runs', 'a3 b c4 d', [0, 2]),
  ]),
  'bounded-mailbox': scene(
    'The two slots are full, so 9 is dropped.',
    '5\n8\n4\nempty\ndropped 1',
    [
      row('Full', '5 8 9', [0, 1], [2]),
      row('Read 5', '8 4', [1]),
      row('Receive', '5 8 4 empty', [0, 1, 2]),
    ],
    '5  ·  8  ·  4  ·  empty  ·  dropped 1',
  ),
  'word-tally-workers': scene('Merge the worker counts. Blue sorts first.', 'blue 3\nred 3', [
    row('Word', 'blue red gold jade teal', [0, 1]),
    row('Count', '3 3 1 1 1', [0, 1]),
  ]),
  'cancel-cascade': scene('Cancel 1 and 5. Their children stop too.', '5\n0 2', [
    row('Context', '0 1 2 3 4 5 6', [0, 2], [1, 3, 4, 5, 6]),
    row('Parent', '– 0 0 1 1 2 5', [0, 2]),
    row('Active', '0 2', [0, 1]),
  ]),
  'subtest-names': scene(
    'Replace spaces. Number duplicate names.',
    'TestClamp/below_range\nTestClamp/above_range\nTestClamp/below_range#01\nTestClamp/below_range#02\nTestClamp/edge',
    [
      row('First', 'below_range'),
      row('Repeat', 'below_range#01', [0]),
      row('Repeat', 'below_range#02', [0]),
    ],
    '5 unique names under TestClamp',
  ),
};
