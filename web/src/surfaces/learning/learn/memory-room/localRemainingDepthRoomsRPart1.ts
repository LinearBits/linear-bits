import type { DepthRoom } from './localAuthorBeastDepthRooms';
import { depthRoom } from './localRemainingDepthRoomsBuilders';

export const remainingDepthRoomsRPart1: Readonly<Record<string, DepthRoom>> = {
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
};
