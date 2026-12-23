import type { MindMapAtlasTabId } from './mindMapAtlasData';

export type MindMapBranchVisualKind =
  | 'sequence'
  | 'pointers'
  | 'prefix'
  | 'cycle'
  | 'tokens'
  | 'window'
  | 'stack'
  | 'split'
  | 'hash'
  | 'links'
  | 'race'
  | 'queue'
  | 'tree'
  | 'trie'
  | 'heap'
  | 'grid'
  | 'database'
  | 'backtrack'
  | 'graph'
  | 'binary'
  | 'dp'
  | 'sort'
  | 'interval'
  | 'number'
  | 'stream'
  | 'system';

export type MindMapBranchVisualSpec = {
  kind: MindMapBranchVisualKind;
  variant: 0 | 1 | 2 | 3;
};

type BranchVisualRegistry = Record<MindMapAtlasTabId, Record<string, MindMapBranchVisualSpec>>;

export const MIND_MAP_BRANCH_VISUALS = {
  arrays: {
    sweep: { kind: 'sequence', variant: 0 },
    meet: { kind: 'pointers', variant: 1 },
    accumulate: { kind: 'prefix', variant: 2 },
    place: { kind: 'cycle', variant: 3 },
  },
  strings: {
    normalize: { kind: 'tokens', variant: 0 },
    cover: { kind: 'window', variant: 1 },
    parse: { kind: 'stack', variant: 2 },
    segment: { kind: 'split', variant: 3 },
  },
  'hash-maps': {
    count: { kind: 'hash', variant: 0 },
    match: { kind: 'hash', variant: 1 },
    remember: { kind: 'links', variant: 2 },
    balance: { kind: 'prefix', variant: 3 },
  },
  'linked-lists': {
    guard: { kind: 'links', variant: 0 },
    flip: { kind: 'links', variant: 1 },
    race: { kind: 'race', variant: 2 },
    align: { kind: 'links', variant: 3 },
  },
  'stacks-queues': {
    frame: { kind: 'stack', variant: 0 },
    resolve: { kind: 'stack', variant: 1 },
    expire: { kind: 'queue', variant: 2 },
    process: { kind: 'queue', variant: 3 },
  },
  trees: {
    return: { kind: 'tree', variant: 0 },
    layer: { kind: 'tree', variant: 1 },
    order: { kind: 'tree', variant: 2 },
    relate: { kind: 'tree', variant: 3 },
  },
  tries: {
    build: { kind: 'trie', variant: 0 },
    branch: { kind: 'trie', variant: 1 },
    walk: { kind: 'trie', variant: 2 },
    augment: { kind: 'trie', variant: 3 },
  },
  heaps: {
    limit: { kind: 'heap', variant: 0 },
    merge: { kind: 'heap', variant: 1 },
    balance: { kind: 'heap', variant: 2 },
    frontier: { kind: 'heap', variant: 3 },
  },
  matrices: {
    walk: { kind: 'grid', variant: 0 },
    connect: { kind: 'grid', variant: 1 },
    transform: { kind: 'grid', variant: 2 },
    explore: { kind: 'grid', variant: 3 },
  },
  database: {
    shape: { kind: 'database', variant: 0 },
    summarize: { kind: 'database', variant: 1 },
    rank: { kind: 'database', variant: 2 },
    protect: { kind: 'database', variant: 3 },
  },
  backtracking: {
    enumerate: { kind: 'backtrack', variant: 0 },
    arrange: { kind: 'backtrack', variant: 1 },
    partition: { kind: 'backtrack', variant: 2 },
    navigate: { kind: 'backtrack', variant: 3 },
  },
  graphs: {
    reach: { kind: 'graph', variant: 0 },
    explore: { kind: 'graph', variant: 1 },
    organize: { kind: 'graph', variant: 2 },
    weigh: { kind: 'graph', variant: 3 },
  },
  'binary-search': {
    locate: { kind: 'binary', variant: 0 },
    bound: { kind: 'binary', variant: 1 },
    decode: { kind: 'binary', variant: 2 },
    answer: { kind: 'binary', variant: 3 },
  },
  'dynamic-programming': {
    line: { kind: 'dp', variant: 0 },
    choose: { kind: 'dp', variant: 1 },
    move: { kind: 'dp', variant: 2 },
    align: { kind: 'dp', variant: 3 },
  },
  greedy: {
    order: { kind: 'sort', variant: 0 },
    extend: { kind: 'graph', variant: 1 },
    pair: { kind: 'pointers', variant: 2 },
    schedule: { kind: 'heap', variant: 3 },
  },
  'sliding-window': {
    fix: { kind: 'window', variant: 0 },
    satisfy: { kind: 'window', variant: 1 },
    limit: { kind: 'window', variant: 2 },
    extreme: { kind: 'window', variant: 3 },
  },
  sorting: {
    merge: { kind: 'sort', variant: 0 },
    partition: { kind: 'sort', variant: 1 },
    prioritize: { kind: 'heap', variant: 2 },
    distribute: { kind: 'sort', variant: 3 },
  },
  intervals: {
    fold: { kind: 'interval', variant: 0 },
    choose: { kind: 'interval', variant: 1 },
    sweep: { kind: 'interval', variant: 2 },
    index: { kind: 'interval', variant: 3 },
  },
  'prefix-sum': {
    query: { kind: 'prefix', variant: 0 },
    match: { kind: 'prefix', variant: 1 },
    update: { kind: 'prefix', variant: 2 },
    expand: { kind: 'prefix', variant: 3 },
  },
  math: {
    reduce: { kind: 'number', variant: 0 },
    cycle: { kind: 'number', variant: 1 },
    bits: { kind: 'number', variant: 2 },
    digits: { kind: 'number', variant: 3 },
  },
  'streams-io': {
    summarize: { kind: 'stream', variant: 0 },
    prioritize: { kind: 'heap', variant: 1 },
    buffer: { kind: 'stream', variant: 2 },
    govern: { kind: 'stream', variant: 3 },
  },
  design: {
    contract: { kind: 'system', variant: 0 },
    index: { kind: 'database', variant: 1 },
    policy: { kind: 'system', variant: 2 },
    scale: { kind: 'system', variant: 3 },
  },
} satisfies BranchVisualRegistry;
