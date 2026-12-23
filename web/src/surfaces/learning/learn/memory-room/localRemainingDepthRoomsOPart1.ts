import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { depthRoom } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsOPart1: Readonly<Record<string, DepthRoom>> = {
  'imp-27-combinations': depthRoom({
    roomId: 'backtracking-combinations-depth-v3-2026-10-27',
    canonicalName: 'Combinations',
    domain: 'DFS and Backtracking',
    imagePath: '/assets/memory-scene-previews/backtracking-combinations-depth-v6-2026-10-29.png',
    turn: 'Badger picks two increasing-number seed packets at a fork and saves each complete pair before returning to the fork.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'length-k recursive guard',
        action:
          'Destiny peeks from the right trap door with a finished 1,4 pouch; Badger records the complete pair and returns before adding a third seed.',
      },
    ],
    mode: 'strictly increasing DFS combinations',
    action:
      'Badger copies one two-packet basket and rewinds his hand to try the next larger packet.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start an empty choice path',
        value: 'Each path holds distinct packet numbers in increasing order.',
        detail: 'For n=4 and k=2, choices come from packets 1,2,3,4.',
        code: 'res := make([][]int, 0); btComb(1, n, k, []int{}, &res)',
        hotspot: 'Four numbered seed niches',
        visual: 'Badger opens the four packet niches before choosing a pair.',
        x: 18,
        y: 53,
      },
      {
        id: 'choose',
        slot: 'anchor',
        label: 'Choose only later numbers',
        value: 'After x, the next recursion begins at x+1, so order and uniqueness are built in.',
        detail: 'Stop a loop when too few numbers remain to fill the basket.',
        code: 'if len(path) == k { row := make([]int, k); copy(row, path); *res = append(*res, row); return }; for num := idx; num <= n-(k-len(path))+1; num++ { btComb(num+1, n, k, append(path, num), res) }',
        hotspot: 'Increasing-number turnstile',
        visual:
          'Badger passes the active basket through a brass ratchet with ascending teeth and a one-way arrow.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Collect each complete pair',
        value: "A copied length-k path enters the result once; the caller's path is restored.",
        detail: 'Return exactly six combinations: [1,2], [1,3], [1,4], [2,3], [2,4], [3,4].',
        code: 'return res',
        hotspot: 'Six finished pair baskets',
        visual: 'Six distinct two-packet baskets are grouped in the far alcove.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a limestone catacomb seed cellar with four numbered packet niches, an increasing-number turnstile, and six two-packet harvest baskets',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'six different pairs emerge from four seed packets while no basket ever repeats a packet or reverses an earlier choice',
      means:
        'The DFS path is strictly increasing; after choosing x, recursion starts at x+1, and a copied length-k path becomes one answer.',
    },
  }),
  'imp-28-combination-of-subset-strings': depthRoom({
    roomId: 'backtracking-combination-of-subset-strings-depth-v3-2026-10-27',
    canonicalName: 'Combination of Subset Strings',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-combination-of-subset-strings-buffer-v6-2026-10-29.png',
    turn: 'Badger reuses the a and b stamps at both positions of a two-slot label press, drying aa, ab, ba, and bb.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'string construction',
        action:
          'Buffer holds a b tile beside the reusable a and b stamps while Badger prints each two-letter label.',
      },
      {
        id: 'destiny',
        role: 'support',
        mode: 'length-k recursive guard',
        action:
          'Destiny offers a third a tile to a completed aa strip inside the boarded side door; Badger saves aa and returns at length two.',
      },
    ],
    mode: 'DFS Cartesian product of charset with reuse',
    action: 'Badger presses the same clay letter stamp into the next slot without retiring it.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Open a length-k label',
        value: 'The label begins empty and has exactly k character slots.',
        detail: 'For chars "ab" and k=2, there are two independent choices at each slot.',
        code: 'res := make([]string, 0); btSubsetStr([]byte(str), k, []byte{}, &res)',
        hotspot: 'Two reusable letter stamps',
        visual: 'Badger sets a and b stamps beside an empty two-slot strip.',
        x: 22,
        y: 75,
      },
      {
        id: 'reuse',
        slot: 'anchor',
        label: 'Try every stamp in every slot',
        value: 'Each recursive depth tries all characters again; no used-letter guard applies.',
        detail: 'The choices a→b and b→a form different strings.',
        code: 'for _, ch := range chars { btSubsetStr(chars, k, append(path, ch), res) }',
        hotspot: 'Two-slot stamp press',
        visual: 'Badger uses one stamp again in the next slot rather than shelving it.',
        x: 50,
        y: 54,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'Dry all complete labels',
        value: 'Every depth-k path is one output string.',
        detail: 'Return aa, ab, ba, bb: four distinct ordered strings.',
        code: 'if len(path) == k { *res = append(*res, string(path)); return }; return res',
        hotspot: 'Four drying strips',
        visual: 'Four finished labels hang separately in the far drying rack.',
        x: 80,
        y: 35,
      },
    ],
    probe: {
      room: 'a slate catacomb print shop with two reusable clay letter stamps, a two-slot press, and four drying label strips',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'one a stamp imprints both slots in a label while the same two stamps produce four ordered labels',
      means:
        'At each of k positions, DFS tries every character independently, including one used before; only the path length ends a branch.',
    },
  }),
  'imp-29-combination-sum-ii': depthRoom({
    roomId: 'backtracking-combination-sum-ii-depth-v3-2026-10-27',
    canonicalName: 'Combination Sum II',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-combination-sum-ii-depth-v6-2026-10-29.png',
    turn: 'Badger sorts duplicate ration tokens and fills target-eight bowls, sending each chosen physical token through a one-use chute.',
    performer: 'badger',
    mode: 'sorted DFS with one-use indices and same-depth duplicate skip',
    action:
      'Badger puts a second 1 into one bowl but refuses to restart an identical sibling branch.',
    stages: [
      {
        id: 'sort',
        slot: 'data',
        label: 'Sort the ration values',
        value: 'Equal numbers sit side by side, making same-depth duplicates visible.',
        detail: 'The classic input sorts to [1,1,2,5,6,7,10] and the target is 8.',
        code: 'sorted := make([]int, len(a)); copy(sorted, a); sort.Ints(sorted); res := make([][]int, 0); btCombSum(sorted, 0, target, []int{}, &res)',
        hotspot: 'Sorted ration shelf',
        visual: 'Both ration shelves read 1,1,2,5,6,7,10, with the twin 1s adjacent.',
        x: 18,
        y: 53,
      },
      {
        id: 'choose',
        slot: 'anchor',
        label: 'Take one index, skip sibling twins',
        value:
          'Advance to i+1 after choosing; skip candidates[i]==candidates[i-1] only when i>start.',
        detail:
          'A second 1 is legal inside [1,1,6], but must not duplicate an answer from an equal sibling start.',
        code: 'if target < 0 { return }; if target == 0 { row := make([]int, len(path)); copy(row, path); *res = append(*res, row); return }; for i := idx; i < len(a) && target >= a[i]; i++ { if i > idx && a[i] == a[i-1] { continue }; btCombSum(a, i+1, target-a[i], append(path, a[i]), res) }',
        hotspot: 'One-use chute and twin gate',
        visual:
          'Badger passes a chosen token into the one-use chute and closes an equal sibling gate.',
        x: 50,
        y: 52,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'Keep four distinct bowls',
        value: 'Each zero-remainder snapshot is a unique combination.',
        detail: 'Return [1,1,6], [1,2,5], [1,7], and [2,6].',
        code: 'return res',
        hotspot: 'Four target-eight bowls',
        visual: 'Four distinct ration bowls balance at eight in the far arch.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb provision cellar with seven numbered ration tokens, a one-use chute, a target-eight balance scale, and four sealed recipe bowls',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'two identical 1 rations may enter one bowl, yet swapping those identical rations never creates a second answer',
      means:
        'Copy and sort the values, recurse from i+1 after taking one item, skip equal values only at the same DFS depth, and stop when the next positive item exceeds the remainder.',
    },
  }),
  'imp-30-decode-numbers': depthRoom({
    roomId: 'backtracking-decode-numbers-depth-v3-2026-10-27',
    canonicalName: 'Decode Numbers',
    domain: 'DFS and Backtracking',
    imagePath: '/assets/memory-scene-previews/backtracking-decode-numbers-buffer-v6-2026-10-29.png',
    turn: 'Badger matches 226 against successive dictionary keys and files bbf, bz, and vf in three message slots.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'digit string iteration',
        action:
          'Buffer watches the 226 strip and dictionary gate while Badger tests matching keys.',
      },
      {
        id: 'destiny',
        role: 'support',
        mode: 'consumed-input recursive guard',
        action:
          'Destiny offers a fourth digit after a completed slip; Badger saves the decoding and returns when every 226 digit has been consumed.',
      },
    ],
    mode: 'DFS over valid one- and two-digit dictionary keys',
    action: 'Badger slides the adjacent 26 pair through its matching dictionary slot.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start at the first digit',
        value: 'A cursor marks the undecoded suffix and a path holds decoded letters.',
        detail:
          'The default dictionary holds keys 1 through 26; 2, 22, and 26 match prefixes of 226.',
        code: "if dict == nil { dict = make(map[string]byte); for i := 1; i <= 26; i++ { dict[strconv.Itoa(i)] = byte('a' + i - 1) } }; res := make([]string, 0)",
        hotspot: 'Three-digit strip',
        visual: 'Badger places the 226 strip at the postal cutting gate.',
        x: 18,
        y: 50,
      },
      {
        id: 'cut',
        slot: 'anchor',
        label: 'Match a dictionary key at this prefix',
        value:
          'Only a dictionary key whose text matches the remaining prefix can yield its letter.',
        detail: 'For 226, the cuts 2|2|6, 2|26, and 22|6 all work.',
        code: 'for key, ch := range dict { if idx+len(key) <= len(s) && s[idx:idx+len(key)] == key { btDecode(s, idx+len(key), path+string(ch), dict, res) } }',
        hotspot: 'One-or-two-tile key gate',
        visual: 'Badger slides the 26 pair into a matching slot and receives z.',
        x: 55,
        y: 50,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'File every finished message',
        value: 'Every branch that consumes all digits yields one decoding.',
        detail: 'Return bbf, bz, vf; each branch stops when the full 226 strip has been consumed.',
        code: 'if idx == len(s) { *res = append(*res, path); return }; return res',
        hotspot: 'Three decoded message slips',
        visual: 'Exactly three lowercase message slips rest in separate far bins.',
        x: 83,
        y: 48,
      },
    ],
    probe: {
      room: 'a catacomb postal cipher desk with three digit tiles, a one-or-two-tile key gate, alphabet pigeonholes, and three decoded message slips',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'one 226 strip produces three letters-only messages because different dictionary keys match its prefixes',
      means:
        'Try each dictionary key against the current remaining prefix, append its letter only on a match, and save the path when every digit is consumed.',
    },
  }),
};
