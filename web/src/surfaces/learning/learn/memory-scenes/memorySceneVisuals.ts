import type { ArrayMemoryProblemId } from '@/content/memorizeArrayData';
import { UNSORTED_TWO_SUM_SCENE } from '@/content/unsortedTwoSumMemory';

export type MemorySceneTone = 'accent' | 'good' | 'warn' | 'info' | 'bad' | 'neutral';

export type MemorySceneVisualSpec = {
  sceneKey: string;
  title: string;
  description: string;
  memoryHook: string;
  tone: MemorySceneTone;
  markers: readonly [string, string, string, ...string[]];
};

export const MEMORY_SCENE_VISUALS = {
  'prep-arrays-two-sum': UNSORTED_TWO_SUM_SCENE,
  'two-sum-sorted': {
    sceneKey: 'sorted-rails-squeeze',
    title: 'The squeezing rail guards',
    description:
      'Two guards move inward along ordered number rails, lifting the left pointer for a small sum and lowering the right pointer for a large sum.',
    memoryHook: 'Small lifts left; large lowers right.',
    tone: 'good',
    markers: ['sorted-rail', 'left-pointer', 'right-pointer'],
  },
  'prep-arrays-find-intersection-of-two-sorted': {
    sceneKey: 'twin-turnstile-match',
    title: 'The matching turnstiles',
    description:
      'Two sorted passenger lines pass twin turnstiles; matching badges enter the shared gate while the smaller badge advances alone.',
    memoryHook: 'Match together; smaller moves alone.',
    tone: 'info',
    markers: ['upper-turnstile', 'lower-turnstile', 'shared-badges'],
  },
  'prep-arrays-merge-two-sorted-arrays': {
    sceneKey: 'rear-shelf-crane',
    title: 'The rear-loading crane',
    description:
      'A crane compares the largest remaining crates and fills spare shelf slots from the back so unread cargo stays safe.',
    memoryHook: 'Fill spare room from the back.',
    tone: 'warn',
    markers: ['spare-shelves', 'rear-crane', 'largest-crate'],
  },
  'prep-arrays-move-all-zeros-to-end': {
    sceneKey: 'zero-conveyor',
    title: 'The zero-crate conveyor',
    description:
      'A read inspector finds solid crates while a write marker packs them forward, leaving empty zero-crates at the end.',
    memoryHook: 'Read explores; write packs.',
    tone: 'good',
    markers: ['read-inspector', 'write-marker', 'zero-crates'],
  },
  'prep-arrays-remove-duplicates-in-place': {
    sceneKey: 'unique-stamp-desk',
    title: 'The change-only stamp desk',
    description:
      'A clerk stamps only the first crate whenever a sorted label changes, building one clean distinct prefix.',
    memoryHook: 'Sorted neighbors reveal copies.',
    tone: 'accent',
    markers: ['sorted-labels', 'duplicate-crossout', 'unique-stamps'],
  },
  'prep-arrays-reverse-array': {
    sceneKey: 'mirror-glove-swap',
    title: 'The mirror-glove workbench',
    description:
      'Two mechanic gloves swap mirrored crates from both ends and close inward until every outside position is final.',
    memoryHook: 'Swap mirrors; close the frame.',
    tone: 'info',
    markers: ['left-glove', 'right-glove', 'mirror-swap'],
  },
  'prep-arrays-rotate-array': {
    sceneKey: 'triple-flip-turntable',
    title: 'The three-flip turntable',
    description:
      'A circular bench flips all crates, then flips the wrapped head and remaining tail to restore both blocks in rotated order.',
    memoryHook: 'All, head, tail.',
    tone: 'warn',
    markers: ['whole-flip', 'head-flip', 'tail-flip'],
  },
  'prep-arrays-next-permutation': {
    sceneKey: 'pivot-staircase',
    title: 'The next-permutation staircase',
    description:
      'An inspector finds the first rising pivot from the right, swaps in the smallest larger successor, then straightens the suffix.',
    memoryHook: 'Pivot, successor, reverse.',
    tone: 'accent',
    markers: ['descending-suffix', 'pivot-step', 'successor-swap'],
  },
  'prep-arrays-max-sum-of-subarray-size-k': {
    sceneKey: 'glowing-k-car',
    title: 'The glowing k-seat car',
    description:
      'Exactly k parcel seats glow inside a train car while a meter updates by adding the entrant and subtracting the leaver.',
    memoryHook: 'Seed once; add right, subtract left.',
    tone: 'good',
    markers: ['fixed-window-car', 'sum-meter', 'enter-exit'],
  },
  'max-subarray-sum-k': {
    sceneKey: 'conductor-window-drill',
    title: 'The enter-exit-compare drill',
    description:
      'A conductor slides one fixed train car station by station and calls enter one, exit one, compare one.',
    memoryHook: 'Enter, exit, compare.',
    tone: 'info',
    markers: ['departing-parcel', 'entering-parcel', 'compare-bell'],
  },
  'longest-substring': {
    sceneKey: 'accordion-duplicate-car',
    title: 'The accordion duplicate car',
    description:
      'A train car stretches over unique badge holders until a repeated badge makes its left wall jump past the earlier seat.',
    memoryHook: 'Repeat inside? Jump left past it.',
    tone: 'warn',
    markers: ['unique-passengers', 'duplicate-badge', 'jumping-left-wall'],
  },
  'prep-arrays-max-profit-selling-stocks': {
    sceneKey: 'cheap-ticket-ticker',
    title: 'The cheapest-ticket traveler',
    description:
      'A traveler keeps the cheapest earlier ticket while a rising price board reveals the best legal selling spread.',
    memoryHook: 'Cheapest past; best spread.',
    tone: 'good',
    markers: ['price-ticker', 'minimum-ticket', 'profit-arrow'],
  },
  'prep-arrays-jump-game': {
    sceneKey: 'reachable-platform-stripe',
    title: 'The painted reachable frontier',
    description:
      'A painter stands only on reachable platform tiles and extends a bright stripe as far as each jump number permits.',
    memoryHook: 'Stand here, extend the frontier.',
    tone: 'accent',
    markers: ['jump-tiles', 'reach-arcs', 'painted-frontier'],
  },
  'prep-arrays-find-majority-element': {
    sceneKey: 'vote-cancellation-station',
    title: 'The cancellation platform',
    description:
      'Opposing voters leave in pairs until the true majority candidate remains alone beneath the station clock.',
    memoryHook: 'Opposites cancel; majority survives.',
    tone: 'info',
    markers: ['opposing-voters', 'cancellation-pairs', 'surviving-candidate'],
  },
  'prep-arrays-task-scheduler': {
    sceneKey: 'cooldown-clock-frame',
    title: 'The busiest-train clock',
    description:
      'Copies of the busiest train anchor a cooldown frame while other trains fill the gaps between its departures.',
    memoryHook: 'Build the frame; fill the gaps.',
    tone: 'warn',
    markers: ['busiest-task', 'cooldown-gaps', 'frame-clock'],
  },
  'prep-arrays-self-exclude-product': {
    sceneKey: 'prefix-suffix-forge',
    title: 'The twin-goat product forge',
    description:
      'An eastbound furnace goat stamps the clay mold with the product from crates already passed; a westbound goat presses the product from crates still ahead. The current crate waits in each chute until its mold has been coated, so zeroes never require division.',
    memoryHook: 'Write left-before; multiply right-after.',
    tone: 'accent',
    markers: ['prefix-belt', 'excluded-mold', 'suffix-belt'],
  },
  'prep-arrays-max-product-of-subarray': {
    sceneKey: 'min-max-flame-swap',
    title: 'The twin sign-flipping flames',
    description:
      'A blue minimum flame and bright maximum flame swap destinies whenever a negative spark crosses the furnace.',
    memoryHook: 'Negative swaps min and max.',
    tone: 'bad',
    markers: ['minimum-flame', 'negative-spark', 'maximum-flame'],
  },
  'prep-arrays-trap-most-water': {
    sceneKey: 'closing-canal-walls',
    title: 'The closing canal walls',
    description:
      'Two distant canal walls hold water; the shorter limiting wall steps inward because width only shrinks.',
    memoryHook: 'Replace the short wall.',
    tone: 'info',
    markers: ['left-canal-wall', 'water-area', 'short-wall-step'],
  },
  'prep-arrays-trap-rain-water': {
    sceneKey: 'trusted-levee-basin',
    title: 'The trusted-levee reservoir',
    description:
      'Inspectors walk inward from two levees, and the lower trusted maximum settles water above the next basin bar.',
    memoryHook: 'Lower trusted wall settles its side.',
    tone: 'info',
    markers: ['left-levee', 'trapped-basins', 'right-levee'],
  },
  'prep-arrays-max-rectangle-in-histogram': {
    sceneKey: 'permit-stack-skyline',
    title: 'The skyline permit stack',
    description:
      'A shorter building closes every taller open permit, revealing each popped bar’s full rectangular width.',
    memoryHook: 'Shorter closes taller rectangles.',
    tone: 'warn',
    markers: ['histogram-bars', 'monotonic-permits', 'closed-rectangle'],
  },
  'prep-arrays-find-duplicate-and-missing': {
    sceneKey: 'xor-suspect-rooms',
    title: 'The XOR suspect splitter',
    description:
      'Expected and observed specimen tags cancel under XOR, then one differing bit splits the duplicate and missing suspects.',
    memoryHook: 'XOR splits; one scan identifies.',
    tone: 'bad',
    markers: ['expected-tags', 'xor-splitter', 'two-suspects'],
  },
  'prep-arrays-find-duplicate-number': {
    sceneKey: 'tortoise-hare-doors',
    title: 'The looping specimen doors',
    description:
      'A tortoise and hare follow numbered doors into a cycle, meet, reset one explorer, and meet again at the duplicate entrance.',
    memoryHook: 'Tortoise and hare meet, reset, meet at duplicate.',
    tone: 'good',
    markers: ['numbered-doors', 'tortoise-path', 'hare-cycle'],
  },
  'bubble-sort': {
    sceneKey: 'bubbling-heavy-stars',
    title: 'The adjacent-swap star dome',
    description:
      'Neighboring stars trade places until the heaviest star bubbles to the finalized right edge after each pass.',
    memoryHook: 'Neighbors swap; largest bubbles right.',
    tone: 'accent',
    markers: ['adjacent-stars', 'swap-orbit', 'sorted-suffix-star'],
  },
  'selection-sort': {
    sceneKey: 'telescope-minimum-star',
    title: 'The minimum-star telescope',
    description:
      'An astronomer scans the entire unsorted sky, selects its smallest star, and seals it in the next left slot.',
    memoryHook: 'Select smallest; seal next slot.',
    tone: 'good',
    markers: ['telescope-scan', 'minimum-star', 'sealed-prefix'],
  },
  'insertion-sort': {
    sceneKey: 'sliding-star-card',
    title: 'The sorted star-card hand',
    description:
      'A lifted key star waits while larger cards shift right, opening the exact gap in an already sorted hand.',
    memoryHook: 'Lift key; shift larger; drop.',
    tone: 'info',
    markers: ['sorted-card-hand', 'lifted-key', 'insertion-gap'],
  },
  'merge-sort': {
    sceneKey: 'split-zipper-mirrors',
    title: 'The split-and-zip mirrors',
    description:
      'Mirrors divide a star deck to single cards, then zipper two sorted beams by repeatedly taking the smaller front.',
    memoryHook: 'Split to singles; zip halves.',
    tone: 'accent',
    markers: ['recursive-split', 'single-stars', 'merge-zipper'],
  },
  'quick-sort': {
    sceneKey: 'pivot-prism',
    title: 'The pivot partition prism',
    description:
      'A pivot prism sends smaller stars left and larger stars right, fixing itself before both skies recurse.',
    memoryHook: 'Pivot, partition, recurse.',
    tone: 'warn',
    markers: ['pivot-prism', 'smaller-stars', 'larger-stars'],
  },
  'heap-sort': {
    sceneKey: 'extracting-heap-dome',
    title: 'The self-repairing heap dome',
    description:
      'The brightest root star moves to the final open slot, the active dome shrinks, and sift-down repairs the heap.',
    memoryHook: 'Extract max; shrink; repair.',
    tone: 'good',
    markers: ['max-heap-dome', 'root-extraction', 'sorted-star-slots'],
  },
} as const satisfies Record<ArrayMemoryProblemId, MemorySceneVisualSpec>;
