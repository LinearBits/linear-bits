import type { MemoryGalleryTourItemId } from './publicProblemPreviewContract';

export type ApprovedPublicProblemRoom = Readonly<{
  summary: string;
  caption: string;
  cue: string;
}>;

const APPROVED_PUBLIC_PROBLEM_ROOMS = {
  'two-sum-sorted': {
    summary: 'Find two values in a sorted array whose sum matches a target.',
    caption:
      "The target balance has settled across Ness's shoulders as a yoke; its heavy end dips, sliding the jar under her right palm one bin inward.",
    cue: 'sum too big, right steps in',
  },
  'valid-palindrome-core': {
    summary: 'Decide whether text reads the same forward and backward after normalization.',
    caption:
      "The rail shortens from both ends — each Buffer's prints run on into empty air where rail was, the end vanishing under Bruno's flat hand",
    cue: 'Ends match, step both inward',
  },
  'frequency-counts-core': {
    summary: 'Build counts that show how often each value appears.',
    caption:
      'The second 2-tag climbs the pegboard by itself toward hook 2, nosing under the lens rim to stack on its twin.',
    cue: 'Same value, same hook, pile',
  },
  'reverse-linked-list': {
    summary: 'Reverse the direction of a singly linked list.',
    caption:
      "the old tail link has unhooked itself and glides along the beam toward her hands to become the head, the old head's clip swinging open",
    cue: 'old tail becomes the head',
  },
  'validate-parentheses-core': {
    summary: 'Determine whether brackets are balanced and correctly nested.',
    caption:
      "A column of wood grain stands in empty air between the lifted square plate and the square lid in Buffer's hands — cut from one block",
    cue: 'Closer must match the top',
  },
  'tree-traversals': {
    summary: 'Visit every node of a tree in a defined traversal order.',
    caption:
      "The flights behind Badger's boots flatten into one straight corridor while Gigabyte's ring keeps folding the same treads back into landings.",
    cue: 'Deep first, or level first.',
  },
  'trie-methods-core': {
    summary: 'Implement prefix-tree operations for inserting and finding words.',
    caption:
      'Under the lens the closed box springs open and the drawer around it re-nests into a second word sharing every drawer so far.',
    cue: 'Shared prefix means shared drawers.',
  },
  'heap-operations': {
    summary: 'Maintain priority order while adding and removing heap values.',
    caption:
      "Under Tya's hand a single column of the shelf swaps itself upward trophy by trophy, while every other column stands dead still.",
    cue: 'Repair one ancestor path only.',
  },
  'sorted-matrix-search-core': {
    summary: 'Locate a target in a matrix whose rows and columns are ordered.',
    caption:
      'Every row she rules out slides bodily under the wall like a closing drawer, the floor shrinking between her locked arms.',
    cue: 'Each step deletes a line.',
  },
  'department-salaries-core': {
    summary: 'Return the highest distinct salaries within each department.',
    caption:
      'Under the lens the two equal figures throw one shared shadow, and every figure behind them steps back a rank without moving a boot.',
    cue: 'Rank inside each department separately.',
  },
  subsets: {
    summary: 'Generate every subset of a collection of distinct values.',
    caption:
      'The baskets at the finished tunnel ends are filling with jars that are still standing in the pantry bins above.',
    cue: 'take it or skip it',
  },
  'number-of-islands': {
    summary: 'Count connected land regions in a two-dimensional grid.',
    caption:
      'The island he finishes trenching folds its panels shut behind him and sinks flush into the floor, counted and gone.',
    cue: 'Each new start counts one',
  },
  'topological-sort': {
    summary: 'Order directed-graph vertices so every prerequisite appears first.',
    caption:
      'The parts he mounts on the way up slide along the bench and turn about, the row rebuilding itself backwards.',
    cue: 'Mount only after children finish',
  },
  'binary-search': {
    summary: 'Find a target in a sorted collection by repeatedly narrowing the search.',
    caption:
      'Parallel grooves where earlier partitions stood scar the floor, each pair half as far apart as the last, the newest still cutting itself toward his boots.',
    cue: 'Test middle; discard impossible half.',
  },
  'climbing-stairs': {
    summary: 'Count the distinct ways to reach the top when each move climbs one or two steps.',
    caption:
      'The two earlier jars tip forward on their own and pour their pebbles through the air into the empty jar in the current bin.',
    cue: 'Each stair sums two below',
  },
  'edit-distance': {
    summary: 'Find the minimum edits needed to transform one word into another.',
    caption:
      "The chip under his finger is climbing the diagonal by itself, a new chip forming at every corner where the two rails' tiles match.",
    cue: 'Equal letters take the diagonal',
  },
  'interval-scheduling': {
    summary: 'Choose the largest compatible set of non-overlapping intervals.',
    caption:
      "Every slat Ben's fist passes over slides right on its own until its start clears the gap he just made.",
    cue: 'Earliest finish leaves most room.',
  },
  'minimum-window-substring-core': {
    summary: 'Find the shortest substring containing every required character.',
    caption:
      "The three stacked tiles in the type case pull the frame's left upright inward under Ness's hand, one compartment emptying each time it moves.",
    cue: 'Shrink left while still valid.',
  },
  'three-sum-core': {
    summary: 'Find unique triples whose values sum to zero.',
    caption:
      'A pan scale hangs in the air between her stretched hands and swings itself level the instant the third stone joins the pair.',
    cue: 'Sorted, two hands converge inward.',
  },
  'merge-intervals-core': {
    summary: 'Combine overlapping intervals into disjoint ranges.',
    caption:
      'The slat under his thumbs has already swallowed a third booking that touches neither of the two — three made one.',
    cue: 'Overlapping bookings fuse into one.',
  },
  'subarray-sum-k-core': {
    summary: 'Count contiguous subarrays whose values sum to a target.',
    caption:
      'The stacked tags under the lens spring apart and pull a taut line back to two shelf jars that level themselves to exactly the same fill.',
    cue: 'The complement prefix already hangs.',
  },
  'powx-n-core': {
    summary: 'Compute a base raised to an integer exponent.',
    caption:
      'The smallest gear, stamped 1, is driving the whole tower upward — each wheel doubling the one beneath it, the great wheel turning last.',
    cue: 'square the half, halve exponent',
  },
  'file-line-iterator-core': {
    summary: 'Design an iterator that returns a text file one line at a time.',
    caption:
      "Under the lens the next parcel unfolds itself into a line of text, then refolds the instant Leo's brush comes near.",
    cue: 'Each Next serves one line.',
  },
  'lru-cache-core': {
    summary: 'Design a bounded key-value cache that evicts the least recently used entry.',
    caption:
      'The link he re-clips drags the whole miniature chain forward on its own, the far link tipping itself into the bin',
    cue: 'Touched key jumps to front',
  },
  // The hash-map Two Sum: the room's own cue and motion (memory_room_seed.sql).
  'prep-arrays-two-sum': {
    summary: 'Find two values in an unsorted array whose sum matches a target.',
    caption:
      "The tied 2 and 7 tags swing up together and tap Quest's magnifying lens, the stored 2 found the moment the 7 arrives.",
    cue: 'complement already on its hook',
  },
} as const satisfies Record<MemoryGalleryTourItemId, ApprovedPublicProblemRoom>;

export function approvedPublicProblemRoom(
  itemId: MemoryGalleryTourItemId,
): ApprovedPublicProblemRoom {
  return APPROVED_PUBLIC_PROBLEM_ROOMS[itemId];
}
