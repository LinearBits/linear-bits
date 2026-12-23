import type { SpliceLevel } from './spliceTypes';

export const LEVELS: SpliceLevel[] = [
  {
    id: 'sp-01',
    title: 'Round the ring',
    objective: 'Count two round a ring of five and cut every second soldier until one stands.',
    lesson:
      'A singly linked ring only lets you cut the node AFTER the cursor — cur.next = cur.next.next — because nothing behind you can be reached. So the count runs k−1 steps, stops one short, and cuts the kth from there.',
    mode: 'josephus',
    values: [1, 2, 3, 4, 5],
    k: 2,
    par: 8,
  },
  {
    id: 'sp-02',
    title: 'Both sides of the cut',
    objective: 'Walk a doubly linked list of six and delete every second node on both sides.',
    lesson:
      'A doubly linked node cuts itself out: prev.next = next is the forward write, and next.prev = prev is the back write. Skip the second and the list still reads fine forwards while every backwards walk lands on a ghost.',
    mode: 'kth',
    values: [12, 7, 19, 4, 23, 9],
    k: 2,
    par: 8,
  },
  {
    id: 'sp-03',
    title: 'Find the seam',
    objective:
      'Link three values into a sorted ring: a plain gap, past the maximum, and below the minimum.',
    lesson:
      'A sorted ring has one place where the order breaks — the maximum pointing back at the minimum. A value that fits no ordinary gap belongs at that seam, and the head you were handed can be anywhere on the ring.',
    mode: 'sortedRing',
    values: [3, 5, 8, 1],
    inserts: [6, 9, 2],
    par: 12,
  },
  {
    id: 'sp-04',
    title: 'Most recent to the front',
    objective:
      'Run four cache ops at capacity two: get hits move to the front, an overflow evicts the tail.',
    lesson:
      'The hash map is why nothing walks: it hands you the node, the node knows its own prev, and the splice is O(1). Every get or put is unlink + insert behind the head; over capacity, tail.prev is the least recently used and goes first.',
    mode: 'lru',
    values: [],
    capacity: 2,
    ops: [
      { kind: 'put', key: 1, value: 10 },
      { kind: 'put', key: 2, value: 20 },
      { kind: 'get', key: 1 },
      { kind: 'put', key: 3, value: 30 },
    ],
    par: 18,
  },
  {
    id: 'sp-05',
    title: 'The whole strip',
    objective:
      'Six ops, capacity two: hits, a miss, an eviction and an overwrite, no pointer left stale.',
    lesson:
      'Every op is the same handful of writes, and the order never changes: lift the node (forward, then back), hook it in behind the head (forward, then back), evict tail.prev when the cache runs over. That rhythm is the whole design.',
    mode: 'lru',
    values: [],
    capacity: 2,
    ops: [
      { kind: 'put', key: 4, value: 40 },
      { kind: 'put', key: 7, value: 70 },
      { kind: 'get', key: 4 },
      { kind: 'put', key: 9, value: 90 },
      { kind: 'get', key: 7 },
      { kind: 'put', key: 4, value: 44 },
    ],
    par: 25,
  },
];

export const LEVEL_IDS = LEVELS.map((level) => level.id);
