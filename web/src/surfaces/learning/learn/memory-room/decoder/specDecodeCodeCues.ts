import type {
  MemoryRoomLexiconBeacon,
  MemoryRoomLexiconCharacter,
  MemoryRoomLexiconProp,
  MemoryRoomLexiconSetting,
  MemoryRoomSpec,
} from '@/lib/memory/roomSpec';
import { memoryRoomCharacterId } from './characterRegistry';
import type { MemoryRoomCharacterId } from './types';

/** `sorting` → `Sorting`; ids and cue names both read better title-cased. */
export function titleCase(value: string): string {
  return value.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export type LexiconLookup = Readonly<{
  settings: ReadonlyMap<string, MemoryRoomLexiconSetting>;
  beacons: ReadonlyMap<string, MemoryRoomLexiconBeacon>;
  props: ReadonlyMap<string, MemoryRoomLexiconProp>;
  characters: ReadonlyMap<string, MemoryRoomLexiconCharacter>;
}>;

export const PROBLEM_CODE_CUES: Record<
  string,
  {
    anchor: string;
    detail: string;
    headline?: string;
    support?: Record<number, string>;
    modifiers?: Record<string, string>;
    props?: Record<string, string>;
  }
> = {
  'frequency-counts-core': {
    headline: 'Prof. Quest · frequency map',
    anchor:
      '`counts.merge(x, 1L, Long::sum)` for each value, then return the map of distinct values to counts',
    detail:
      'Each numbered hook stores one value; every matching tag increments the pile on that hook during a single pass.',
    modifiers: {
      counting: '`counts.merge(x, 1L, Long::sum)` — initialize a missing key at one or add one',
    },
    props: {
      'map-bare-tag-vs-keyed-tag':
        'use the value as a map key and increment only that key’s count for each input tag',
      'bare-hook': '`counts.merge(x, 1L, Long::sum)` handles the first sighting and later repeats',
    },
  },
  'prep-hash-maps-find-top-k-frequent-elements': {
    headline: 'Dex · descending frequency buckets',
    anchor:
      'count each value with `merge`, place distinct values in buckets keyed by count, then take values from the highest buckets until the output has k elements',
    detail:
      'The shared value-key cabinet supplies counts 3, 2, 1; Dex fills the two output slots from the fullest buckets first.',
  },
  'subarray-sum-k-core': {
    headline: 'Tya · prefix-frequency cabinet',
    anchor:
      'start `frequency[0] = 1`; for each running sum, add `frequency[sum-k]` to the answer before incrementing `frequency[sum]`',
    detail:
      'Each earlier matching prefix closes one downward span at the current bag; the middle 1 belongs to both valid spans.',
  },
  'prep-prefix-sum-continuous-subarray-sum': {
    headline: 'Dex · first-seen remainder map',
    anchor:
      'keep the earliest index for each running-sum remainder (or raw sum when k is zero); return true only when the same key recurs at least two indices later',
    detail:
      'Remainder 5 first appears at index 0 and recurs at index 2, enclosing the two-sack [2,4] span.',
  },
  'reverse-linked-list': {
    anchor:
      '`nxt = curr.next; curr.next = prev; prev = curr; curr = nxt` — save the untouched suffix before reversing each link',
    detail:
      'Three pointers split the list into a reversed prefix and an untouched suffix; return prev when curr is null.',
    modifiers: {
      reversal:
        '`nxt = curr.next; curr.next = prev; prev = curr; curr = nxt` — reverse links, not array positions',
    },
    props: {
      'carabiner-saved-next':
        '`nxt = curr.next` before `curr.next = prev`, so the rest of the list stays reachable',
      'cross-empty-slot':
        '`prev = null`; return prev for an empty list or after curr passes the old tail',
    },
  },
  'prep-strings-group-anagrams': {
    anchor:
      'for each word, count its 26 letters; use that count signature as a map key and append the word to its group',
    detail: 'Words share a group exactly when their 26 letter counts match.',
    support: { 0: 'for each word, scan its characters to fill a fresh 26-count array' },
    modifiers: {
      counting:
        '`count[c - a]++` for each character in the current word, then encode all 26 counts as its key',
    },
    props: {
      'map-bare-tag-vs-keyed-tag':
        '`groups[signature].append(word)` — each signature owns one list of words',
      'string-type-case':
        'create a fresh 26-count signature for every word; include separators when encoding counts',
    },
  },
  'imp-49-kth-largest-element-in-an-array': {
    anchor:
      '`target = n - k`; partition the current range, then continue only on the side containing target until the pivot lands there',
    detail:
      'Quickselect narrows to one partition after each pivot; it does not recursively visit every smaller array size.',
    props: {
      'lidded-run-ahead':
        'if `pivotIndex == n - k`, return `nums[pivotIndex]`; otherwise keep only the side containing that index',
    },
  },
  'prep-arrays-find-duplicate-and-missing': {
    headline: 'Dex · XOR bit buckets',
    anchor:
      'XOR `1..n` with the array to get `duplicate ^ missing`; isolate one differing bit with `xorAll & -xorAll`',
    detail:
      'XOR expected and observed values in two buckets split by that bit, then scan the array to identify which result is the duplicate.',
    modifiers: {
      partitioning:
        'split each expected and observed value by `(value & rightBit) != 0`, XOR within each bucket, then scan to order `[duplicate, missing]`',
    },
  },
  'prep-linked-lists-merge-two-sorted-lists': {
    anchor:
      '`dummy = Node(0); tail = dummy`; compare the two sorted heads, link the smaller node to tail, and advance that input',
    detail:
      'The chain behind tail stays sorted; after one input ends, clip on the entire remaining chain and return dummy.next.',
    props: {
      'dummy-ring':
        '`dummy = Node(0); tail = dummy` before the loop; return `dummy.next` after linking the result',
      'list-link-size-sorted':
        'compare `a.val` and `b.val`, link the smaller head, and advance only that input pointer',
    },
  },
  'prep-intervals-is-overlapped': {
    anchor: '`max(p1.x, q1.x) < min(p2.x, q2.x)` and `max(p1.y, q1.y) < min(p2.y, q2.y)`',
    detail:
      'Both axis projections must have positive shared length; touching at an edge or corner is not overlap.',
  },
  'prep-matrices-print-matrix-in-spiral-order': {
    anchor:
      'keep `top, bottom, left, right`; read top row, right column, then bottom row and left column only if those bounds still exist; shrink after each edge',
    detail:
      'Peel one perimeter at a time and stop before crossing a bound, so the center appears once.',
  },
  'prep-streams-io-count-words-in-file': {
    headline: 'Buffer · streamed word tokens',
    anchor:
      'open the file; while the scanner yields the next whitespace-delimited word, increment count; stop at EOF',
    detail:
      'Count tokens as the file is scanned, keeping only a small buffer instead of loading the entire file.',
  },
};

export function castName(lexicon: LexiconLookup, id: string | null | undefined): string {
  if (!id) return '';
  return (
    lexicon.characters.get(id)?.name ??
    id.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

/** The anchor's one-line identity: the beacon or the owner, never the human. */
export function anchorHeadline(spec: MemoryRoomSpec, lexicon: LexiconLookup): string {
  const override = PROBLEM_CODE_CUES[spec.id]?.headline;
  if (override) return override;
  if (spec.anchor.owner) {
    const techniques: Record<string, string> = {
      badger: 'depth-first search',
      gigabyte: 'breadth-first search',
      buffer: 'character-by-character scan',
      'mr-null': 'invalid choice',
    };
    const technique = techniques[spec.anchor.owner];
    const name = castName(lexicon, spec.anchor.owner);
    return technique ? `${name} · ${technique}` : name;
  }
  const beacon = spec.anchor.beacon ? lexicon.beacons.get(spec.anchor.beacon) : undefined;
  if (beacon) {
    const cast = spec.anchor.performers.map((id) => castName(lexicon, id)).join(' & ');
    return cast ? `${beacon.name}, performed by ${cast}` : beacon.name;
  }
  return `${titleCase(spec.kit)} — the data cue is the whole solution`;
}

export function anchorDetail(spec: MemoryRoomSpec, lexicon: LexiconLookup): string {
  const override = PROBLEM_CODE_CUES[spec.id];
  if (override) return override.detail;
  const beacon = spec.anchor.beacon ? lexicon.beacons.get(spec.anchor.beacon) : undefined;
  const meaning = beacon?.meaning ?? (spec.anchor.owner ? ownerMeaning(spec.anchor.owner) : '');
  return [meaning, spec.anchor.action].filter(Boolean).join(' — ');
}

/**
 * The four owners are bound to a technique by the grammar itself (§3.1) rather
 * than by the lexicon's beacon table, so their meaning is stated here.
 */
function ownerMeaning(owner: string): string {
  switch (owner) {
    case 'badger':
      return 'Depth-first search: walk one branch to its end, then back out and take the next';
    case 'gigabyte':
      return 'Breadth-first search: every neighbour at this distance before any at the next';
    case 'buffer':
      return 'A string is being read or compared character by character';
    case 'mr-null':
      return 'An invalid choice: this placement is rejected before it is taken';
    default:
      return '';
  }
}

/** The code the anchor infers: the beacon's `infers` line, or the owner's rule. */
export function anchorCode(spec: MemoryRoomSpec, lexicon: LexiconLookup): string | undefined {
  const override = PROBLEM_CODE_CUES[spec.id];
  if (override) return override.anchor;
  if (spec.id === 'binary-search-recursive') {
    return '`search(lo, hi)`: if `lo > hi`, return -1; compare `nums[mid]` with target, then return the one recursive call on the surviving half';
  }
  if (spec.id === 'subsets') {
    return '`dfs(start)`: record a copy of the path; for each later item, choose it, `dfs(i + 1)`, then unchoose it';
  }
  if (spec.id === 'imp-34-generate-parentheses') {
    return '`dfs(open, close, path)`: add `(` while open < n; add `)` only while close < open; save the path at length 2n';
  }
  if (spec.id === 'prep-strings-is-anagram') {
    return 'if lengths differ, return false; for each i, `count[s[i]]++` and `count[t[i]]--`; return true only if every count is zero';
  }
  if (spec.id === 'is-bipartite') {
    return 'BFS each component; give an uncolored neighbour the opposite color, and return false if an edge joins equal colors';
  }
  const beacon = spec.anchor.beacon ? lexicon.beacons.get(spec.anchor.beacon) : undefined;
  if (beacon?.infers) return beacon.infers;
  if (spec.anchor.owner) return ownerCode(spec.anchor.owner) || undefined;
  const unboundTechniques: Record<string, string> = {
    'bubble-sort':
      'Compare adjacent values and swap an inverted pair; stop after a pass with no swaps.',
    'selection-sort':
      'Find the minimum in the unsorted suffix and swap it into the next prefix slot.',
    'insertion-sort':
      'Take the next key, shift larger prefix values right, then place the key in the gap.',
    'prep-arrays-jump-game':
      'Scan only reachable indexes; extend reach with the farthest i + nums[i].',
  };
  return unboundTechniques[spec.id];
}

export function anchorCueId(spec: MemoryRoomSpec): string | undefined {
  return spec.anchor.beacon ?? spec.anchor.owner ?? undefined;
}

/**
 * The four owners' techniques in code, stated here for the same reason their
 * meanings are (§3.1 binds them, not the lexicon's beacon table).
 */
export function ownerCode(owner: string): string {
  switch (owner) {
    case 'badger':
      return '`dfs(node)`: mark node; for nb in neighbours(node): `if nb not in seen: dfs(nb)` — one branch to its end, then back out';
    case 'gigabyte':
      return '`queue = deque([start])`; `while queue: node = queue.popleft()`; for nb in neighbours(node): `if nb not in seen: seen.add(nb); queue.append(nb)`';
    case 'buffer':
      return '`for i, c in enumerate(s):` … — read or compare one character at a time';
    case 'mr-null':
      return '`if not valid(choice): continue` — the placement is rejected before it is taken';
    default:
      return '';
  }
}

/**
 * Natural modifiers (§3.3) are helper steps with a stable code shape each.
 * Spellings are the normalised names the spec builder emits.
 */
export function modifierCode(name: string): string | undefined {
  const key = name.toLowerCase();
  if (key.includes('sort')) return '`a.sort()` first — the rest of the solution leans on the order';
  if (key.includes('frequency') || key.includes('count'))
    return '`count[k] += 1` — tally, then read the piles';
  if (key.includes('visited') || key.includes('seen'))
    return '`if x in seen: continue; seen.add(x)`';
  if (key.includes('partition'))
    return '`partition`: `i, j` sweep; swap to keep everything < pivot on one side';
  if (key.includes('revers')) return '`a[l], a[r] = a[r], a[l]; l += 1; r -= 1`';
  if (key.includes('prefix') || key.includes('running'))
    return '`total += x` — carried forward as the walk goes';
  if (key.includes('duplicate'))
    return '`while i < n - 1 and a[i] == a[i + 1]: i += 1` — skip the twins';
  return undefined;
}

/** What the framed staircase means in code — the loop shape behind each bucket. */
export function climbCode(key: MemoryRoomSpec['climbKey']): string {
  switch (key) {
    case 'O(1)':
      return 'no loop over n; a fixed number of steps';
    case 'O(log n)':
      return 'the range halves each step (lo, hi, mid)';
    case 'O(n)':
      return 'one pass: for x in a';
    case 'O(n log n)':
      return 'a sort, or a log-cost step inside one pass (heap, binary search)';
    case 'O(n²)':
      return 'nested passes: for i … for j …';
    case 'O(2ⁿ)':
      return 'every subset: recursion that branches twice per element';
    case 'O(n!)':
      return 'every ordering: recursion that tries each remaining element at each slot';
    default:
      return String(key);
  }
}

/**
 * Cast id → decoder character id.
 *
 * `mr-null` is in the lexicon but has no portrait or profile in the decoder
 * registry — he is a marker, never a character in the panel's sense — so he
 * resolves to nothing here and is carried by his own fact instead.
 */
export function castId(id: string | null | undefined): MemoryRoomCharacterId | undefined {
  return (id ? memoryRoomCharacterId(id) : null) ?? undefined;
}

export function anchorCharacterId(spec: MemoryRoomSpec): MemoryRoomCharacterId | undefined {
  return castId(spec.anchor.owner ?? spec.anchor.performers[0]);
}
