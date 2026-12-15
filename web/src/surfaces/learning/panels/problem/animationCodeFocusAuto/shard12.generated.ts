/**
 * Code-focus patterns for the prep-tier problem library, shard 12 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-0-03-find-shortest-path-with-bfs': {
    INIT: [
      '^\\s*dist\\s*:=\\s*make\\(',
      '^\\s*dist\\s*=\\s*\\[-1\\]',
      'int\\[\\]\\s+dist\\s*=\\s*new\\b',
    ],
    SEED: ['\\bq\\s*:?=.*\\bsrc\\b', '\\bq\\.add\\(src\\)'],
    VISIT: ['\\bv\\s*:?=\\s*q(?:\\[0\\]|\\.popleft\\(\\)|\\.poll\\(\\))'],
    ENQUEUE: ['dist\\[nb\\]\\s*=\\s*dist\\[v\\]\\s*\\+\\s*1'],
    REACH: ['if\\s*\\(?\\s*v\\s*==\\s*dest\\b'],
    REBUILD: [
      { when: '^Start the path', then: ['\\bat\\s*:?=\\s*dest\\b'] },
      '\\bat\\s*=\\s*pred\\[at\\]',
    ],
    REVERSE: ['for\\s+i,\\s*j\\s*:=\\s*0', 'path\\.reverse\\(\\)', 'int\\[\\]\\s+out\\s*=\\s*new'],
    DONE: [
      { when: 'never reached|no path', then: ['return\\s+(?:nil|None|null)\\b'] },
      'return\\s+(?:path|out)\\b',
    ],
  },
  'imp-22-find-degree-of-vertex': {
    INIT: [
      'func\\s+findDegreeOfVertexUndirected\\(|def\\s+find_degree_of_vertex_undirected\\(|\\bint\\s+findDegreeOfVertexUndirected\\(',
    ],
    ROW: ['return\\s+(?:len\\(adj\\[v\\]\\)|adj\\[v\\]\\.length)'],
    EDGE: ['return\\s+(?:len\\(adj\\[v\\]\\)|adj\\[v\\]\\.length)'],
    DONE: ['return\\s+(?:len\\(adj\\[v\\]\\)|adj\\[v\\]\\.length)'],
  },
  'imp-54-find-peak-element': {
    INIT: ['\\blow,\\s*high\\s*:?=\\s*0\\b|\\blow\\s*=\\s*0,\\s*high\\s*='],
    MID: ['\\bmid\\s*:?=\\s*low\\b'],
    RIGHT: ['\\blow\\s*=\\s*mid\\s*\\+\\s*1\\b'],
    LEFT: ['\\bhigh\\s*=\\s*mid\\b'],
    DONE: ['^\\s*return\\s+low\\b'],
  },
  'imp-60-coin-change-ii': {
    INIT: [
      { when: '^Guard first', then: ['if\\s*\\(?\\s*n\\s*==\\s*0\\b'] },
      '\\bdp\\s*:?=\\s*(?:make\\(|\\[0\\])|long\\[\\]\\s*dp\\s*=\\s*new',
    ],
    BASE: ['\\bdp\\[0\\]\\s*=\\s*1\\b'],
    COIN: ['^\\s*for\\s*(?:_,\\s*coin\\s*:=\\s*range|coin\\s+in\\s+coins|\\(\\s*int\\s+coin\\s*:)'],
    FILL: ['\\bdp\\[i\\]\\s*\\+=\\s*dp\\[i\\s*-\\s*coin\\]'],
    DONE: [
      { when: '^Return 1:', then: [['if\\s*\\(?\\s*n\\s*==\\s*0\\b', 'return\\s+1\\b']] },
      'return\\s+dp\\[n\\]',
    ],
  },
  'imp-61-edit-distance': {
    INIT: ['^\\s*dp\\s*:?=\\s*(?:make\\(|\\[\\[)', '\\[\\]\\s*dp\\s*=\\s*new\\b'],
    BASE: [
      { when: 'deletion', then: ['dp\\[i\\]\\[0\\]\\s*=\\s*i\\b'] },
      { when: 'insertion', then: ['dp\\[0\\]\\[j\\]\\s*=\\s*j\\b'] },
    ],
    FILL: [
      { when: '!=', then: ['dp\\[i\\]\\[j\\]\\s*=\\s*1\\s*\\+'] },
      { when: '==', then: ['dp\\[i\\]\\[j\\]\\s*=\\s*dp\\[i\\s*-\\s*1\\]\\[j\\s*-\\s*1\\]'] },
    ],
    DONE: ['return\\s+dp\\[m\\]\\[n\\]'],
  },
  'imp-82-regular-expression-matching': {
    INIT: [
      '^\\s*memo\\s*:=\\s*make\\(',
      '^\\s*memo\\s*=\\s*\\[\\[',
      '^\\s*int\\[\\]\\[\\]\\s+memo\\s*=',
    ],
    MEMO: ['^\\s*return\\s+memo\\[i\\]\\[j\\]\\s*==\\s*1\\b'],
    STAR: ["p\\[j\\s*\\+\\s*1\\]\\s*==\\s*'\\*'|p\\.charAt\\(j\\s*\\+\\s*1\\)\\s*==\\s*'\\*'"],
    SOLVED: [
      { when: 'both used up', then: ['^\\s*res\\s*=\\s*[Tt]rue\\b'] },
      { when: 'pattern is used up but', then: ['^\\s*res\\s*=\\s*[Ff]alse\\b'] },
      { when: "No '\\*' follows", then: ['^\\s*(?:boolean\\s+)?match\\s*:?=\\s*i\\s*<'] },
      { when: '= true\\.$', then: ['^\\s*memo\\[i\\]\\[j\\]\\s*=\\s*(?:1\\b|res\\b)'] },
      {
        when: '= false\\.$',
        then: ['^\\s*memo\\[i\\]\\[j\\]\\s*=\\s*(?:0\\b|1 if res\\b|res\\b)'],
      },
    ],
    EAT: ['(?:btIsMatch|_bt_is_match)\\(s,\\s*p,\\s*i\\s*\\+\\s*1,\\s*j,\\s*memo\\)'],
    DONE: ['^\\s*return\\s+(?:btIsMatch|_bt_is_match)\\(s,\\s*p,\\s*0,\\s*0\\b'],
    STEP: ['^\\s*res\\s*=\\s*match\\s*(?:&&|and)\\s'],
  },
  'imp-85-valid-palindrome-iii': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make\\(|\\[1\\]|new\\s+long\\b)'],
    BASE: ['\\bdp\\[i\\]\\s*=\\s*1\\b', '\\bdp\\s*=\\s*\\[1\\]\\s*\\*'],
    SKIP: [
      { when: 'dp\\[j\\] takes dp\\[j−1\\]', then: ['^\\s*dp\\[j\\]\\s*=\\s*dp\\[j\\s*-\\s*1\\]'] },
      '(?:else\\s+if|elif)\\s*\\(?\\s*dp\\[j\\s*-\\s*1\\]\\s*>\\s*dp\\[j\\]',
    ],
    MATCH: ['dp\\[j\\]\\s*=\\s*prev\\s*\\+\\s*2\\b'],
    DONE: ['return\\s+n\\s*-\\s*dp\\[n\\s*-\\s*1\\]'],
  },
  'prep-arrays-find-duplicate-and-missing': {
    INIT: ['xorAll\\s*:=\\s*0\\b', 'xorAll\\s*=\\s*0\\b'],
    XOR_RANGE: ['xorAll\\s*\\^=\\s*i\\b'],
    XOR_NUMS: ['xorAll\\s*\\^=\\s*v\\b'],
    RIGHT_BIT: ['rightBit\\s*:?=\\s*xorAll\\s*&\\s*-xorAll'],
    BUCKET_RANGE: [
      { when: 'bucket X', then: ['x\\s*\\^=\\s*i\\b'] },
      { when: 'bucket Y', then: ['y\\s*\\^=\\s*i\\b'] },
    ],
    BUCKET_NUMS: [
      { when: 'bucket X', then: ['x\\s*\\^=\\s*v\\b'] },
      { when: 'bucket Y', then: ['y\\s*\\^=\\s*v\\b'] },
    ],
    SCAN: ['^\\s*if\\s*\\(?\\s*(?:v\\s*==\\s*x\\b|x in nums\\b)'],
    DECIDE: [
      {
        when: 'never occurs',
        then: ['return\\s+y\\s*,\\s*x\\b', 'return\\s+new\\s+long\\[\\]\\{y'],
      },
      {
        when: 'occurs in the array',
        then: ['return\\s+x\\s*,\\s*y\\b', 'return\\s+new\\s+long\\[\\]\\{x'],
      },
      '^\\s*if\\s*\\(?\\s*(?:v\\s*==\\s*x\\b|x in nums\\b)',
    ],
    DONE: [
      {
        when: '^Answer: \\d*[13579] is the duplicate and \\d*[02468] is the missing',
        then: ['return\\s+x\\s*,\\s*y\\b', 'return\\s+new\\s+long\\[\\]\\{x'],
      },
      'return\\s+y\\s*,\\s*x\\b',
      'return\\s+new\\s+long\\[\\]\\{y',
    ],
  },
  'prep-arrays-max-product-of-subarray': {
    INIT: ['best\\s*:=\\s*nums\\[0\\]', 'best\\s*=.*nums\\[0\\]'],
    EXTEND: [
      'hi,\\s*lo\\s*:=\\s*curMax\\*v,\\s*curMin\\*v',
      'high\\s*=\\s*max\\(value,\\s*high\\s*\\*\\s*value\\)',
      'high\\s*=\\s*Math\\.max\\(value,\\s*high\\s*\\*\\s*value\\)',
    ],
    PICK: [
      'curMax\\s*=\\s*max\\(v,\\s*hi,\\s*lo\\)',
      'low\\s*=\\s*min\\(value,\\s*low\\s*\\*\\s*value\\)',
      'low\\s*=\\s*Math\\.min\\(value,\\s*low\\s*\\*\\s*value\\)',
    ],
    BEST: [
      'best\\s*=\\s*curMax\\b',
      'best\\s*=\\s*max\\(best,\\s*high\\)',
      'best\\s*=\\s*Math\\.max\\(best,\\s*high\\)',
    ],
    SWAP: [
      'curMax,\\s*curMin\\s*=\\s*curMin,\\s*curMax',
      'high,\\s*low\\s*=\\s*low,\\s*high',
      'int\\s+swap\\s*=\\s*high',
    ],
    KEEP: [
      'if\\s+curMax\\s*>\\s*best',
      'best\\s*=\\s*max\\(best,\\s*high\\)',
      'best\\s*=\\s*Math\\.max\\(best,\\s*high\\)',
    ],
    DONE: ['return\\s+best\\b'],
  },
  'prep-arrays-max-profit-selling-stocks': {
    INIT: ['minP,\\s*best\\s*:=', 'minP,\\s*best\\s*=\\s*\\(', 'minP\\s*=\\s*Long\\.MAX_VALUE'],
    NEW_MIN: ['minP\\s*=\\s*p\\b'],
    NO_GAIN: ['p\\s*-\\s*minP\\s*>\\s*best'],
    KEEP_MIN: ['p\\s*<\\s*minP\\b'],
    NEW_BEST: ['best\\s*=\\s*p\\s*-\\s*minP'],
    DONE: ['return\\s+best\\b'],
  },
  'prep-design-find-servers-that-handled-most-number-of-requests': {
    INIT: [
      'busy\\s*:=\\s*&srvHeap\\{\\}',
      '^\\s*busy\\s*(?::[^=]*)?=\\s*\\[\\]',
      'PriorityQueue<int\\[\\]>\\s+busy\\s*=',
    ],
    ASSIGN: ['handled\\[server\\](?:\\+\\+|\\s*\\+=\\s*1)'],
    RELEASE: ['heap\\.Pop\\(busy\\)|heapq\\.heappop\\(busy\\)|busy\\.remove\\(\\)'],
    SKIP: ['\\bcontinue\\b'],
    DONE: ['return\\s+result\\b', 'return\\s+\\[server'],
  },
  'prep-design-guess-the-word': {
    INIT: [
      'cands\\s*:=\\s*append\\(\\[\\]string\\{\\},\\s*words',
      'candidates\\s*=\\s*list\\(words\\)',
      'List<String>\\s*candidates\\s*=\\s*new ArrayList',
    ],
    PICK: [
      '\\bguess,\\s*fewest\\s*=\\s*option\\b',
      '\\bguess\\s*=\\s*min\\(candidates',
      '^\\s*guess\\s*=\\s*option\\s*;',
    ],
    WIN: [
      'if\\s+m\\s*==\\s*len\\(guess\\)',
      'if\\s+score\\s*==\\s*len\\(guess\\)',
      'if\\s*\\(score\\s*==\\s*guess\\.length\\(\\)\\)',
    ],
    DONE: [['if\\s+(?:m|score)\\s*==\\s*len\\(guess\\)', '^\\s*return\\s*$'], 'return\\s+true;'],
    GUESS: ['\\bmaster\\.[Gg]uess\\(guess\\)', '\\bscore\\s*=\\s*matches\\(guess,\\s*secret\\)'],
    FILTER: [
      '\\bmatch\\(w,\\s*guess\\)\\s*==\\s*m\\b',
      'candidates\\s*=\\s*\\[word for word in candidates',
      'candidates\\.removeIf\\(',
    ],
  },
  'prep-linked-lists-deep-copy-random-pointers': {
    INIT: ['seen\\s*:=\\s*map\\[', 'seen\\s*=\\s*\\{\\}', 'seen\\s*=\\s*new IdentityHashMap'],
    CLONE: [
      'c\\s*:=\\s*&RandomNode\\{',
      'c\\s*=\\s*RandomNode\\(n\\.val\\)',
      'c\\s*=\\s*new RandomNode\\(n\\.val\\)',
    ],
    FOLLOW_NEXT: ['c\\.[Nn]ext\\s*=\\s*clone\\(n\\.[Nn]ext'],
    NIL: ['if\\s+n\\s*==\\s*nil', 'if\\s+n\\s+is\\s+None', 'if\\s*\\(\\s*n\\s*==\\s*null\\s*\\)'],
    FOLLOW_RANDOM: ['c\\.[Rr]andom\\s*=\\s*clone\\(n\\.[Rr]andom'],
    CACHE_HIT: ['return\\s+c\\b'],
    DONE: ['return\\s+clone\\(head'],
  },
  'prep-math-fibonacci-number': {
    INIT: ['prev\\s*,\\s*cur\\s*:?=\\s*', '\\bprev\\s*=\\s*0,\\s*cur\\s*=\\s*1\\b'],
    SEED: ['prev\\s*,\\s*cur\\s*:?=\\s*', '\\bprev\\s*=\\s*0,\\s*cur\\s*=\\s*1\\b'],
    STEP: ['prev\\s*\\+\\s*cur\\b'],
    DONE: ['return\\s+cur\\b'],
    CHECK: ['n\\s*<=\\s*1\\b'],
    BASE: ['return\\s+n\\b'],
  },
  'prep-math-is-odd-number': {
    INIT: ['n\\s*&\\s*1'],
    SHOW_BITS: ['n\\s*&\\s*1'],
    READ_LOW: ['n\\s*&\\s*1'],
    MASK: ['n\\s*&\\s*1'],
    DECIDE: ['n\\s*&\\s*1'],
  },
  'prep-math-k-closest-points-to-origin': {
    INIT: ['sort\\.Slice\\(', '\\.sort\\(key=cmp_to_key', 'Arrays\\.sort\\('],
    DIST: ['points\\[i\\]\\[0\\]\\*points\\[i\\]\\[0\\]', 'a\\[0\\]\\s*\\*\\s*a\\[0\\]'],
    SELECT: ['sort\\.Slice\\(', '\\.sort\\(key=cmp_to_key', 'Arrays\\.sort\\('],
    COMPARE: ['points\\[j\\]\\[0\\]', 'da\\s*<\\s*db', 'Long\\.compare\\('],
    SWAP: ['sort\\.Slice\\(', '\\.sort\\(key=cmp_to_key', 'Arrays\\.sort\\('],
    LOCK: ['sort\\.Slice\\(', '\\.sort\\(key=cmp_to_key', 'Arrays\\.sort\\('],
    DONE: ['return\\s+points\\[:k\\]', 'return\\s+Arrays\\.copyOfRange\\('],
  },
  'prep-math-minimum-cost-to-set-cooking-time': {
    INIT: ['targetSeconds\\s*/\\s*60', 'targetSeconds\\s*//\\s*60'],
    CAND_A: ['c1\\s*:?=\\s*costOf'],
    PUSH: ['cost\\s*\\+=\\s*pushCost'],
    MOVE: ['cost\\s*\\+=\\s*moveCost'],
    DONE_A: ['return\\s+cost\\b'],
    CAND_B: ['c2\\s*:?=\\s*costOf'],
    DONE_B: ['return\\s+cost\\b'],
    RESULT: ['c1\\s*<\\s*c2'],
  },
  'prep-matrices-search-a-2d-matrix-ii': {
    INIT: [
      'r,\\s*c\\s*:=\\s*0,\\s*n\\s*-\\s*1',
      'r,\\s*c\\s*=\\s*0,\\s*n\\s*-\\s*1',
      'int\\s+r\\s*=\\s*0,\\s*c\\s*=\\s*n\\s*-\\s*1',
    ],
    LOOK: ['matrix\\[r\\]\\[c\\]\\s*==\\s*target'],
    LEFT: ['\\bc--', 'c\\s*-=\\s*1'],
    DOWN: ['\\br\\+\\+', 'r\\s*\\+=\\s*1'],
    FOUND: ['return\\s+true\\b', 'return\\s+True\\b'],
    DONE: ['return\\s+false\\b', 'return\\s+False\\b'],
  },
  'prep-matrices-search-in-sorted-matrix': {
    INIT: [
      'i,\\s*j\\s*:=\\s*0,\\s*len\\(mat\\[0\\]\\)\\s*-\\s*1',
      'i,\\s*j\\s*=\\s*0,\\s*len\\(mat\\[0\\]\\)\\s*-\\s*1',
      'int\\s+i\\s*=\\s*0,\\s*j\\s*=\\s*mat\\[0\\]\\.length\\s*-\\s*1',
    ],
    LOOK: ['mat\\[i\\]\\[j\\]\\s*==\\s*key'],
    DOWN: ['\\bi\\+\\+', 'i\\s*\\+=\\s*1'],
    LEFT: ['\\bj--', 'j\\s*-=\\s*1'],
    FOUND: [
      'return\\s+\\[2\\]int\\{i,\\s*j\\}',
      'return\\s+\\(i,\\s*j\\)',
      'return\\s+new\\s+long\\[\\]\\{i,\\s*j\\}',
    ],
    DONE: [
      '^\\treturn \\[2\\]int\\{-1, -1\\}',
      '^ {4}return \\(-1, -1\\)',
      '^ {8}return new long\\[\\]\\{-1, -1\\};',
    ],
  },
  'prep-sorting-the-number-of-weak-characters-in-the-game': {
    INIT: ['sort\\.Slice\\(properties', 'properties\\.sort\\(key=', 'Arrays\\.sort\\(properties'],
    SELECT: ['sort\\.Slice\\(properties', 'properties\\.sort\\(key=', 'Arrays\\.sort\\(properties'],
    COMPARE: [
      'sort\\.Slice\\(properties',
      'properties\\.sort\\(key=',
      'Arrays\\.sort\\(properties',
    ],
    NEWBEST: [
      'sort\\.Slice\\(properties',
      'properties\\.sort\\(key=',
      'Arrays\\.sort\\(properties',
    ],
    SWAP: ['sort\\.Slice\\(properties', 'properties\\.sort\\(key=', 'Arrays\\.sort\\(properties'],
    PLACE: ['sort\\.Slice\\(properties', 'properties\\.sort\\(key=', 'Arrays\\.sort\\(properties'],
    SORTED: ['maxDef,\\s*cnt\\s*:=\\s*0,\\s*0', 'maxDef\\s*=\\s*0', 'int maxDef = 0,\\s*cnt = 0;'],
    MAXDEF: ['maxDef\\s*=\\s*p\\[1\\]'],
    WEAK: ['cnt\\+\\+', 'cnt\\s*\\+=\\s*1'],
    DONE: ['return\\s+cnt\\b'],
  },
  'prep-sorting-top-k-frequent-elements': {
    INIT: [
      'freq\\s*:=\\s*map\\[int\\]int\\{\\}',
      'freq\\s*=\\s*defaultdict\\(int\\)',
      'Map<Long,\\s*Long>\\s*freq\\s*=\\s*new\\s+HashMap<>\\(\\)',
    ],
    COUNT: ['freq\\[num\\]\\+\\+', 'freq\\[num\\]\\s*\\+=\\s*1', 'freq\\.merge\\(num'],
    BUCKETS: [
      'buckets\\[cnt\\]\\s*=\\s*append\\(buckets\\[cnt\\]',
      'buckets\\[cnt\\]\\.append\\(num\\)',
      '\\.add\\(e\\.getKey\\(\\)\\)',
    ],
    COLLECT: ['res\\s*=\\s*append\\(res,\\s*num\\)', 'res\\.append\\(num\\)', 'res\\.add\\(num\\)'],
  },
  'prep-stacks-queues-trapping-rain-water': {
    INIT: [
      'l,\\s*r\\s*:=\\s*0,\\s*len\\(height\\)-1',
      'l,\\s*r\\s*=\\s*0,\\s*len\\(height\\)\\s*-\\s*1',
      'int\\s+l\\s*=\\s*0,\\s*r\\s*=\\s*height\\.length\\s*-\\s*1',
    ],
    COMPARE: ['height\\[l\\]\\s*<\\s*height\\[r\\]'],
    WALL_L: ['maxL\\s*=\\s*height\\[l\\]', 'max_l\\s*=\\s*height\\[l\\]'],
    WATER_L: [
      'water\\s*\\+=\\s*maxL\\s*-\\s*height\\[l\\]',
      'water\\s*\\+=\\s*max_l\\s*-\\s*height\\[l\\]',
    ],
    DONE: ['return\\s+water\\b'],
    WALL_R: ['maxR\\s*=\\s*height\\[r\\]', 'max_r\\s*=\\s*height\\[r\\]'],
    WATER_R: [
      'water\\s*\\+=\\s*maxR\\s*-\\s*height\\[r\\]',
      'water\\s*\\+=\\s*max_r\\s*-\\s*height\\[r\\]',
    ],
  },
  'prep-streams-io-add-spaces-around-parentheses-in': {
    INIT: [
      'prevSpace\\s*:=\\s*true',
      'prev_space\\s*=\\s*True',
      'boolean\\s+prevSpace\\s*=\\s*true',
    ],
    PAREN: [
      'out\\.WriteByte\\(ch\\)',
      'output\\.extend\\(\\(char,\\s*" "\\)\\)',
      "output\\.append\\(ch\\)\\.append\\(' '\\)",
    ],
    CHAR: [
      ['^\\s*\\}\\s*else\\s*\\{', 'out\\.WriteByte\\(ch\\)'],
      'output\\.append\\(char\\)',
      '^\\s*output\\.append\\(ch\\);',
    ],
    PAD: [
      "WriteByte\\(' '\\)",
      'output\\.append\\(" "\\)',
      "if\\s*\\(!prevSpace\\)\\s*output\\.append\\(' '\\)",
    ],
    TRIM: ['strings\\.TrimSpace\\(', '\\.strip\\(\\)', '\\.trim\\(\\)'],
    DONE: ['strings\\.TrimSpace\\(', '\\.strip\\(\\)', '\\.trim\\(\\)'],
    SKIP: [
      [
        'else\\s+if\\s*\\(?\\s*ch\\s*==\\s*\' \'|elif\\s+char\\s*==\\s*\\" \\"',
        'if\\s*\\(?\\s*(?:!prevSpace|not\\s+prev_space)',
      ],
    ],
  },
  'prep-streams-io-file-line-iterator': {
    INIT: [
      'os\\.Open\\(path\\)',
      'open\\(path,\\s*encoding=\\"utf-8\\"\\)',
      'Files\\.newBufferedReader\\(path\\)',
    ],
    HASNEXT: [
      'it\\.parked\\s*=\\s*it\\.scanner\\.Scan\\(\\)',
      'line\\s*=\\s*self\\.file\\.readline\\(\\)',
      'parked\\s*=\\s*reader\\.readLine\\(\\)',
    ],
    NEXT: ['return\\s+it\\.scanner\\.Text\\(\\)', 'return\\s+line\\b'],
    DONE: [
      'return\\s+it\\.parked\\b',
      'return\\s+self\\.parked\\s+is\\s+not\\s+None',
      'return\\s+parked\\s*!=\\s*null',
    ],
  },
  'prep-strings-find-and-replace-in-string': {
    INIT: ['m\\s*:=\\s*map\\[int\\]op\\{\\}', 'm\\s*=\\s*\\{\\}', 'm\\s*=\\s*new HashMap'],
    MAP: [
      'm\\[idx\\]\\s*=\\s*op\\{',
      'm\\[idx\\]\\s*=\\s*\\(src,',
      'm\\.put\\(indices\\[i\\],\\s*i\\)',
    ],
    REPLACE: ['WriteString\\(o\\.tgt\\)', 'out\\s*\\+=\\s*tgt', 'out\\.write\\(tgtB\\[k\\]'],
    COPY: ['WriteByte\\(s\\[i\\]\\)', 'out\\.append\\(b\\[i\\]\\)', 'out\\.write\\(b\\[i\\]\\);'],
    DONE: [
      'return\\s+sb\\.String\\(\\)',
      "return\\s+out\\.decode\\('utf-8'\\)",
      'return\\s+new String\\(out\\.toByteArray',
    ],
    SKIP: [
      'if\\s+strings\\.HasPrefix\\(',
      'if\\s+b\\.startswith\\(',
      'matchAt\\(b,\\s*indices\\[i\\]',
    ],
  },
  'prep-strings-is-palindrome': {
    INIT: ['l,\\s*r\\s*:?=\\s*0,\\s*len\\(s\\)', 'int l\\s*=\\s*0,\\s*r\\s*=\\s*s\\.length\\(\\)'],
    SKIP_R: [
      '!isAlnum\\(s\\[r\\]\\)',
      'not\\s+_is_alnum\\(s\\[r\\]\\)',
      '!isAlnum\\(s\\.charAt\\(r\\)\\)',
    ],
    COMPARE: [
      'toLower\\(s\\[l\\]\\)\\s*!=\\s*toLower\\(s\\[r\\]\\)',
      '_to_lower\\(s\\[l\\]\\)\\s*!=\\s*_to_lower\\(s\\[r\\]\\)',
      'toLower\\(s\\.charAt\\(l\\)\\)\\s*!=\\s*toLower\\(s\\.charAt\\(r\\)\\)',
    ],
    MATCH: ['^\\t\\tl\\+\\+', '^ {8}l \\+= 1', '^ {12}l\\+\\+;'],
    DONE: ['return\\s+true\\b', 'return\\s+True\\b'],
    MISMATCH: ['return\\s+false\\b', 'return\\s+False\\b'],
    SKIP_L: [
      '!isAlnum\\(s\\[l\\]\\)',
      'not\\s+_is_alnum\\(s\\[l\\]\\)',
      '!isAlnum\\(s\\.charAt\\(l\\)\\)',
    ],
  },
  'prep-arrays-jump-game--bottom-up-reachability': {
    INIT: ['reachable\\s*:?=\\s*(?:make\\(|\\[False\\]|new\\s+boolean)'],
    SEED: [
      'reachable\\[(?:len\\(nums\\)\\s*-\\s*1|-1|nums\\.length\\s*-\\s*1)\\]\\s*=\\s*(?:true|True)',
    ],
    FURTHEST: ['\\bfurthest\\s*:?=\\s*(?:index|min|\\(int\\))'],
    DIRECT: ['reachable\\[index\\]\\s*=\\s*(?:true|True)'],
    LOOK: ['if\\s*\\(?\\s*reachable\\[next'],
    HIT: [['if\\s*\\(?\\s*reachable\\[next', 'reachable\\[index\\]\\s*=\\s*(?:true|True)']],
    DEAD: ['for\\s*\\(?\\s*(?:int\\s+)?next(?:_index)?\\b'],
    DONE: ['return\\s+reachable\\[0\\]'],
  },
  'imp-10-word-ladder--bidirectional-bfs': {
    INIT: [
      {
        when: 'is not in it',
        then: [
          'if !words\\[endWord\\]',
          'if end_word not in words',
          'if \\(!words\\.contains\\(endWord\\)\\)',
        ],
      },
      'words := make\\(map\\[string\\]bool',
      'words = set\\(word_list\\)',
      'Set<String> words = new HashSet<>\\(wordList\\)',
    ],
    SAME: [
      ['beginWord == endWord|begin_word == end_word|beginWord\\.equals\\(endWord\\)', 'return 1'],
    ],
    SEED: [
      'front := map\\[string\\]bool\\{beginWord: true\\}',
      'front = \\{begin_word\\}',
      'front\\.add\\(beginWord\\);',
    ],
    SWAP: ['front, back = back, front', 'Set<String> swap = front;'],
    LEVEL: [
      'next := make\\(map\\[string\\]bool\\)',
      'next_front = set\\(\\)',
      'Set<String> nextFront = new HashSet',
    ],
    EXPAND: [
      'letters := \\[\\]byte\\(word\\)',
      'letters = list\\(word\\)',
      'char\\[\\] letters = word\\.toCharArray\\(\\)',
    ],
    FOUND: ['return steps \\+ 1'],
    ADD: [
      'next\\[candidate\\] = true',
      'next_front\\.add\\(candidate\\)',
      'nextFront\\.add\\(candidate\\)',
    ],
    ADVANCE: ['^\\s*front = next(_front|Front)?;?$'],
    DONE: [
      {
        when: 'before any search',
        then: [
          [
            'if !words\\[endWord\\]|if end_word not in words|if \\(!words\\.contains\\(endWord\\)\\)',
            'return 0',
          ],
        ],
      },
      ['steps\\+\\+|steps \\+= 1', '^\\s*return 0;?$'],
    ],
  },
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati--remaining-budget-dominance': {
    INIT: [
      {
        when: 'single cell',
        then: ['if rows == 1 (&&|and) columns == 1', 'if \\(rows == 1 && columns == 1\\)'],
      },
      'best := make\\(\\[\\]\\[\\]int, rows\\)',
      'best = \\[\\[-1\\] \\* columns',
      'int\\[\\]\\[\\] best = new int\\[rows\\]\\[columns\\]',
    ],
    SEED: ['queue := \\[\\]state\\{\\{row: 0', '^\\s*best\\[0\\]\\[0\\] = k;?$'],
    POP: [
      'current := queue\\[head\\]',
      'row, column, remaining, steps = queue\\.popleft\\(\\)',
      'int\\[\\] current = queue\\.remove\\(\\)',
    ],
    PRUNE: [['remaining <= best\\[next_?[rR]ow\\]\\[next_?[cC]olumn\\]', '^\\s*continue;?$']],
    GOAL: ['return steps \\+ 1', 'return current\\[3\\] \\+ 1'],
    PUSH: [
      'queue = append\\(queue, state\\{',
      'queue\\.append\\(\\(next_row',
      'queue\\.add\\(new int\\[\\] \\{nextRow',
    ],
    DONE: [{ when: 'Start equals goal', then: ['^\\s*return 0;?$'] }, '^\\s*return -1;?$'],
  },
  'imp-15-find-all-possible-recipes-from-given-supplies--fixed-point-availability-scan': {
    INIT: [
      '^\\s*available\\s*:=\\s*make\\(',
      '^\\s*available\\s*=\\s*set\\(supplies\\)',
      '^\\s*Set<String>\\s+available\\s*=',
    ],
    PASS: ['^\\s*changed\\s*=\\s*(?:false|False);?\\s*$'],
    SKIP: ['^\\s*if\\s*\\(?\\s*prepared\\[index\\]'],
    MISSING: [
      'if\\s*!available\\[ingredient\\]',
      'ingredient in available for ingredient',
      'if\\s*\\(!available\\.contains\\(ingredient\\)\\)',
    ],
    PREPARE: ['^\\s*prepared\\[index\\]\\s*=\\s*(?:true|True)'],
    DONE: ['^\\s*return\\s+result;?\\s*$'],
  },
  'imp-59-coin-change--top-down-memoization': {
    INIT: [
      '^\\s*memo\\s*:=\\s*map\\[',
      '^\\s*memo\\s*=\\s*\\{\\}',
      'int\\s+answer\\s*=\\s*minCoins\\(coins,\\s*amount,\\s*inf,\\s*new',
    ],
    BASE: ['^\\s*return\\s+0;?\\s*$'],
    HIT: ['^\\s*return\\s+v\\s*$', '^\\s*return\\s+memo\\[remaining\\]', '^\\s*return\\s+cached;'],
    ENTER: ['^\\s*(?:int\\s+)?best\\s*:?=\\s*inf\\b'],
    SKIP: ['^\\s*if\\s+c\\s*<=\\s*a\\b', '^\\s*return\\s+inf;?\\s*$'],
    TRY: ['(?:sub\\s*:=\\s*btCoinChange|previous\\s*=\\s*min_?[cC]oins)\\('],
    BETTER: ['^\\s*best\\s*=\\s*(?:sub|previous)\\s*\\+\\s*1'],
    NOGAIN: [
      '^\\s*if\\s*\\(?\\s*(?:sub\\s*!=\\s*inf\\s*&&\\s*)?(?:sub|previous)\\s*\\+\\s*1\\s*<\\s*best',
    ],
    STORE: [
      'memo\\[a\\]\\s*=\\s*best',
      'memo\\[remaining\\]\\s*=\\s*best',
      'memo\\.put\\(remaining,\\s*best\\)',
    ],
    DONE: [
      { when: 'return -1', then: ['^\\s*return\\s+-1\\b', 'return\\s+answer\\s*==\\s*inf\\s*\\?'] },
      '^\\s*return\\s+ans\\s*$',
      'return\\s+-1\\s+if\\s+answer',
      'return\\s+answer\\s*==\\s*inf\\s*\\?',
    ],
  },
  'imp-60-coin-change-ii--top-down-coin-index-memo': {
    INIT: [
      { when: '^Guard first', then: ['if\\s*\\(?\\s*n\\s*==\\s*0\\b'] },
      '^\\s*memo\\s*:=\\s*make\\(',
      '^\\s*memo:\\s*Dict',
      'long\\[\\]\\[\\]\\s+memo\\s*=\\s*new',
    ],
    ONE: [
      [
        '(?:count\\s*=\\s*func|def\\s+count\\(|private\\s+long\\s+countWays\\()',
        '^\\s*return\\s+1\\b',
      ],
    ],
    ZERO: [
      [
        '(?:count\\s*=\\s*func|def\\s+count\\(|private\\s+long\\s+countWays\\()',
        '^\\s*return\\s+0\\b',
      ],
    ],
    HIT: [
      '^\\s*return\\s+cached\\s*$',
      '^\\s*return\\s+memo\\[key\\]\\s*$',
      '^\\s*return\\s+memo\\[index\\]\\[remaining\\];',
    ],
    CALL: [
      'memo\\[(?:key|index\\]\\[remaining)\\]\\s*=\\s*(?:count|countWays)\\(index\\s*\\+\\s*1',
    ],
    STORE: [
      'memo\\[(?:key|index\\]\\[remaining)\\]\\s*=\\s*(?:count|countWays)\\(index\\s*\\+\\s*1',
    ],
    DONE: [
      { when: '^Return 1:', then: [['if\\s*\\(?\\s*n\\s*==\\s*0\\b', 'return\\s+1\\b']] },
      '^\\s*return\\s+(?:count|countWays)\\(0,\\s*n\\b',
    ],
  },
};
