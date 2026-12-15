import type { SceneBookTopic } from './sceneBookTypes';

export type SceneBookTopicMeta = Omit<SceneBookTopic, 'entries'>;

/**
 * Topic masthead and book order — the one source for every topic's title and
 * blurb. No volume entries: importing this file must not pull any
 * scene-book prose or artwork into the chunk; each volume loads on demand when
 * the reader opens that topic (or a deep link lands on a problem inside it).
 */
export const SCENE_BOOK_TOPIC_META: readonly SceneBookTopicMeta[] = [
  {
    id: 'arrays',
    title: 'Arrays',
    blurb: 'One strange picture. One reliable solving trigger.',
  },
  {
    id: 'dp',
    title: 'Dynamic programming',
    blurb: 'Name the state, then let the table fill itself.',
  },
  {
    id: 'graphs',
    title: 'Graphs',
    blurb: 'Nodes, edges, and the order you are allowed to visit them.',
  },
  {
    id: 'strings',
    title: 'Strings',
    blurb: 'Count the letters, or walk them — rarely both.',
  },
  {
    id: 'hash-maps',
    title: 'Hash maps',
    blurb: 'Count first. Read the tally second.',
  },
  {
    id: 'stacks-queues',
    title: 'Stacks & queues',
    blurb: 'Only one end is reachable — choose which.',
  },
  {
    id: 'trees',
    title: 'Trees',
    blurb: 'Where the visit happens decides everything.',
  },
  {
    id: 'tries',
    title: 'Tries',
    blurb: 'One character per edge; the terminal marker is its own fact.',
  },
  {
    id: 'matrices',
    title: 'Matrices',
    blurb: 'Rows, columns, and the order you sweep them in.',
  },
  {
    id: 'linked-lists',
    title: 'Linked lists',
    blurb: 'You only hold the carriage you have reached.',
  },
  {
    id: 'heaps',
    title: 'Heaps',
    blurb: 'The root is always the most urgent thing you hold.',
  },
  {
    id: 'binary-search',
    title: 'Binary search',
    blurb:
      'Halve the window; the answer never leaves the half you keep — and where halving is impossible, retire a side instead.',
  },
  {
    id: 'backtracking',
    title: 'Backtracking',
    blurb: 'Choose, explore, un-choose — and prune before you recurse.',
  },
  {
    id: 'intervals',
    title: 'Intervals',
    blurb: 'Sort by the right end, then carry one endpoint across the scan.',
  },
  {
    id: 'prefix-sum',
    title: 'Prefix sums',
    blurb: 'A range is the difference of two running totals.',
  },
  {
    id: 'math',
    title: 'Math & bits',
    blurb: 'Lamps, digits and carries — the loop is usually not the answer.',
  },
  {
    id: 'design',
    title: 'Design',
    blurb: 'Two structures, and the agreement between them is the invariant.',
  },
  {
    id: 'streams-io',
    title: 'Streams & I/O',
    blurb: 'One pass, and you may only keep what you can afford.',
  },
  {
    id: 'database',
    title: 'Databases',
    blurb: 'Group first, rank inside the group, then filter on the rank.',
  },
];
