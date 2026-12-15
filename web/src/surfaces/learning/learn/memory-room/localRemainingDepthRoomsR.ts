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

export const remainingDepthRoomsR: Readonly<Record<string, DepthRoom>> = {
  'imp-36-letter-combinations-of-a-phone-number': depthRoom({
    roomId: 'backtracking-phone-letter-combinations-depth-v3-2026-10-27',
    canonicalName: 'Letter Combinations of a Phone Number',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-phone-letter-combinations-buffer-v6-2026-10-29.png',
    turn: 'Badger joins one wire from dial 2 to one from dial 3 and files all nine two-letter messages.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'phone-letter string construction',
        action:
          'Buffer holds an a tile beside the 2 and 3 letter dials while Badger connects mapped letters.',
      },
      {
        id: 'destiny',
        role: 'support',
        mode: 'consumed-digits recursive guard',
        action:
          'Destiny offers a clay 4 tile beside completed ad in the boarded flank door; Badger saves ad and returns after consuming 23.',
      },
    ],
    mode: 'DFS over keypad letters per digit',
    action: 'Badger connects one dial-letter wire before advancing to the next digit.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Map each dial to letters',
        value: 'Digit 2 offers abc and digit 3 offers def.',
        detail: 'Empty digits return an empty list.',
        code: 'if len(digits) == 0 { return []string{} }; res := make([]string, 0); btLetters(digits, 0, "", &res)',
        hotspot: 'Two letter dials',
        visual: 'Badger sets dials 2 and 3 in the contact board.',
        x: 20,
        y: 62,
      },
      {
        id: 'branch',
        slot: 'anchor',
        label: 'Choose one letter per digit',
        value: 'Every mapped letter extends the current card and advances one dial.',
        detail: 'There are 3 choices at 2 and 3 at 3, so 3×3=9 cards.',
        code: "letters := phonePad[digits[idx]-'0']; for i := 0; i < len(letters); i++ { btLetters(digits, idx+1, path+string(letters[i]), res) }",
        hotspot: 'Branching brass contact wires',
        visual:
          'Badger plugs one wire into a mapped letter socket while other letters remain available.',
        x: 50,
        y: 52,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'File all complete spellings',
        value: 'A card is saved only after one letter is chosen for each digit.',
        detail: 'For 23, return ad, ae, af, bd, be, bf, cd, ce, cf.',
        code: 'if idx == len(digits) { *res = append(*res, path); return }; return res',
        hotspot: 'Nine two-letter cards',
        visual: 'The far rack holds ad, ae, af, bd, be, bf, cd, ce, and cf once each.',
        x: 82,
        y: 46,
      },
    ],
    probe: {
      room: 'a catacomb telephone switchboard with a 2 dial marked abc, a 3 dial marked def, nine two-letter message cards, and branching brass contact wires',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'two small telephone dials produce nine different two-letter cards while no dial is used twice within one card',
      means:
        'At digit index i, branch over every letter mapped from digits[i]; emit a card only after all digits are consumed, and return no cards for empty input.',
    },
  }),
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': depthRoom({
    roomId: 'backtracking-maximum-unique-concatenation-depth-v3-2026-10-27',
    canonicalName: 'Maximum Length of a Concatenated String with Unique Characters',
    domain: 'Bitmask Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-maximum-unique-concatenation-buffer-v6-2026-10-29.png',
    turn: 'Badger threads un then iq into a four-letter unique ribbon and bars ue at the shared-u peg.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'word-string mask construction',
        action:
          'Buffer holds a u tile below the un, iq, ue input spools while Badger checks the shared-letter mask.',
      },
    ],
    mode: 'include-or-skip DFS with 26-bit uniqueness mask',
    action: 'Badger presses a word spool against the letter peg board before joining it.',
    stages: [
      {
        id: 'mask',
        slot: 'data',
        label: 'Build unique-letter masks',
        value: 'Any word with an internal repeated letter is unusable.',
        detail: 'For un, iq, ue, each individual spool is valid.',
        code: "var masks []uint; for _,s:=range arr { mask:=uint(0); dup:=false; for i:=0;i<len(s);i++ { bit:=uint(1)<<(s[i]-'a'); if mask&bit>0 { dup=true; break }; mask|=bit }; if !dup { masks=append(masks,mask) } }",
        hotspot: 'Three word spools and peg board',
        visual: "Badger marks each spool's letters on a brass peg board.",
        x: 18,
        y: 53,
      },
      {
        id: 'choose',
        slot: 'anchor',
        label: 'Join only disjoint masks',
        value: 'A word may be appended only when its letters do not intersect the current mask.',
        detail:
          'un+iq forms uniq; un+ue is barred because both contain u. The count of set mask bits gives the length.',
        code: 'cnt:=bits.OnesCount(path); if cnt>*res { *res=cnt }; for i:=idx;i<len(masks);i++ { if path&masks[i]==0 { btMaxLength(masks,i+1,path|masks[i],res) } }',
        hotspot: 'Shared-letter alarm',
        visual: 'Badger tests ue against a lit u peg and leaves it unjoined.',
        x: 50,
        y: 52,
      },
      {
        id: 'best',
        slot: 'turn',
        label: 'Keep the longest legal ribbon',
        value: 'The best reachable path length is the answer.',
        detail: 'For [un,iq,ue], the maximum unique concatenation length is 4.',
        code: 'res:=0; btMaxLength(masks,0,0,&res); return res',
        hotspot: 'Four-letter winner ribbon',
        visual: 'A four-letter unique ribbon rests under the far winner lamp.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb ribbon vault with word spools un, iq, ue, a 26-letter brass peg board, an overlap alarm, and a four-letter winner ribbon',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'un joins iq into a four-letter ribbon while ue is blocked because it would reuse u',
      means:
        'Discard a word with its own duplicate letter; carry a used-letter bitmask and include only a spool whose mask has no overlap, then maximize total length.',
    },
  }),
  'imp-38-nested-list-weight-sum': depthRoom({
    roomId: 'backtracking-nested-list-weight-sum-depth-v3-2026-10-27',
    canonicalName: 'Nested List Weight Sum',
    domain: 'Recursive DFS',
    imagePath:
      '/assets/memory-scene-previews/backtracking-nested-list-weight-sum-depth-v5-2026-10-29.png',
    turn: 'Badger opens [1,[4,[6]]] as three nested boxes and weighs 1×1+4×2+6×3=27.',
    performer: 'badger',
    mode: 'recursive nested-list depth accumulation',
    action: 'Badger lowers a number stone one shelf deeper and attaches the matching weight hook.',
    stages: [
      {
        id: 'depth',
        slot: 'data',
        label: 'Start depth at one',
        value: 'Integers in the outermost list are multiplied by one.',
        detail: 'For [1,[4,[6]]], the outer 1 contributes 1.',
        code: 'func depthSum(list []*NestedInteger) int { return btDepthSum(list,1) }',
        hotspot: 'Outer stone box',
        visual: 'Badger places the outer 1 stone on its depth-one hook.',
        x: 18,
        y: 53,
      },
      {
        id: 'recurse',
        slot: 'anchor',
        label: 'Increase depth inside a list',
        value: 'An integer contributes value×depth; a nested list recurses at depth+1.',
        detail: 'The 4 contributes 8 at depth two, and 6 contributes 18 at depth three.',
        code: 'func btDepthSum(list []*NestedInteger,depth int) int { sum:=0; for _,item:=range list { if item.Integer { sum+=item.Val*depth } else { sum+=btDepthSum(item.List,depth+1) } }; return sum }',
        hotspot: 'Nested weight hooks',
        visual: 'Badger lowers the 6 stone to the depth-three hook.',
        x: 50,
        y: 52,
      },
      {
        id: 'sum',
        slot: 'turn',
        label: 'Read the weighted balance',
        value: 'Every integer is visited once and added at its depth.',
        detail: 'The sample total is 1+8+18=27.',
        code: 'return btDepthSum(list,1)',
        hotspot: 'Twenty-seven unit balance',
        visual: 'The final scale settles at twenty-seven weighted units.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb archive with nested stone boxes at depths one, two, and three, weight hooks, and a twenty-seven unit balance',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'a small six-stone in the deepest box pulls the balance with triple force while the outer one-stone counts only once',
      means:
        'An integer contributes its value times current depth; entering a nested list increments depth by one.',
    },
  }),
  'imp-39-different-ways-to-add-parentheses': depthRoom({
    roomId: 'backtracking-different-ways-add-parentheses-depth-v3-2026-10-27',
    canonicalName: 'Different Ways to Add Parentheses',
    domain: 'Divide and Conquer',
    imagePath:
      '/assets/memory-scene-previews/backtracking-different-ways-add-parentheses-buffer-v8-2026-10-29.png',
    turn: 'Badger moves parentheses hoops around 2−1−1 and records 0 from (2−1)−1 and 2 from 2−(1−1).',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'expression substring splitting',
        action:
          'Buffer holds a minus tile beside the 2−1−1 input strip while Badger splits and memoizes subexpressions.',
      },
    ],
    mode: 'memoized divide-and-conquer expression parenthesization with top-down enlarged head',
    action:
      'Badger hinges the strip at an operator and combines every value from its left and right branches.',
    stages: [
      {
        id: 'memo',
        slot: 'data',
        label: 'Keep results for each substring',
        value: 'A memo stores every value obtainable from one ordered subexpression.',
        detail: 'The source expression 2-1-1 has two operator positions.',
        code: 'memo:=make(map[string][]int); return btWays(expr,memo)',
        hotspot: 'Ordered arithmetic strip',
        visual: 'Badger lays the 2−1−1 tiles on a fixed-order rail.',
        x: 18,
        y: 53,
      },
      {
        id: 'split',
        slot: 'anchor',
        label: 'Split at every operator',
        value: 'Combine each left result with each right result using the chosen operator.',
        detail: '(2−1)−1 yields 0; 2−(1−1) yields 2.',
        code: "if cached,ok:=memo[expr];ok { return cached }; for i:=0;i<len(expr);i++ { op:=expr[i]; if op!='+'&&op!='-'&&op!='*' { continue }; left:=btWays(expr[:i],memo); right:=btWays(expr[i+1:],memo); for _,a:=range left { for _,b:=range right { res=append(res,btApply(a,op,b)) } } }",
        hotspot: 'Movable grouping hoops',
        visual:
          'Badger places grouping hoops on two different split paths without reordering tiles.',
        x: 50,
        y: 52,
      },
      {
        id: 'results',
        slot: 'turn',
        label: 'Return every grouping value',
        value: 'Each full grouping contributes one result, even when values repeat.',
        detail: 'For 2-1-1, return [0,2] in any order.',
        code: 'if len(res)==0 { value,_:=strconv.Atoi(expr); res=append(res,value) }; memo[expr]=res; return res',
        hotspot: 'Zero and two result stones',
        visual: 'Two distinct grouping paths finish with result stones 0 and 2.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb arithmetic arch with the 2−1−1 tile strip, two movable grouping hoops, a split operator hinge, and two result stones',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'the same ordered 2−1−1 strip yields both zero and two when the grouping hoops move',
      means:
        'Split at each operator, recursively enumerate left and right values, combine every left/right pair, and retain duplicate values from different groupings.',
    },
  }),
  'imp-40-restore-ip-addresses': depthRoom({
    roomId: 'backtracking-restore-ip-addresses-depth-v3-2026-10-27',
    canonicalName: 'Restore IP Addresses',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-restore-ip-addresses-buffer-v6-2026-10-29.png',
    turn: 'Badger partitions 25525511135 with three dividers and files the only two valid IPv4 envelopes.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'digit string segmentation',
        action:
          'Buffer holds one 2 tile beside the intact 25525511135 strip while Badger places legal dot dividers.',
      },
    ],
    mode: 'four-segment DFS with IPv4 validity pruning',
    action: 'Badger slides a brass dot divider after a legal one- to three-digit octet.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Begin four empty segments',
        value: 'The digit order stays fixed; a path holds the chosen octets.',
        detail: 'The input 25525511135 needs exactly three dots and four valid octets.',
        code: 'if len(digits)>12 { return []string{} }; res:=make([]string,0); btIP(digits,0,0,"",&res)',
        hotspot: 'Undivided digit strip',
        visual: 'Badger lays the intact 25525511135 strip beside three brass dividers.',
        x: 18,
        y: 53,
      },
      {
        id: 'segment',
        slot: 'anchor',
        label: 'Choose only legal octets',
        value: 'Try 1–3 digits, reject leading zeros and values greater than 255.',
        detail:
          'Each partial piece passes the IPv4 guard; the suffix after the third dot confirms a full address.',
        code: 'if dots==3 { if btValidIPPart(s[idx:]) { *res=append(*res,path+"."+s[idx:]) }; return }; for i:=idx;i<len(s);i++ { if i>idx&&s[idx]==\'0\' { break }; part:=s[idx:i+1]; if !btValidIPPart(part) { continue }; sep:="."; if path=="" { sep="" }; btIP(s,i+1,dots+1,path+sep+part,res) }',
        hotspot: 'Four octet chambers',
        visual: 'Badger slides a divider after a legal octet while a too-large cut jams the gate.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'File two full addresses',
        value: 'Only paths with four octets and no leftover digits become outputs.',
        detail: 'Return 255.255.11.135 and 255.255.111.35.',
        code: 'return res',
        hotspot: 'Two addressed envelopes',
        visual: 'Two full valid addresses rest on separate envelopes in the far tray.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb mail router with one unbroken 25525511135 digit strip, three movable brass dot dividers, four octet chambers, and two addressed envelopes',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'three dot dividers cut one fixed digit strip into exactly two legal four-chamber addresses while all other cuts jam at zero or 255 gates',
      means:
        'Choose four consecutive 1–3 digit segments, reject leading-zero multi-digit segments and values above 255, and emit only when the entire input is consumed.',
    },
  }),
  'imp-41-permutations': depthRoom({
    roomId: 'backtracking-integer-permutations-depth-v3-2026-10-27',
    canonicalName: 'Permutations (Integer Array)',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-integer-permutations-depth-v5-2026-10-29.png',
    turn: 'Badger swaps three numbered ore cars into the first rail slot, explores all six orders, and restores each swap.',
    performer: 'badger',
    mode: 'in-place swap-backtracking over integer array',
    action:
      'Badger swaps a candidate numbered car into the fixed rail slot and restores it after exploring.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Set a fixed position',
        value: 'The prefix before pos is already chosen; the suffix is available to swap.',
        detail: 'For [1,2,3], there are three candidates for position zero.',
        code: 'res:=make([][]int,0); nums:=make([]int,len(a)); copy(nums,a); btPerm(nums,0,&res)',
        hotspot: 'Three numbered ore cars',
        visual: 'Badger places cars 1, 2, and 3 at the first rail switch.',
        x: 18,
        y: 53,
      },
      {
        id: 'swap',
        slot: 'anchor',
        label: 'Swap and restore',
        value: 'Each remaining car is swapped into pos, explored, then swapped back.',
        detail: 'Restoring the array lets sibling branches begin from the same state.',
        code: 'if idx==len(a) { row:=make([]int,len(a)); copy(row,a); *res=append(*res,row); return }; for i:=idx;i<len(a);i++ { a[idx],a[i]=a[i],a[idx]; btPerm(a,idx+1,res); a[idx],a[i]=a[i],a[idx] }',
        hotspot: 'Fixed-position swap lever',
        visual: 'Badger moves a numbered ore car into a fixed slot then restores it.',
        x: 50,
        y: 52,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'Copy all six train orders',
        value: 'A complete fixed prefix is one integer-array permutation.',
        detail: 'Return all six orders of [1,2,3], each once.',
        code: 'return res',
        hotspot: 'Six finished train sidings',
        visual: 'Six distinct three-car trains stand in the far sidings.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb rail switchyard with three numbered miniature ore cars 1, 2, 3, a fixed-position swap lever, and six finished train orders',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'the same three physical ore cars make six orders while every branch returns the cars to their original positions before the next swap',
      means:
        'At position pos, swap each remaining element into pos, recurse, then swap it back; copy the full array at pos==n.',
    },
  }),
  'imp-42-cartesian-product-of-multiple-arrays': depthRoom({
    roomId: 'backtracking-cartesian-product-multiple-arrays-depth-v3-2026-10-27',
    canonicalName: 'Cartesian Product of Multiple Arrays',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-cartesian-product-multiple-arrays-depth-v5-2026-10-29.png',
    turn: 'Six shelf paths reach the stamp, but Badger admits only four distinct ordered parcels.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'destiny',
        role: 'support',
        mode: 'duplicate-key recursive guard',
        action:
          'Destiny peers from the boarded side door beside the stopped second 1-3-5 parcel; the seen-key guard returns before copying it.',
      },
    ],
    mode: 'DFS Cartesian product with tuple-key deduplication',
    action: 'Badger places a 3 tile onto a parcel already holding a 1.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start an empty tuple',
        value: 'The path will take exactly one string element from each list.',
        detail: 'For [[1,1,2],[3,4],[5]], six source paths produce four distinct tuples.',
        code: 'res := make([][]string, 0); seen := make(map[string]bool); btPermLists(lists, []string{}, &res, seen)',
        hotspot: 'Three ordered shelves',
        visual: 'The first shelf visibly offers two identical 1 tiles and a 2 tile.',
        x: 22,
        y: 34,
      },
      {
        id: 'choose',
        slot: 'anchor',
        label: 'Advance one shelf per choice',
        value:
          'Each recursive call consumes one shelf and extends the parcel with exactly one tile.',
        detail: 'Both first-shelf 1 tiles can lead to the same later 1-3-5 parcel.',
        code: 'for _, s := range lists[0] { btPermLists(lists[1:], append(path, s), res, seen) }',
        hotspot: 'One-from-each tongs and key stamp',
        visual: 'Badger places one 3 tile onto the parcel already holding 1.',
        x: 44,
        y: 50,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'Reject a repeated completed parcel',
        value: 'The length-prefixed path key prevents a second copy of the same tuple.',
        detail: 'Return [1,3,5], [1,4,5], [2,3,5], [2,4,5].',
        code: 'if len(lists) == 0 { key := btPathKey(path); if seen[key] { return }; seen[key] = true; row := make([]string, len(path)); copy(row, path); *res = append(*res, row); return }; key += strconv.Itoa(len(s)) + ":" + s + ";"',
        hotspot: 'Four unique parcels',
        visual:
          'Four distinct parcels remain on the shelf while the second 1-3-5 is stopped beside the stamp.',
        x: 81,
        y: 48,
      },
    ],
    probe: {
      room: 'a catacomb parcel-packing line with shelves [1,1,2], [3,4], [5], a key stamp, four unique parcels, and a stopped duplicate',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'six complete shelf paths yield only four finished parcels because the repeated 1 leads to duplicate tuples',
      means:
        'Consume one list per recursive step; at the base case, use a length-prefixed path key to copy each distinct tuple only once.',
    },
  }),
  'imp-43-permutations': depthRoom({
    roomId: 'backtracking-string-permutations-depth-v3-2026-10-27',
    canonicalName: 'Permutations (String)',
    domain: 'DFS and Backtracking',
    imagePath:
      '/assets/memory-scene-previews/backtracking-string-permutations-buffer-v5-2026-10-29.png',
    turn: 'Badger swaps a,b,c letter tiles through a printing press and hangs six distinct three-letter slips.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'string permutation',
        action:
          'Buffer holds a c tile beside the a, b, c input row while Badger swaps and prints permutations.',
      },
    ],
    mode: 'byte-slice swap-backtracking for string permutations',
    action: 'Badger swaps one lowercase letter tile into the next fixed printing slot.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Make a mutable letter row',
        value: 'A byte slice lets the next letter move into a fixed position.',
        detail: 'For s=abc, all three distinct lowercase letters must appear in each output.',
        code: 'res:=make([]string,0); path:=[]byte(str); btPermStr(path,0,len(path)-1,&res)',
        hotspot: 'a,b,c letter tiles',
        visual: 'Badger lays the three lowercase tiles in the press.',
        x: 18,
        y: 53,
      },
      {
        id: 'swap',
        slot: 'anchor',
        label: 'Swap into the next slot',
        value: 'Each remaining byte visits the low slot; swap back before trying a sibling.',
        detail: 'The string contract returns printed strings, not integer arrays.',
        code: 'if low==high { *res=append(*res,string(path)); return }; for i:=low;i<=high;i++ { path[low],path[i]=path[i],path[low]; btPermStr(path,low+1,high,res); path[low],path[i]=path[i],path[low] }',
        hotspot: 'Fixed-left-slot letter press',
        visual: 'Badger swaps two letter tiles then resets the row for the next print.',
        x: 50,
        y: 52,
      },
      {
        id: 'collect',
        slot: 'turn',
        label: 'Dry six completed strings',
        value: 'Each full byte-row is converted to a distinct output string.',
        detail: 'Return abc, acb, bac, bca, cba, cab.',
        code: 'return res',
        hotspot: 'Six printed slips',
        visual: 'Six distinct three-letter slips dry in the far alcove.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb word-printing press with three lowercase letter tiles a,b,c, a fixed-left-slot swap lever, and six distinct three-letter slips',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'the same three letter tiles yield six different words while every swap is undone before the next print',
      means:
        'Convert the string to a mutable byte slice; at each low position swap each remaining byte into that slot, recurse, copy a complete string, then swap back.',
    },
  }),
  'imp-44-word-search': depthRoom({
    roomId: 'backtracking-word-search-depth-v3-2026-10-27',
    canonicalName: 'Word Search',
    domain: 'Grid DFS',
    imagePath: '/assets/memory-scene-previews/backtracking-word-search-depth-v5-2026-10-29.png',
    turn: 'Badger follows ABCCED through adjacent mosaic tiles, temporarily covers visited letters, then restores the board.',
    performer: 'badger',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'witness',
        mode: 'temporary visited-cell marker',
        action: 'Buffer watches Badger cap a matched tile and restore it after backtracking.',
      },
    ],
    mode: 'in-place four-direction grid DFS with restoration',
    action:
      'Badger caps one matched tile with a temporary visited marker, explores neighbors, and lifts it again.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start from every board cell',
        value: 'Every cell may begin the word; the reference assumes a nonempty board.',
        detail: 'The sample board has rows ABCE, SFCS, ADEE and target ABCCED.',
        code: 'm,n:=len(board),len(board[0]); for r:=0;r<m;r++ { for c:=0;c<n;c++ { if btWordSearch(board,word,m,n,r,c,0) { return true } } }',
        hotspot: 'Three-by-four letter mosaic',
        visual: 'Badger surveys the 3×4 mosaic before choosing a starting A.',
        x: 18,
        y: 53,
      },
      {
        id: 'walk',
        slot: 'anchor',
        label: 'Mark, explore, restore',
        value: 'A matched tile is temporarily marked so the current path cannot reuse it.',
        detail:
          'Only horizontal or vertical neighbors are legal; restore the tile even after a successful branch.',
        code: "if idx==len(word) { return true }; if r<0||r>=m||c<0||c>=n||board[r][c]!=word[idx] { return false }; tmp:=board[r][c]; board[r][c]='#'; found:=btWordSearch(board,word,m,n,r+1,c,idx+1)||btWordSearch(board,word,m,n,r-1,c,idx+1)||btWordSearch(board,word,m,n,r,c+1,idx+1)||btWordSearch(board,word,m,n,r,c-1,idx+1); board[r][c]=tmp; return found",
        hotspot: 'Temporary visited cap',
        visual: 'Badger caps the current letter while following a matching adjacent tile.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Return found or exhausted',
        value: 'Return true once one complete adjacent path is found; otherwise false.',
        detail: 'ABCCED returns true; ABCB on the same board returns false.',
        code: 'return false',
        hotspot: 'Completed route and restored board',
        visual: 'The far route spells ABCCED while every mosaic letter is visible again.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb mosaic floor with a 3×4 letter grid, a glowing ABCCED breadcrumb route, a temporary visited cap, and a restore brush',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'Badger spells ABCCED by stepping to adjacent tiles but each tile recovers its original letter after his path retreats',
      means:
        'Prune a mismatched or out-of-bounds cell; mark a matched cell temporarily, search four orthogonal neighbors, restore the cell on return.',
    },
  }),
  'n-queens': depthRoom({
    roomId: 'backtracking-n-queens-depth-v3-2026-10-27',
    canonicalName: 'N-Queens',
    domain: 'DFS and Backtracking',
    imagePath: '/assets/memory-scene-previews/backtracking-n-queens-depth-v5-2026-10-29.png',
    turn: 'Badger tries columns left to right on a 4×4 board and seals the first safe placement [1,3,0,2].',
    performer: 'badger',
    mode: 'row-by-row DFS scanning earlier queens for column and diagonal conflicts',
    action:
      'Badger places a queen, checks crossing strings, and removes it when a later row fails.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Keep earlier queen positions',
        value: 'One queen is placed per row; each candidate is checked against earlier rows.',
        detail: 'For n=4, the first row begins with column zero, then advances left to right.',
        code: 'queens:=make([]int,n); for i:=range queens { queens[i]=-1 }; safe:=func(row,col int)bool { for r:=0;r<row;r++ { c:=queens[r]; if c==col||abs(c-col)==abs(r-row) { return false } }; return true }; var place func(row int)bool',
        hotspot: 'Four-by-four guarded board',
        visual: 'Badger sets four queen pieces beside the empty guarded board.',
        x: 18,
        y: 53,
      },
      {
        id: 'place',
        slot: 'anchor',
        label: 'Try columns left to right',
        value:
          'A choice is legal only if no earlier queen shares its column or diagonal; undo failed placements.',
        detail: 'For an earlier row r, reject c==col or abs(c-col)==abs(r-row).',
        code: 'place=func(row int)bool { if row==n { return true }; for col:=0;col<n;col++ { if safe(row,col) { queens[row]=col; if place(row+1) { return true }; queens[row]=-1 } }; return false }',
        hotspot: 'Column and diagonal guard strings',
        visual: 'Badger rejects a crossed square and moves a queen to the next free column.',
        x: 50,
        y: 52,
      },
      {
        id: 'first',
        slot: 'turn',
        label: 'Seal the first full board',
        value: 'Ascending-column DFS makes the first full placement lexicographically smallest.',
        detail: 'For n=4, return columns [1,3,0,2] and true; n=2 or n=3 returns null and false.',
        code: 'if place(0) { return queens,true }; return nil,false',
        hotspot: 'First-solution seal',
        visual: 'Four safe queens stand at row columns 1,3,0,2 beneath a success seal.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a catacomb chessboard vault with a 4×4 stone board, four carved queens, column and diagonal laser-string guards, and a first-solution seal',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'four queens occupy four rows without sharing a column or diagonal, and the first successful row-by-row placement is already lexicographically smallest',
      means:
        'Place one queen per row, try columns left to right, compare each candidate to earlier queens for shared column or diagonal, and undo failed choices; the first complete DFS path is lexicographically smallest.',
    },
  }),
};
