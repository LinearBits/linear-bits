import { TWO_POINTER_MEMORY_FAMILY } from '@/content/twoPointerMemoryFamily';
import { TWO_POINTER_SECOND_SOLUTION_ROOMS } from '@/content/twoPointerSecondSolutionRooms';
import type { MemoryRoomCharacterId } from '@/lib/memory/memoryRoomCharacters';
import type { SceneBookMemoryRoomVariant } from './sceneBookMemoryRoomVariants';

const ROOM_ID_PREFIX = 'scene-book-memory-two-pointer-class-';

function roomId(itemId: string, approachId?: string): string {
  const slug = approachId ? `${itemId}--${approachId}` : itemId;
  const full = `${ROOM_ID_PREFIX}${slug}`;
  if (full.length <= 80) return full;
  let digest = 0xcbf29ce484222325n;
  for (const character of slug) {
    digest = BigInt.asUintN(64, (digest ^ BigInt(character.charCodeAt(0))) * 0x100000001b3n);
  }
  const suffix = digest.toString(16).padStart(16, '0').slice(0, 12);
  return `${ROOM_ID_PREFIX}${slug.slice(0, 80 - ROOM_ID_PREFIX.length - suffix.length - 1).replace(/-+$/, '')}-${suffix}`;
}

const performerById: Readonly<Record<string, MemoryRoomCharacterId>> = {
  'prep-linked-lists-find-intersection-of-two-lists': 'ben',
  'linked-list-cycle': 'bruno',
  'prep-strings-is-palindrome': 'bruno',
  'prep-math-is-strobogrammatic-number': 'ben',
};

const visualParadoxById: Readonly<Record<string, string>> = {
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii':
    'The walkers abandon different nil ends, yet meet on node 3 without measuring either climb.',
  'prep-arrays-find-intersection-of-two-sorted':
    'The 1 tile is discarded while the opposing 2 stays put, yet no shared value is lost.',
  'prep-design-dot-product-of-two-sparse-vectors':
    'Most zero slots are absent from both rails, yet the meter still reads the exact dot product.',
  'prep-linked-lists-find-intersection-of-two-lists':
    'The walkers leave unequal private prefixes, cross at nil, and arrive at the very same node 8.',
  'linked-list-cycle':
    'Fast runs twice as far each turn, yet cannot escape slow on the closed chain.',
  'prep-linked-lists-merge-two-sorted-lists':
    'One head leaves its input chain for the output, yet the next smallest head remains exposed.',
  'prep-strings-is-palindrome':
    'Underscore and punctuation fall away, but the outer letters still decide the mirror.',
  'prep-arrays-merge-two-sorted-arrays':
    'The largest tile moves into the last empty slot, yet no unread tile is overwritten.',
  'prep-arrays-move-all-zeros-to-end':
    'A nonzero tile jumps across zero, but the order of all nonzero tiles survives.',
  'prep-arrays-remove-duplicates-in-place':
    'A repeated tile is skipped, yet every distinct value remains in a sorted prefix.',
  'prep-arrays-reverse-array':
    'The end tiles swap places, yet the middle stays untouched until the jaws reach it.',
  'imp-56-squares-of-a-sorted-array':
    'A negative end can square larger than a positive end, so the largest square is placed first at the far right.',
  'prep-arrays-trap-most-water':
    'The shorter wall is thrown away, yet a better container can still be found.',
  'prep-arrays-find-duplicate-number':
    'Array values act like links; two walkers locate a repeated value without changing the array.',
  'prep-streams-io-reverse-content-of-file-in-place':
    'The first and last bytes trade places, but the same file becomes the reversed record.',
  'prep-arrays-trap-rain-water':
    'A low bar holds water only because taller boundaries have already been found on both sides.',
  'prep-strings-longest-palindromic-substring':
    'Two identical middle letters grow outward, revealing a palindrome that a single center would miss.',
  'prep-strings-reverse-words-in-a-string':
    'The input has uneven gaps, yet the output has one space between reversed words.',
  'prep-strings-reverse-words':
    'The whole rail flips and the letters are repaired, while the interior space run remains.',
  'prep-strings-shortest-way-to-form-string':
    'The source rail ends before the target does, then restarts without losing the target cursor.',
  'prep-arrays-next-permutation':
    'A pivot increases by the smallest possible amount while the suffix becomes as small as possible.',
  'prep-arrays-rotate-array':
    'Three reversals make a rotation although no tile is shifted one place at a time.',
  'two-sum-sorted':
    'The rightmost number is discarded after an oversized sum, yet the target pair remains.',
  'prep-linked-lists-detect-loop':
    'One walker returns to head after a collision; equal-speed steps then reveal the hidden entrance.',
  'prep-math-is-strobogrammatic-number':
    'The end digits differ, yet the brass rotation map makes them a valid mirrored pair.',
};

const imageSizeById: Readonly<Record<string, readonly [number, number]>> = {
  'linked-list-cycle': [1671, 941],
  'prep-arrays-find-duplicate-number': [1678, 937],
  'prep-arrays-next-permutation': [1671, 941],
  'prep-arrays-rotate-array': [1671, 941],
  'prep-design-dot-product-of-two-sparse-vectors': [1672, 940],
  'prep-linked-lists-detect-loop': [1671, 941],
  'prep-linked-lists-merge-two-sorted-lists': [1678, 937],
  'prep-strings-reverse-words': [1671, 941],
};

function roomFor(mechanism: string): string {
  if (mechanism === 'switch paths') return 'the twin-path turnstile with two nil return gates';
  if (mechanism.includes('merge') || mechanism.includes('index'))
    return 'the pair of ordered brass rails at the comparison bench';
  if (mechanism.includes('fast and slow') || mechanism === 'cycle entrance')
    return 'the chain workshop with a looped link runway';
  if (mechanism.includes('inward') || mechanism.includes('mirror'))
    return 'the two-ended inspection table with facing brass jaws';
  if (mechanism.includes('read and write'))
    return 'the array runway with a reading hand and a packing hand';
  return 'the two-pointer teaching bench with one physical move at a time';
}

function costParts(cost: string): readonly [string, string] {
  const [time, space] = cost.split(' · ');
  return [time?.replace(/ time$/, '') ?? 'O(n)', space?.replace(/ space$/, '') ?? 'O(1)'];
}

const primaryVariants: readonly SceneBookMemoryRoomVariant[] = TWO_POINTER_MEMORY_FAMILY.map(
  (entry) => {
    const revision = entry.id === 'prep-linked-lists-find-intersection-of-two-lists' ? 'v2' : 'v1';
    const [time, space] = costParts(entry.cost);
    const room = roomFor(entry.mechanism);
    const filename = `${entry.id}${revision === 'v2' ? '-v2' : ''}.webp`;
    return {
      id: roomId(entry.id),
      title: `${entry.title} · ${entry.mechanism}`,
      imageName: `two-pointer-memory-class/${entry.id}`,
      imageUrl: `/assets/two-pointer-memory-class/${filename}`,
      catalogLogicalPath: `memory-room-classes/two-pointers/${filename}`,
      itemIds: [entry.id],
      imageWidth: imageSizeById[entry.id]?.[0] ?? 1672,
      imageHeight: imageSizeById[entry.id]?.[1] ?? 941,
      overlay: false,
      cue: entry.mechanism,
      isMain: true,
      source: entry.trace,
      visible_motion: entry.motion,
      anchor: [50, 55],
      temporal_mode: 'kinetic-vector',
      style_mode: 'grounded-physical',
      sensory_tells: ['worn brass pointer rails', 'hand-cut miniature timber and paper'],
      event_effects: [],
      causal_inference: {
        visual_paradox: visualParadoxById[entry.id] ?? entry.trace,
        constraint_question: entry.question,
        invariant_rule: entry.invariant,
        code_mapping: entry.code,
        counterfactual: { scenario: entry.wrongMove, consequence: entry.wrongResult },
      },
      performer: performerById[entry.id] ?? 'prof-quest',
      room,
      palace_wing:
        entry.level === 0
          ? 'The Stairwell Landing'
          : entry.structures.includes('linked-list')
            ? 'The Chain Workshop'
            : entry.structures.includes('string')
              ? 'The Compositor Bench'
              : 'The Sunlit Linear Pantry',
      friction_model: entry.contrast,
      asset_version: revision,
      publication_state: 'published',
      codeLanguage: 'go',
      method: entry.mechanism,
      time,
      space,
    } satisfies SceneBookMemoryRoomVariant;
  },
);

const secondSolutionVariants: readonly SceneBookMemoryRoomVariant[] =
  TWO_POINTER_SECOND_SOLUTION_ROOMS.map((entry) => {
    const parent = TWO_POINTER_MEMORY_FAMILY.find((candidate) => candidate.id === entry.id);
    if (!parent) throw new Error(`Missing two-pointer family parent for ${entry.id}`);
    const [time, space] = costParts(entry.cost);
    const revision =
      entry.id === 'prep-strings-shortest-way-to-form-string' ||
      entry.id === 'prep-linked-lists-detect-loop'
        ? 'v2'
        : 'v1';
    const filename = `${entry.id}--${entry.approachId}${revision === 'v2' ? '-v2' : ''}.webp`;
    return {
      id: roomId(entry.id, entry.approachId),
      title: `${parent.title} · ${entry.apparatus}`,
      imageName: `two-pointer-memory-class/${entry.id}--${entry.approachId}`,
      imageUrl: `/assets/two-pointer-memory-class/${filename}`,
      catalogLogicalPath: `memory-room-classes/two-pointers/${filename}`,
      itemIds: [entry.id],
      imageWidth: entry.id === 'prep-linked-lists-find-intersection-of-two-lists' ? 1671 : 1672,
      imageHeight: 941,
      overlay: false,
      cue: entry.apparatus,
      approachId: entry.approachId,
      source: entry.trace,
      visible_motion: entry.motion,
      anchor: [50, 55],
      temporal_mode: 'kinetic-vector',
      style_mode: 'grounded-physical',
      sensory_tells: ['worn brass structure apparatus', 'hand-cut miniature timber and paper'],
      event_effects: [],
      causal_inference: {
        visual_paradox: entry.paradox,
        constraint_question: entry.question,
        invariant_rule: entry.invariant,
        code_mapping: entry.code,
        counterfactual: { scenario: entry.wrongMove, consequence: entry.wrongResult },
      },
      performer: performerById[entry.id] ?? 'prof-quest',
      room: `${roomFor(parent.mechanism)} with a separate ${entry.apparatus}`,
      palace_wing:
        parent.level === 0
          ? 'The Stairwell Landing'
          : parent.structures.includes('linked-list')
            ? 'The Chain Workshop'
            : parent.structures.includes('string')
              ? 'The Compositor Bench'
              : 'The Sunlit Linear Pantry',
      friction_model: parent.contrast,
      asset_version: revision,
      publication_state: 'published',
      codeLanguage: 'go',
      method: entry.apparatus,
      time,
      space,
    } satisfies SceneBookMemoryRoomVariant;
  });

export const twoPointerMemoryRoomVariants: readonly SceneBookMemoryRoomVariant[] = [
  ...primaryVariants,
  ...secondSolutionVariants,
];
