/**
 * Turns an authored room sentence into the decoder's scene spec — the facts the
 * side panel reads, the cast it names, and the dots it draws over the plate.
 *
 * Scene content comes from the workstation. Historical plates with different
 * examples have revision-specific facts; measured coordinates for each image
 * replace the grammar's fallback zones.
 */
import VARIANT_FACTS from '@/content/memoryRoomVariantFacts.json';
import ALTERNATE_METHODS from '@/content/memoryRoomAlternateMethods.json';
import { pullMemoryRoom } from '@/platform/api/memoryRoomsApi';
import {
  MEMORY_ROOM_CLIMB_RUNS,
  memoryRoomRugLabel,
  type MemoryRoomLexiconBeacon,
  type MemoryRoomLexiconCharacter,
  type MemoryRoomLexiconProp,
  type MemoryRoomLexiconSetting,
  type MemoryRoomReferencedLexicon,
  type MemoryRoomSpec,
} from '@/lib/memory/roomSpec';
import { memoryRoomCharacterId } from './characterRegistry';
import { applyMeasuredHotspots } from './platePlacements';
import type {
  MemoryRoomCharacterId,
  MemoryRoomHotspot,
  MemoryRoomSceneBase,
  MemoryRoomSceneCharacter,
  MemoryRoomSceneFact,
  MemoryRoomSceneSpec,
} from './types';

/**
 * Fallback coordinates for a plate that has not been measured yet.
 *
 * §9 still orders the read path — door → anchor → data → oddity — and still
 * says what each slot *is*. These numbers are where those objects actually
 * landed on the measured published plates (median of 103 selected rooms),
 * not the left-wall / right-wall guesses that put the pantry setting on the
 * climb frame and the lamp on the boarded door. A plate-specific row in
 * `memoryRoomPlatePlacements.json` still wins.
 *
 * Left/right choices among these stay direction-neutral: a mirrored plate is
 * equally correct, so nothing here encodes a side. They are fixed rather than
 * jittered per room on purpose — in a memory system it is worth something
 * that the rug is always bottom-centre.
 */
const ZONES = {
  setting: { x: 49, y: 38 },
  anchor: { x: 45, y: 38 },
  oddity: { x: 52, y: 46 },
  data: { x: 50, y: 53 },
  turn: { x: 52, y: 49 },
  support: [
    { x: 55, y: 44 },
    { x: 73, y: 45 },
  ],
  witness: { x: 62, y: 38 },
  modifier: [
    { x: 50, y: 51 },
    { x: 36, y: 79 },
    { x: 50, y: 82 },
  ],
  prop: [
    { x: 57, y: 47 },
    { x: 66, y: 50 },
    { x: 22, y: 45 },
    { x: 80, y: 47 },
    { x: 40, y: 86 },
  ],
  tone: { x: 48, y: 16 },
  climb: { x: 74, y: 24 },
  rug: { x: 48, y: 85 },
  trap: { x: 10, y: 46 },
  null: { x: 89, y: 43 },
} as const;

type FactDraft = MemoryRoomSceneFact & {
  hotspot?: { x: number; y: number; label: string; characterId?: MemoryRoomCharacterId };
};

/**
 * The zone for the nth item of a repeated slot.
 *
 * Overflow is offset, never clamped. Clamping to the last zone put two dots at
 * exactly the same coordinate — the glyphs stacked and only the last-painted
 * one could be hovered or clicked, so a cue the room genuinely stages became
 * unreachable. Today only two rooms carry three modifiers and nothing overflows
 * further, but a spec that grows must degrade to a readable fan rather than a
 * silent overlap.
 */
function zoneAt(zones: readonly { x: number; y: number }[], index: number) {
  const last = zones.length - 1;
  if (index <= last) return zones[index]!;
  const overflow = index - last;
  const base = zones[last]!;
  return {
    x: Math.min(94, Math.max(6, base.x + overflow * 9)),
    y: Math.min(94, Math.max(6, base.y - overflow * 5)),
  };
}

/** `sorting` → `Sorting`; ids and cue names both read better title-cased. */
function titleCase(value: string): string {
  return value.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
}

type LexiconLookup = Readonly<{
  settings: ReadonlyMap<string, MemoryRoomLexiconSetting>;
  beacons: ReadonlyMap<string, MemoryRoomLexiconBeacon>;
  props: ReadonlyMap<string, MemoryRoomLexiconProp>;
  characters: ReadonlyMap<string, MemoryRoomLexiconCharacter>;
}>;

const PROBLEM_CODE_CUES: Record<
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

function lexiconLookup(lexicon?: MemoryRoomReferencedLexicon): LexiconLookup {
  return {
    settings: new Map(lexicon?.settings.map((entry) => [entry.id, entry]) ?? []),
    beacons: new Map(lexicon?.beacons.map((entry) => [entry.id, entry]) ?? []),
    props: new Map(lexicon?.props.map((entry) => [entry.id, entry]) ?? []),
    characters: new Map(lexicon?.characters.map((entry) => [entry.id, entry]) ?? []),
  };
}

function castName(lexicon: LexiconLookup, id: string | null | undefined): string {
  if (!id) return '';
  return (
    lexicon.characters.get(id)?.name ??
    id.replace(/[-_]+/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

/** The anchor's one-line identity: the beacon or the owner, never the human. */
function anchorHeadline(spec: MemoryRoomSpec, lexicon: LexiconLookup): string {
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

function anchorDetail(spec: MemoryRoomSpec, lexicon: LexiconLookup): string {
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
function anchorCode(spec: MemoryRoomSpec, lexicon: LexiconLookup): string | undefined {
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

function anchorCueId(spec: MemoryRoomSpec): string | undefined {
  return spec.anchor.beacon ?? spec.anchor.owner ?? undefined;
}

/**
 * The four owners' techniques in code, stated here for the same reason their
 * meanings are (§3.1 binds them, not the lexicon's beacon table).
 */
function ownerCode(owner: string): string {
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
function modifierCode(name: string): string | undefined {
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
function climbCode(key: MemoryRoomSpec['climbKey']): string {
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

function buildFacts(spec: MemoryRoomSpec, lexicon: LexiconLookup): FactDraft[] {
  const setting = lexicon.settings.get(spec.setting);
  const facts: FactDraft[] = [];

  // 1 — the door. What structure am I standing in?
  facts.push({
    id: 'setting',
    slot: 'setting',
    label: setting?.name ?? titleCase(spec.setting),
    value: setting?.structure ?? titleCase(spec.setting),
    detail: spec.settingLine,
    ...(setting?.structure ? { code: `the structure in play: ${setting.structure}` } : {}),
    cueId: spec.setting,
    hotspot: { ...ZONES.setting, label: setting?.name ?? titleCase(spec.setting) },
  });

  // 2 — the anchor. What technique is being performed, and by what shape?
  facts.push({
    id: 'anchor',
    slot: 'anchor',
    label: 'Anchor',
    value: anchorHeadline(spec, lexicon),
    detail: anchorDetail(spec, lexicon),
    ...(anchorCode(spec, lexicon) ? { code: anchorCode(spec, lexicon)! } : {}),
    ...(anchorCueId(spec) ? { cueId: anchorCueId(spec)! } : {}),
    hotspot: {
      ...ZONES.anchor,
      label: anchorHeadline(spec, lexicon),
      ...(anchorCharacterId(spec) ? { characterId: anchorCharacterId(spec)! } : {}),
    },
  });

  // 3 — the data. What is it running on?
  facts.push({
    id: 'data',
    slot: 'data',
    label: 'Data',
    value: spec.data,
    hotspot: { ...ZONES.data, label: 'The data, staged' },
  });

  // 4 — the oddity. The one impossible thing, which is the turn made visible.
  facts.push({
    id: 'oddity',
    slot: 'oddity',
    label: 'Oddity',
    value: spec.oddity,
    detail: 'The one impossible detail in the room. It is entangled with the anchor on purpose.',
    hotspot: { ...ZONES.oddity, label: 'The impossible detail' },
  });

  // The turn is what the oddity MEANS back in code — question four of the probe.
  facts.push({
    id: 'turn',
    slot: 'turn',
    label: 'The turn',
    value: spec.turn,
    detail: spec.probe.means,
    code: spec.probe.means,
    hotspot: { ...ZONES.turn, label: spec.turn },
  });

  spec.support.forEach((support, index) => {
    const beacon = support.beacon ? lexicon.beacons.get(support.beacon) : undefined;
    const who = support.owner
      ? castName(lexicon, support.owner)
      : support.performers.map((id) => castName(lexicon, id)).join(' & ');
    const zone = zoneAt(ZONES.support, index);
    const characterId = castId(support.owner ?? support.performers[0]);
    const parenthesesCode =
      spec.id === 'imp-34-generate-parentheses'
        ? index === 0
          ? '`path.push(choice)` before recursion; `path.pop()` after returning'
          : '`if close < open` — only then descend into the closing branch'
        : undefined;
    const anagramCode =
      spec.id === 'prep-strings-is-anagram'
        ? '`count[t[i]]--` beside the matching `count[s[i]]++` scan'
        : undefined;
    const supportCode =
      PROBLEM_CODE_CUES[spec.id]?.support?.[index] ?? parenthesesCode ?? anagramCode;
    facts.push({
      id: `support-${index}`,
      slot: 'support',
      label: beacon?.name ?? (support.owner ? `${who} (owner)` : 'Support'),
      value: support.doing,
      ...(beacon?.meaning ? { detail: beacon.meaning } : {}),
      ...(supportCode
        ? { code: supportCode }
        : beacon?.infers
          ? { code: beacon.infers }
          : support.owner && ownerCode(support.owner)
            ? { code: ownerCode(support.owner) }
            : spec.id === 'prep-trees-is-bst' && index === 0
              ? { code: 'Reject a node outside its inherited open (low, high) value window.' }
              : {}),
      ...(support.beacon
        ? { cueId: support.beacon }
        : support.owner
          ? { cueId: support.owner }
          : {}),
      hotspot: {
        ...zone,
        label: beacon?.name ?? who ?? 'Support',
        ...(characterId ? { characterId } : {}),
      },
    });
  });

  if (spec.witness) {
    const characterId = castId(spec.witness.human);
    facts.push({
      id: 'witness',
      slot: 'witness',
      label: `${castName(lexicon, spec.witness.human)} — witness`,
      value: spec.witness.doing,
      detail:
        spec.witness.face ?? 'Carries the room’s reaction. A retrieval aid, never a technique cue.',
      hotspot: {
        ...ZONES.witness,
        label: `${castName(lexicon, spec.witness.human)}, reacting`,
        ...(characterId ? { characterId } : {}),
      },
    });
  }

  spec.modifiers.forEach((modifier, index) => {
    const zone = zoneAt(ZONES.modifier, index);
    const isSortedInputCue = spec.id === 'binary-search-recursive' && modifier.name === 'sorting';
    const code =
      PROBLEM_CODE_CUES[spec.id]?.modifiers?.[modifier.name] ??
      (isSortedInputCue
        ? 'The input is already sorted; compare `nums[mid]` and discard one half without sorting it again.'
        : spec.id === 'prep-arrays-jump-game' && modifier.name === 'running best'
          ? '`reach = max(reach, i + nums[i])` — extend only from an index with `i <= reach`'
          : spec.id === 'prep-arrays-rotate-array' && modifier.name === 'partitioning'
            ? 'After `k %= n`, reverse the full array, then reverse `[0, k)` and `[k, n)`; the divider is not a pivot.'
            : spec.id === 'prep-strings-is-anagram'
              ? '`count[s[i]]++`; `count[t[i]]--`; all 26 counts must finish at zero'
              : spec.id === 'is-bipartite'
                ? 'if uncolored, assign `color[nb] = 1 - color[node]`; if `color[nb] == color[node]`, reject'
                : modifierCode(modifier.name));
    facts.push({
      id: `modifier-${index}`,
      slot: 'modifier',
      label: isSortedInputCue ? 'Sorted input' : titleCase(modifier.name),
      value: modifier.where,
      detail: isSortedInputCue
        ? 'The given order makes each midpoint comparison decisive; no preprocessing is needed.'
        : 'A helper step, staged on the data — subordinate to the anchor, never a second idea.',
      ...(code ? { code } : {}),
      cueId: `modifier:${modifier.name}`,
      hotspot: { ...zone, label: isSortedInputCue ? 'Sorted input' : titleCase(modifier.name) },
    });
  });

  spec.props.forEach((prop, index) => {
    const known = lexicon.props.get(prop.id);
    const zone = zoneAt(ZONES.prop, index);
    const jumpGameCode =
      spec.id === 'prep-arrays-jump-game'
        ? prop.id === 'high-water-peg'
          ? '`reach = max(reach, i + nums[i])` — the farthest reachable index'
          : prop.id === 'open-lids-behind'
            ? '`i <= reach` — inspect only reachable indices'
            : undefined
        : undefined;
    const anagramCode =
      spec.id === 'prep-strings-is-anagram' && prop.id === 'map-bare-tag-vs-keyed-tag'
        ? '`int[26] count` records each letter difference, not a set of seen letters'
        : undefined;
    const inferredCode =
      PROBLEM_CODE_CUES[spec.id]?.props?.[prop.id] ?? jumpGameCode ?? anagramCode ?? known?.infers;
    facts.push({
      id: `prop-${index}`,
      slot: 'prop',
      label: known?.idea ?? titleCase(prop.id),
      value: prop.where,
      ...(inferredCode ? { detail: inferredCode, code: inferredCode } : {}),
      cueId: prop.id,
      hotspot: { ...zone, label: known?.idea ?? titleCase(prop.id) },
    });
  });

  facts.push({
    id: 'tone',
    slot: 'tone',
    label: 'Register',
    value: `${spec.tone.register} · ${spec.tone.intensity}`,
    detail: spec.tone.light,
    hotspot: { ...ZONES.tone, label: `Light — ${spec.tone.register}` },
  });

  facts.push({
    id: 'climb',
    slot: 'climb',
    label: 'Climb',
    value: spec.climb || spec.climbKey,
    detail: `The framed staircase on the wall: ${MEMORY_ROOM_CLIMB_RUNS[spec.climbKey]}, worst case ${spec.climbKey}.`,
    code: `worst case ${spec.climbKey} — ${climbCode(spec.climbKey)}`,
    hotspot: { ...ZONES.climb, label: `Climb — ${spec.climbKey}` },
  });

  facts.push({
    id: 'rug',
    slot: 'rug',
    label: 'Rug',
    value: memoryRoomRugLabel(spec.rug),
    detail:
      'Count the authored rug’s border stripes: one for Easy, two for Medium, three for Hard. Color does not encode difficulty.',
    hotspot: { ...ZONES.rug, label: `${spec.rug.difficulty} rug` },
  });

  if (spec.trap) {
    facts.push({
      id: 'trap',
      slot: 'trap',
      label: 'Trap door',
      value: spec.trap,
      detail: 'The canonical wrong turn, boarded shut on the wall beside the way you came in.',
      code: `do not: ${spec.trap}`,
      hotspot: { ...ZONES.trap, label: 'The boarded door' },
    });
  }

  if (spec.nullMarker) {
    facts.push({
      id: 'null',
      slot: 'null',
      label: 'Mr. Null',
      value: spec.nullMarker,
      detail: 'The invalid placement, checked and rejected before it is taken.',
      code: lexicon.beacons.get('null-doorway')?.infers ?? ownerCode('mr-null'),
      cueId: 'mr-null',
      hotspot: { ...ZONES.null, label: 'Mr. Null in his doorway' },
    });
  }

  return facts;
}

/**
 * Cast id → decoder character id.
 *
 * `mr-null` is in the lexicon but has no portrait or profile in the decoder
 * registry — he is a marker, never a character in the panel's sense — so he
 * resolves to nothing here and is carried by his own fact instead.
 */
function castId(id: string | null | undefined): MemoryRoomCharacterId | undefined {
  return (id ? memoryRoomCharacterId(id) : null) ?? undefined;
}

function anchorCharacterId(spec: MemoryRoomSpec): MemoryRoomCharacterId | undefined {
  return castId(spec.anchor.owner ?? spec.anchor.performers[0]);
}

function buildCharacters(spec: MemoryRoomSpec, lexicon: LexiconLookup): MemoryRoomSceneCharacter[] {
  const characters: MemoryRoomSceneCharacter[] = [];
  const seen = new Set<MemoryRoomCharacterId>();

  const push = (
    rawId: string | null | undefined,
    role: MemoryRoomSceneCharacter['role'],
    action: string,
    face: string | null,
    beaconId: string | null,
  ) => {
    const id = castId(rawId);
    // Duplicates are real: a human can perform the anchor and appear in `cast`.
    // First mention wins, because roles are pushed in significance order.
    if (!id || seen.has(id)) return;
    seen.add(id);
    const beacon = beaconId ? lexicon.beacons.get(beaconId) : undefined;
    characters.push({
      id,
      role,
      mode:
        beacon?.name ??
        (rawId && lexicon.characters.get(rawId)?.kind === 'owner'
          ? 'Owner — performs himself'
          : 'In frame'),
      action,
      ...(face ? { face } : {}),
      ...(beaconId ? { beaconId } : {}),
      ...(beacon?.name ? { beaconName: beacon.name } : {}),
      ...(beacon?.meaning ? { beaconMeaning: beacon.meaning } : {}),
    });
  };

  const anchorRole: MemoryRoomSceneCharacter['role'] =
    spec.anchor.performers.length > 1 ? 'co-anchor' : 'anchor';
  if (spec.anchor.owner) {
    push(spec.anchor.owner, 'anchor', spec.anchor.action, spec.anchor.face, null);
  }
  for (const performer of spec.anchor.performers) {
    push(performer, anchorRole, spec.anchor.action, spec.anchor.face, spec.anchor.beacon);
  }
  for (const support of spec.support) {
    push(support.owner, 'support', support.doing, support.face, null);
    for (const performer of support.performers) {
      push(performer, 'support', support.doing, support.face, support.beacon);
    }
  }
  if (spec.witness) {
    // A witness carries the room's reaction. They are not performing a beacon,
    // so they must not inherit the cast member's own technique.
    push(spec.witness.human, 'witness', spec.witness.doing, spec.witness.face, null);
  }
  for (const person of spec.cast) {
    push(person, 'support', 'In frame', null, null);
  }
  return characters;
}

function buildHotspots(facts: readonly FactDraft[]): MemoryRoomHotspot[] {
  return facts.flatMap((fact) => {
    if (!fact.hotspot) return [];
    return [
      {
        id: fact.id,
        label: fact.hotspot.label,
        x: fact.hotspot.x,
        y: fact.hotspot.y,
        detail: fact.detail ? `${fact.value} — ${fact.detail}` : fact.value,
        factId: fact.id,
        ...(fact.code ? { code: fact.code } : {}),
        ...(fact.hotspot.characterId ? { characterId: fact.hotspot.characterId } : {}),
        placement: 'derived' as const,
      },
    ];
  });
}

/**
 * Build the decoder spec for an authored room.
 *
 * `plateAlignment` is the caller's to decide: only the manifest knows whether
 * the painting on screen was rendered from this sentence, and the honest answer
 * today is `legacy` for every published plate.
 */
export function memoryRoomSceneSpecFromRoomSpec(
  spec: MemoryRoomSpec,
  base: MemoryRoomSceneBase,
  plateAlignment: NonNullable<MemoryRoomSceneSpec['plateAlignment']> = 'legacy',
  referencedLexicon?: MemoryRoomReferencedLexicon,
): MemoryRoomSceneSpec {
  const lexicon = lexiconLookup(referencedLexicon);
  const variant = (VARIANT_FACTS as Record<string, { data?: string; oddity?: string }>)[
    base.assetKey ?? ''
  ];
  const alternate = (
    ALTERNATE_METHODS as Record<
      string,
      {
        name: string;
        structure: string;
        data: string;
        oddity: string;
        turn: string;
        code: string;
        trap: string;
        complexity: string;
      }
    >
  )[base.assetPath];
  const drafts = buildFacts(spec, lexicon).map((fact) => {
    if (alternate) {
      switch (fact.id) {
        case 'anchor':
          return {
            ...fact,
            value: alternate.structure,
            detail: alternate.name,
            code: alternate.code,
            ...(fact.hotspot ? { hotspot: { ...fact.hotspot, label: alternate.name } } : {}),
          };
        case 'data':
          return { ...fact, value: alternate.data };
        case 'oddity':
          return { ...fact, value: alternate.oddity };
        case 'turn':
          return {
            ...fact,
            value: alternate.turn,
            detail: alternate.code,
            code: alternate.code,
            ...(fact.hotspot ? { hotspot: { ...fact.hotspot, label: alternate.turn } } : {}),
          };
        case 'climb':
          return {
            ...fact,
            value: alternate.complexity,
            detail: alternate.complexity,
            code: alternate.complexity,
            ...(fact.hotspot
              ? { hotspot: { ...fact.hotspot, label: `Climb — ${alternate.complexity}` } }
              : {}),
          };
        case 'trap':
          return { ...fact, value: alternate.trap, code: `do not: ${alternate.trap}` };
      }
    }
    const value =
      fact.id === 'data' ? variant?.data : fact.id === 'oddity' ? variant?.oddity : null;
    return value
      ? { ...fact, value, detail: 'This historical painting uses a different example.' }
      : fact;
  });
  const setting = lexicon.settings.get(spec.setting);
  const scene: MemoryRoomSceneSpec = {
    ...base,
    ...(alternate ? { variantLabel: alternate.name } : {}),
    roomName: setting?.name ?? base.roomName,
    encoding: alternate?.turn ?? spec.turn,
    turn: alternate?.turn ?? spec.turn,
    grammar: 'v2.0',
    cueCodeLanguage: 'python',
    verification: 'authored',
    // "Verified" here means the SPEC is authored and complete, which is what
    // the panel renders. Whether the dots have been checked against this exact
    // painting is `plateAlignment`, and the two are not the same claim.
    status: 'verified',
    plateAlignment,
    characters: buildCharacters(spec, lexicon),
    facts: drafts.map(({ hotspot: _hotspot, ...fact }) => fact),
    hotspots: buildHotspots(drafts),
    probe: alternate
      ? { ...spec.probe, impossible: alternate.oddity, means: alternate.code }
      : variant?.oddity
        ? { ...spec.probe, impossible: variant.oddity }
        : spec.probe,
  };
  // Zones first, then the plate. A cue measured against THIS published render
  // beats the composition law that guessed where it would be.
  return applyMeasuredHotspots(scene, base.assetKey);
}

/**
 * Decode a problem's room in one call, from its id.
 *
 * This is the entry point every surface should reach for, and it exists to keep
 * the spec index, the lexicon and this module OUT of the studio's static
 * closure. `useMemoryRoomSceneSpec` dynamic-imports it, so the ~32 KB gzip of
 * room vocabulary is fetched when a learner opens a room — not when they open
 * the workspace.
 */
export async function decodeMemoryRoom(
  itemId: string,
  pluginId: string | undefined,
  base: MemoryRoomSceneBase,
  plateAlignment: NonNullable<MemoryRoomSceneSpec['plateAlignment']> = 'legacy',
): Promise<MemoryRoomSceneSpec | null> {
  let result = await pullMemoryRoom(itemId);
  if (!result.ok && result.status === 404 && pluginId && pluginId !== itemId) {
    result = await pullMemoryRoom(pluginId);
  }
  if (!result.ok || !result.data) return null;
  return memoryRoomSceneSpecFromRoomSpec(
    result.data.spec,
    base,
    plateAlignment,
    result.data.referencedLexicon,
  );
}
