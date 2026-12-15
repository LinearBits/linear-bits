import { hasOwn } from '@/lib/runtime/hasOwn';

export type DpCharacterStory = {
  setup: string;
  twist: string;
  memoryAnchor: string;
};

/**
 * Every canonical DP card gets its own strange, real-world relationship.
 * The scene flips between setup and consequence instead of repeating generic family art.
 */
export const DP_CHARACTER_STORIES = {
  'climbing-stairs': {
    setup:
      'A goat firefighter lands on a high stair while a rabbit and frog spring from one and two steps below.',
    twist:
      'The rabbit and frog catch the goat together, so every landing has exactly two parent trails.',
    memoryAnchor: 'One-step parent plus two-step parent.',
  },
  'decode-ways': {
    setup:
      'A raccoon courier holds an envelope at a one-door slot and a two-door arch while a zero padlock blocks both.',
    twist: 'Only legal one- and two-door routes can deliver the letter to the next house.',
    memoryAnchor: 'One door or two doors; zero is locked.',
  },
  'word-break': {
    setup:
      'An otter hops only from a glowing prefix stone by laying a dictionary-word plank over the water.',
    twist:
      'A greedy giant plank strands the otter, but a valid smaller plank lights the next stone.',
    memoryAnchor: 'A lit prefix gives the next slice permission.',
  },
  'zero-one-knapsack': {
    setup:
      'A kangaroo heroine stamps one enchanted suitcase and walks it backward across capacity lockers.',
    twist: 'The suitcase reflection is blocked, so the same item cannot sneak into the bag twice.',
    memoryAnchor: 'One suitcase, one backward walk.',
  },
  'coin-change': {
    setup: 'A penguin pharmacist adds one reusable coin to the shortest receipt for a smaller jar.',
    twist: 'Impossible jars grow an infinity cobweb instead of pretending their cost is zero.',
    memoryAnchor: 'Reuse coins; unreachable is infinity.',
  },
  'house-robber': {
    setup:
      'A raccoon superhero tiptoes between sleeping doghouses; touching neighbor houses wakes both dogs.',
    twist:
      'At every porch the raccoon skips it or pairs the treasure with the safe porch before it.',
    memoryAnchor: 'Take this house or keep the safer past.',
  },
  'partition-equal-subset-sum': {
    setup: 'Beaver twins pack matching picnic suitcases while an odd loose sock sets off an alarm.',
    twist:
      'Every food may cross the seesaw only once, and one suitcase must become exactly half the pile.',
    memoryAnchor: 'Even total, exactly one half, no repeat food.',
  },
  'unique-paths': {
    setup:
      'A cactus superhero is watered only by bee parents arriving from above and from the left.',
    twist:
      'Their two streams merge into one garden tile while the border tiles begin with one stream.',
    memoryAnchor: 'North trails plus west trails.',
  },
  'minimum-path-sum': {
    setup: 'A cape-wearing snail ambulance reaches a toll tile carrying two parent receipts.',
    twist: 'It keeps the cheaper receipt, then pays that tile’s toll.',
    memoryAnchor: 'Pay this toll after the cheaper parent.',
  },
  'maximal-square': {
    setup: 'Three rabbit builders guard the up, left, and diagonal corners of a tiny square fort.',
    twist: 'Only when every helper is large enough can their square cub grow one block wider.',
    memoryAnchor: 'Three helpers agree before the square grows.',
  },
  'longest-common-subsequence': {
    setup: 'A fox and an octopus thread two name-tag strings into one shared scarf.',
    twist: 'Matching tags clasp diagonally; mismatches follow whichever thread is longer.',
    memoryAnchor: 'Match together; otherwise keep the stronger song.',
  },
  'edit-distance': {
    setup:
      'A chameleon costume surgeon turns a fox costume into a rabbit with a stitch, snip, or paint can.',
    twist: 'An empty mannequin needs every remaining costume piece added or removed.',
    memoryAnchor: 'Empty margins pay for every missing character.',
  },
  'count-palindromic-substrings': {
    setup:
      'Twin owl guards face each other at the ends of a mirror tunnel, with two baby owls at an even center.',
    twist:
      'Matching guards protect an already-safe interior while mismatched guards send the tunnel dark.',
    memoryAnchor: 'Matching guards protect a safe middle.',
  },
  'burst-balloons': {
    setup: 'An octopus party planner ignores the first pop and crowns one balloon the last pop.',
    twist: 'Its left and right neighbors freeze forever and high-five around the crowned balloon.',
    memoryAnchor: 'Choose the last pop to freeze the neighbors.',
  },
  'longest-increasing-subsequence': {
    setup:
      'A young giraffe attaches a vine only to an earlier, shorter giraffe while a rhino tries to sort the line.',
    twist:
      'The timeline clock stops the rhino: a new hero may grow only from an earlier smaller friend.',
    memoryAnchor: 'Grow only from an earlier smaller friend.',
  },
  'stock-with-cooldown': {
    setup: 'A ferret hero moves through a three-room hotel: hold, sold, and an icy rest lounge.',
    twist: 'After ringing the sale bell, the ferret must cool off before the buy door opens again.',
    memoryAnchor: 'Hold, sell, cool off, then buy.',
  },
} as const satisfies Record<string, DpCharacterStory>;

type DpCharacterStoryId = keyof typeof DP_CHARACTER_STORIES;

export function dpCharacterStoryFor(problemId: string): DpCharacterStory | null {
  return hasOwn(DP_CHARACTER_STORIES, problemId)
    ? DP_CHARACTER_STORIES[problemId as DpCharacterStoryId]
    : null;
}
