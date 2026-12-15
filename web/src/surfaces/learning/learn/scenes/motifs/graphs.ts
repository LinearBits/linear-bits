export const MOTIFS_GRAPHS = {
  // Graphs — stations and tracks
  'station-stamp': {
    token: 'Stamped station',
    meaning: 'Visited once, never stamped twice',
  },
  'open-frontier': {
    token: 'Station frontier',
    meaning: 'Stations still waiting to be opened',
  },
  'mark-on-push': {
    token: 'Stamp at the gate',
    meaning: 'Stamp on push, not on pop',
  },
  'grid-scan': {
    token: 'Row-major scout',
    meaning: 'Scan cells until unstamped land appears',
  },
  'flood-sink': {
    token: 'Sunken island',
    meaning: 'Flood fill stamps a whole component',
  },
  'component-count': {
    token: 'Component tally',
    meaning: 'One increment per new component',
  },
  'two-colour-split': {
    token: 'Two-color paint',
    meaning: 'Every track joins opposite colors',
  },
  'colour-clash': {
    token: 'Same-color track',
    meaning: 'One track joins two like colors',
  },

  // Graphs — ordering and weight
  'in-degree-board': {
    token: 'In-degree board',
    meaning: 'Tracks still pointing at a station',
  },
  'finish-stack': {
    token: 'Finish stack',
    meaning: 'Pushed only after everything downstream',
  },
  'emitted-order': {
    token: 'Departure board',
    meaning: 'The order actually produced',
  },
  'cycle-verdict': {
    token: 'Looping track',
    meaning: 'A cycle proves no order exists',
  },
  'tentative-distance': {
    token: 'Pencilled distance',
    meaning: 'Best known so far, still improvable',
  },
  'settled-distance': {
    token: 'Inked distance',
    meaning: 'Popped, and can never improve',
  },
  'nearest-first-pop': {
    token: 'Nearest station first',
    meaning: 'The frontier hands out the smallest',
  },
  'priority-frontier': {
    token: 'Weighted frontier',
    meaning: 'Frontier ordered by distance',
  },
  'edge-relaxation': {
    token: 'Shortcut check',
    meaning: 'A cheaper route overwrites and pushes',
  },
  'nonnegative-tracks': {
    token: 'No downhill tracks',
    meaning: 'Weights never reduce a settled cost',
  },

  // Graphs — disjoint sets
  'parent-chain': {
    token: 'Parent doors',
    meaning: 'Each node points at its parent',
  },
  'set-representative': {
    token: 'Representative station',
    meaning: 'The root a whole set answers to',
  },
  'union-by-size': {
    token: 'Smaller root hangs under',
    meaning: 'Link smaller beneath larger',
  },
  'path-compression': {
    token: 'Flattened climb',
    meaning: 'Every node repoints at the root',
  },
  'same-root-skip': {
    token: 'Matching roots gate',
    meaning: 'Shared root closes a cycle; skip it',
  },

  // Graphs — implicit graphs, clocks and bridges
  'implicit-node': {
    token: 'Word on a door plate',
    meaning: 'A state is a node no adjacency list stores',
  },
  'generated-neighbour': {
    token: 'One-letter difference',
    meaning: 'Edges produced by a rule, not a list',
  },
  'visited-on-push': {
    token: 'Stamp at the gate',
    meaning: 'Mark when enqueued, never when popped',
  },
  'level-count': {
    token: 'Knots in the rope',
    meaning: 'BFS depth is the shortest hop count',
  },
  'clone-mirror': {
    token: 'Twin station',
    meaning: 'A map from each original node to its copy',
  },
  'path-stack': {
    token: 'Breadcrumb rope',
    meaning: 'The current root-to-node path',
  },
  'state-tuple': {
    token: 'Three-dial lock',
    meaning: 'The node carries extra state beyond position',
  },
  'multi-source-sum': {
    token: 'Shared tally board',
    meaning: 'Distances summed over every source',
  },
  'reach-count-gate': {
    token: 'Turnstile count',
    meaning: 'Only cells reached by every source qualify',
  },
  'all-pairs-relax': {
    token: 'Third town in the middle',
    meaning: 'Route i → k → j may beat i → j',
  },
  'bottleneck-cost': {
    token: 'Rising waterline',
    meaning: 'A path costs as much as its worst step',
  },
  'time-ordered-edges': {
    token: 'Timed handshakes',
    meaning: 'Process edges in time or weight order',
  },
  'degree-tally': {
    token: 'Spokes counted at the hub',
    meaning: 'How many edges touch a node',
  },
  'shared-edge-discount': {
    token: 'Shared spoke',
    meaning: 'A direct edge is counted once, not twice',
  },
  'discovery-clock': {
    token: 'Numbered arrival stamps',
    meaning: 'DFS discovery time per node',
  },
  'low-link': {
    token: 'Rope back to an ancestor',
    meaning: 'The earliest node reachable without the parent edge',
  },
  'bridge-edge': {
    token: 'Only plank across',
    meaning: 'Removing it splits the component',
  },
  'relative-heading': {
    token: 'Compass carried by the robot',
    meaning: 'Coordinates kept relative to the start',
  },
} as const;
