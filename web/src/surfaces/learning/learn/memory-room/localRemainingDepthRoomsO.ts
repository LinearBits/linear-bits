import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  hotspot: string;
  visual: string;
  x: number;
  y: number;
}>;

type RoomInput = Readonly<{
  roomId: string;
  canonicalName: string;
  domain: string;
  imagePath: string;
  turn: string;
  performer: DepthRoom['performer'];
  supportingCharacters?: DepthRoom['supportingCharacters'];
  mode: string;
  action: string;
  stages: readonly [Stage, Stage, Stage];
  probe: DepthRoom['probe'];
}>;

function depthRoom(input: RoomInput): DepthRoom {
  return {
    roomId: input.roomId,
    canonicalName: input.canonicalName,
    domain: input.domain,
    imagePath: input.imagePath,
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: input.turn,
    performer: input.performer,
    supportingCharacters: input.supportingCharacters,
    mode: input.mode,
    action: input.action,
    facts: input.stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: input.stages.map(({ id, hotspot, visual, x, y, code }) => ({
      id,
      label: hotspot,
      x,
      y,
      detail: visual,
      characterId: input.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
    probe: input.probe,
  };
}

export const remainingDepthRoomsO: Readonly<Record<string, DepthRoom>> = {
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
  'imp-31-expression-add-operators': depthRoom({
    roomId: 'backtracking-expression-add-operators-depth-v3-2026-10-27',
    canonicalName: 'Expression Add Operators',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-expression-add-operators-buffer-v6-2026-10-29.png',
    turn: 'Badger slots operators into 232, uses a clutch to replace the previous term for multiplication, and finds two target-eight receipts.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'expression string construction',
        action:
          'Buffer holds one 2 tile beside the ordered 232 input while Badger inserts operators.',
      },
      {
        id: 'destiny',
        role: 'support',
        mode: 'target-match base guard',
        action:
          'Destiny offers a completed 2+3+2 receipt stamped seven from the boarded flank door; the target-eight check rejects it.',
      },
    ],
    mode: 'DFS digit splits with last-operand multiplication adjustment',
    action:
      "Badger reverses the last term's gear before engaging multiplication on the new digit tile.",
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start with digits and target',
        value:
          'A DFS state holds the digit position, expression, total, and previous signed operand.',
        detail: 'For num 232 and target 8, no split may reorder the digits.',
        code: 'res := []string{}; btAddOperators(num, target, 0, "", 0, 0, &res)',
        hotspot: '232 tiles and target-eight dial',
        visual: 'Badger sets the three ordered digit tiles at the toll gate.',
        x: 19,
        y: 65,
      },
      {
        id: 'branch',
        slot: 'anchor',
        label: 'Try splits and operators',
        value:
          'Choose the next 1+ digit operand; break on a leading zero and adjust the last operand for multiplication.',
        detail: 'For 2+3*2, replace previous +3 by +6: 2+3-3+6=8.',
        code: 'for i := idx; i < len(num); i++ { if i > idx && num[idx] == \'0\' { break }; sub := num[idx:i+1]; val, _ := strconv.Atoi(sub); if idx == 0 { btAddOperators(num, target, i+1, sub, val, val, res) } else { btAddOperators(num, target, i+1, path+"+"+sub, eval+val, val, res); btAddOperators(num, target, i+1, path+"-"+sub, eval-val, -val, res); btAddOperators(num, target, i+1, path+"*"+sub, eval-prev+prev*val, prev*val, res) } }',
        hotspot: 'Previous-term multiplication clutch',
        visual: "Badger reverses the last term's brass gear before turning a multiplication gear.",
        x: 57,
        y: 56,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Keep target-matching receipts',
        value: 'Only complete expressions whose adjusted total equals target enter the answer.',
        detail: 'Return 2+3*2 and 2*3+2; reject completed 2+3+2 because it evaluates to seven.',
        code: 'if idx == len(num) { if eval == target { *res = append(*res, path) }; return }; return res',
        hotspot: 'Two target-eight receipts',
        visual:
          'Only two eight-valued receipts hang beneath the target dial; a seven-valued one remains in the flank recess.',
        x: 83,
        y: 32,
      },
    ],
    probe: {
      room: 'a slate catacomb arithmetic tollbooth with three digit tiles, plus/minus/multiply brass gears, a previous-operand clutch, and two target-eight receipts',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'the plus receipt 2+3×2 reads eight even though a left-to-right toll wheel would read ten',
      means:
        'Carry the current total and last signed operand; multiplication replaces that operand with its product, while split choices cannot form leading-zero operands.',
    },
  }),
  'imp-32-generate-binary-strings': depthRoom({
    roomId: 'backtracking-generate-binary-strings-depth-v3-2026-10-27',
    canonicalName: 'Generate Binary Strings',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-generate-binary-strings-buffer-v6-2026-10-29.png',
    turn: 'Badger walks three two-way lantern gates, copying each complete zero-one trail onto one of eight signal pennants.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'binary string construction',
        action:
          'Buffer holds a 0 tile beside the empty signal strip while Badger explores the three binary forks.',
      },
      {
        id: 'destiny',
        role: 'support',
        mode: 'length-three recursive guard',
        action:
          'Destiny offers a fourth 1 tile beside a completed 111 pennant in the boarded flank recess; the base case saves 111 and returns.',
      },
    ],
    mode: 'binary DFS with two choices at every depth',
    action: 'Badger toggles one fork lantern and follows its 0 or 1 corridor.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start an empty signal',
        value: 'The path begins at depth zero; n=3 means exactly three choices.',
        detail: 'Each position can hold only 0 or 1.',
        code: 'res := make([]string, 0); btBin("", n, &res)',
        hotspot: 'First two-way lantern fork',
        visual: 'Badger approaches the first pair of dark and lit lanterns.',
        x: 18,
        y: 31,
      },
      {
        id: 'branch',
        slot: 'anchor',
        label: 'Choose 0 and 1 at each depth',
        value: 'Both branches advance one position and neither is reused as a physical slot.',
        detail: 'Three independent forks create 2^3 leaves.',
        code: 'btBin(path+"0", n, res); btBin(path+"1", n, res)',
        hotspot: 'Three sequential lantern forks',
        visual: 'Both passages are open; Badger toggles one middle-fork lantern.',
        x: 46,
        y: 37,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'Copy every length-three trail',
        value: 'Every depth-n leaf is one binary string.',
        detail: 'Return 000, 001, 010, 011, 100, 101, 110, and 111.',
        code: 'if len(path) == n { *res = append(*res, path); return }; return res',
        hotspot: 'Eight finished signal pennants',
        visual: 'The rack holds 000, 001, 010, 011, 100, 101, 110, and 111 once each.',
        x: 86,
        y: 30,
      },
    ],
    probe: {
      room: 'a slate catacomb with three successive fork gates, each offering a dark 0 lantern and a lit 1 lantern, plus eight finished signal pennants',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'three tiny two-way lantern forks fill eight different length-three pennants without any fork being skipped',
      means:
        'At each of n positions, DFS branches once with 0 and once with 1; only a length-n path is emitted.',
    },
  }),
  'imp-33-strobogrammatic-number-ii': depthRoom({
    roomId: 'backtracking-strobogrammatic-number-ii-depth-v3-2026-10-27',
    canonicalName: 'Strobogrammatic Number II',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-strobogrammatic-number-ii-buffer-v6-2026-10-29.png',
    turn: 'Badger builds digits from both ends of a rotating plaque, keeping 11, 88, 69, and 96 for n=2.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'digit string construction',
        action:
          'Buffer holds a 6 tile beside the rotation-safe pair tray while Badger fills both ends of each output string.',
      },
      {
        id: 'destiny',
        role: 'support',
        mode: 'outer-leading-zero guard',
        action:
          'Destiny holds 00 behind the boarded flank door; the outer-position guard skips it for n=2.',
      },
    ],
    mode: 'two-ended DFS with rotation-safe digit pairs',
    action: 'Badger rotates a paired-digit plaque exactly half a turn to test its mirror identity.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Open paired slots',
        value: 'A buffer holds n digits; valid rotating pairs are 00, 11, 88, 69, and 96.',
        detail: 'For n=2, a single outer pair fills the whole number.',
        code: 'res := make([]string, 0); if n == 0 { return res }; path := make([]byte, n); btStrobo(path, 0, n-1, &res)',
        hotspot: 'Empty two-slot work place',
        visual:
          'The first Badger faces the work place while 00 remains separated in the flank recess.',
        x: 20,
        y: 46,
      },
      {
        id: 'pair',
        slot: 'anchor',
        label: 'Fill both ends together',
        value: 'Reject 00 at the outer rim; for an odd center, allow only 0,1,8.',
        detail: 'For n=2, 11, 88, 69, and 96 pass the outer gate.',
        code: "pairs := [][2]byte{{'0','0'},{'1','1'},{'8','8'},{'6','9'},{'9','6'}}; for _, pair := range pairs { if low == 0 && pair[0] == '0' { continue }; path[low] = pair[0]; path[high] = pair[1]; btStrobo(path, low+1, high-1, res) }",
        hotspot: 'Half-turn pair gate',
        visual: 'Badger sets a 69 pair at opposite ends and rotates the plaque halfway.',
        x: 56,
        y: 46,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'Keep mirror-safe plaques',
        value: 'Every complete legal buffer becomes one strobogrammatic string.',
        detail: 'Return 11, 88, 69, and 96 for n=2; n=1 alone may include 0.',
        code: "if low > high { *res = append(*res, string(path)); return }; if low == high { for _, c := range []byte{'0','1','8'} { path[low] = c; *res = append(*res, string(path)) }; return }",
        hotspot: 'Four valid rotating plaques',
        visual: 'Exactly 11, 69, 88, and 96 rest on the far mirror wheel.',
        x: 85,
        y: 27,
      },
    ],
    probe: {
      room: 'an obsidian-mirror side alcove inside the catacomb tunnels with paired digit tiles, a 180-degree brass turntable, and four two-digit mirror-safe plaques',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'a 69 tile plaque turns upside down into itself while a 00 plaque is rejected from the outer rim',
      means:
        'Fill both ends with 00,11,88,69,96 mirror pairs; reject outer 00 for n>1, and allow 0,1,8 at an odd center.',
    },
  }),
  'imp-34-generate-parentheses': depthRoom({
    roomId: 'backtracking-generate-parentheses-depth-v3-2026-10-27',
    canonicalName: 'Generate Parentheses',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-generate-parentheses-buffer-v6-2026-10-29.png',
    turn: 'Badger threads three opening and three closing clasps under a one-way balance gate and displays five valid ribbons.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'parentheses string construction',
        action:
          'Buffer holds one opening clasp beside the current ribbon while Badger enforces the prefix guard.',
      },
    ],
    mode: 'DFS with open-count and close-count prefix constraints',
    action: 'Badger adds a closing clasp only after an unmatched opening clasp gives it a mate.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start with no clasps',
        value: 'Track how many opening and closing clasps are already on the ribbon.',
        detail: "For n=3, each finished string must contain three '(' and three ')'.",
        code: 'res := make([]string, 0); btParen(n, 0, 0, "", &res)',
        hotspot: 'Six clasp tray',
        visual: 'Badger separates three opening from three closing brass clasps.',
        x: 18,
        y: 53,
      },
      {
        id: 'branch',
        slot: 'anchor',
        label: 'Close only after opening',
        value: 'An open may be added while open<n; a close requires close<open.',
        detail: "The prefix guard prevents an invalid ')' from ever leading a path.",
        code: 'if open < n { btParen(n, open+1, close, path+"(", res) }; if close < open { btParen(n, open, close+1, path+")", res) }',
        hotspot: 'Never-close-before-open gate',
        visual: 'Badger closes one clasp only after its matching opening clasp is present.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Hang every balanced ribbon',
        value: 'The valid branches finish at three opens and three closes.',
        detail: 'Return the five distinct balanced sequences for n=3.',
        code: 'if len(path) == 2*n { *res = append(*res, path); return }; return res',
        hotspot: 'Five bound ribbon patterns',
        visual:
          'Five distinct three-pair brass arch configurations hang in the far rack, while Destiny offers a seventh clasp behind the flank door.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a limestone catacomb bookbindery with three opening brass clasps, three closing clasps, a never-close-before-open gate, and five bound ribbon patterns',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'five different three-pair ribbons remain balanced because a closing clasp is physically blocked until an opening clasp exists',
      means:
        'Add an opening clasp while open<n; add a closing clasp only while close<open; emit when both counts equal n.',
    },
  }),
};
