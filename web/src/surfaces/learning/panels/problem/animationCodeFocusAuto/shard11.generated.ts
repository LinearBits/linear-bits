/**
 * Code-focus patterns for the prep-tier problem library, shard 11 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-0-05-has-path-from-source-to-destination': {
    INIT: [
      { when: 'check src == dest', then: ['if\\s*\\(?\\s*src\\s*==\\s*dest\\b'] },
      '\\bvisited\\s*:?=\\s*(?:make\\(|\\[False\\]|new\\s+boolean)',
    ],
    SEED: [
      '\\bq\\s*:=\\s*\\[\\]int\\{src\\}|\\bq\\s*=\\s*deque\\(\\[src\\]\\)|\\bq\\.add\\(src\\)',
    ],
    VISIT: ['\\bv\\s*:?=\\s*(?:q\\[0\\]|q\\.(?:popleft|poll)\\(\\))'],
    ENQUEUE: ['^\\s*visited\\[nb\\]\\s*=\\s*(?:true|True)'],
    REACH: ['if\\s*\\(?\\s*nb\\s*==\\s*dest\\b'],
    DONE: [
      { when: 'same node', then: [['\\bsrc\\s*==\\s*dest\\b', 'return\\s+(?:true|True)\\b']] },
      { when: 'never reached|no path', then: ['^\\s*return\\s+(?:false|False)\\b'] },
      { when: 'was reached', then: [['\\bnb\\s*==\\s*dest\\b', 'return\\s+(?:true|True)\\b']] },
      '^\\s*return\\s+(?:false|False)\\b',
    ],
  },
  'imp-15-find-all-possible-recipes-from-given-supplies': {
    INIT: [
      '^\\s*inDeg\\s*:=\\s*map\\[',
      '^\\s*in_deg\\s*(?::[^=]*)?=\\s*(?:\\{\\}|dict\\(|defaultdict)',
      '^\\s*Map<String,\\s*Integer>\\s+inDeg\\s*=',
    ],
    SEED: [
      '^\\s*copy\\(q, supplies\\)',
      '\\bq\\s*=\\s*(?:deque\\(supplies\\)|new ArrayDeque<>\\(supplies\\))',
    ],
    POP: [
      { when: 'no recipe lists it', then: ['if\\s*\\(nbs\\s*==\\s*null\\)'] },
      '\\bcur\\s*:?=\\s*(?:q\\[0\\]|q\\.popleft\\(\\)|q\\.pollFirst\\(\\))',
    ],
    WAIT: ['(?:inDeg\\[nb\\]--|in_deg\\[nb\\]\\s*-=\\s*1|inDeg\\.get\\(nb\\)\\s*-\\s*1)'],
    MADE: ['^\\s*if\\s*\\(?\\s*(?:inDeg\\[nb\\]|in_deg\\[nb\\]|d)\\s*==\\s*0\\b'],
    DONE: ['^\\s*return res;?$'],
  },
  'imp-70-maximal-rectangle': {
    INIT: [
      '^\\s*heights\\s*:=\\s*make\\(',
      '^\\s*heights\\s*=\\s*\\[0\\]',
      '^\\s*int\\[\\]\\s+heights\\s*=\\s*new\\s+int\\[n\\]',
    ],
    FILL: ['^\\s*heights\\[c\\](?:\\+\\+|\\s*\\+=\\s*1)'],
    ZERO: ['^\\s*heights\\[c\\]\\s*=\\s*0\\b'],
    ROW: ['^\\s*res\\s*=\\s*(?:Math\\.)?max\\(res,\\s*_?bt'],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-76-distinct-subsequences': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make|\\[\\[|new)'],
    BASE: [
      {
        when: 'cannot form',
        then: ['\\bdp\\[i\\]\\s*=\\s*make\\(', '\\bdp\\s*=\\s*(?:\\[\\[|new)'],
      },
      '\\bdp\\[i\\]\\[0\\]\\s*=\\s*1\\b',
    ],
    FILL: [
      { when: '!=', then: ['\\bdp\\[i\\]\\[j\\]\\s*=\\s*dp\\[i\\s*-\\s*1\\]\\[j\\]'] },
      '\\bdp\\[i\\]\\[j\\]\\s*\\+=\\s*dp\\[i\\s*-\\s*1\\]\\[j\\s*-\\s*1\\]',
    ],
    DONE: ['return\\s+dp\\[m\\]\\[n\\]'],
  },
  'imp-77-unique-paths': {
    INIT: ['\\bdp\\s*:=\\s*make\\(|\\bdp\\s*=\\s*\\[1\\]|\\bdp\\s*=\\s*new\\s+long\\['],
    BASE: ['^\\s*dp\\[j\\]\\s*=\\s*1\\b|\\bdp\\s*=\\s*\\[1\\]\\s*\\*\\s*n'],
    EDGE: [
      { when: '^Top row', then: ['^\\s*dp\\[j\\]\\s*=\\s*1\\b|\\bdp\\s*=\\s*\\[1\\]\\s*\\*\\s*n'] },
      {
        when: '^Row \\d+ starts',
        then: ['for\\s*\\(?\\s*(?:i\\s*:=\\s*1\\b|int\\s+i\\s*=\\s*1\\b|i\\s+in\\s+range\\(1,)'],
      },
    ],
    FILL: ['dp\\[j\\]\\s*\\+=\\s*dp\\[j\\s*-\\s*1\\]'],
    DONE: ['return\\s+dp\\[n\\s*-\\s*1\\]'],
  },
  'imp-78-decode-ways': {
    INIT: [
      '\\bprev\\s*,\\s*cur\\s*:?=\\s*1\\s*,\\s*1\\b',
      'long\\s+prev\\s*=\\s*1\\s*,\\s*cur\\s*=\\s*1\\b',
    ],
    BASE: [
      '\\bprev\\s*,\\s*cur\\s*:?=\\s*1\\s*,\\s*1\\b',
      'long\\s+prev\\s*=\\s*1\\s*,\\s*cur\\s*=\\s*1\\b',
    ],
    FILL: ['\\bprev\\s*,\\s*cur\\s*=\\s*cur\\s*,\\s*(?:next|nxt)\\b', '^\\s*cur\\s*=\\s*next\\s*;'],
    DEAD: ['\\b(?:next|nxt)\\s*:?=\\s*0\\b'],
    DONE: ['return\\s+cur\\b'],
  },
  'prep-arrays-jump-game': {
    INIT: ['reach\\s*:=\\s*0\\b', 'reach\\s*=\\s*0\\b'],
    SCAN: ['i\\s*\\+\\s*nums\\[[^\\]]*i\\]\\s*>\\s*reach'],
    EXTEND: ['reach\\s*=\\s*i\\s*\\+\\s*nums\\[[^\\]]*i\\]'],
    KEEP: ['i\\+\\+', 'i\\s*\\+=\\s*1\\b'],
    DONE: ['return\\s+reach\\s*>='],
  },
  'prep-intervals-is-overlapped': {
    INIT: ['p2\\.X,\\s*q2\\.X', 'p2\\.x,\\s*q2\\.x'],
    AXIS_X: ['p2\\.X,\\s*q2\\.X', 'p2\\.x,\\s*q2\\.x'],
    EDGES_X: ['p2\\.X,\\s*q2\\.X', 'p2\\.x,\\s*q2\\.x'],
    X_OK: ['p2\\.X,\\s*q2\\.X', 'p2\\.x,\\s*q2\\.x'],
    X_FAIL: ['p2\\.X,\\s*q2\\.X', 'p2\\.x,\\s*q2\\.x'],
    AXIS_Y: ['p2\\.Y,\\s*q2\\.Y', 'p2\\.y,\\s*q2\\.y'],
    EDGES_Y: ['p2\\.Y,\\s*q2\\.Y', 'p2\\.y,\\s*q2\\.y'],
    Y_OK: ['p2\\.Y,\\s*q2\\.Y', 'p2\\.y,\\s*q2\\.y'],
    DONE: ['return\\s+min\\(p2\\.X', 'return\\s+min\\(p2\\.x', 'return\\s+Math\\.min\\(p2\\.x'],
    Y_FAIL: ['p2\\.Y,\\s*q2\\.Y', 'p2\\.y,\\s*q2\\.y'],
  },
  'prep-linked-lists-find-intersection-of-two-lists': {
    INIT: [
      'pa,\\s*pb\\s*:=\\s*a,\\s*b',
      'pa,\\s*pb\\s*=\\s*a,\\s*b',
      'pa\\s*=\\s*a,\\s*pb\\s*=\\s*b',
    ],
    STEP_A: [
      'pa\\s*=\\s*pa\\.Next\\b',
      'pa\\s*=\\s*b\\s+if\\s+pa\\s+is\\s+None\\s+else\\s+pa\\.next',
      'pa\\s*=\\s*\\(pa\\s*==\\s*null\\)\\s*\\?\\s*b\\s*:\\s*pa\\.next',
    ],
    STEP_B: [
      'pb\\s*=\\s*pb\\.Next\\b',
      'pb\\s*=\\s*a\\s+if\\s+pb\\s+is\\s+None\\s+else\\s+pb\\.next',
      'pb\\s*=\\s*\\(pb\\s*==\\s*null\\)\\s*\\?\\s*a\\s*:\\s*pb\\.next',
    ],
    COMPARE: ['pa\\s*(!=|is not)\\s*pb'],
    JUMP_B: [
      '^\\s*pb\\s*=\\s*a\\b',
      'pb\\s*=\\s*a\\s+if\\s+pb\\s+is\\s+None\\s+else\\s+pb\\.next',
      'pb\\s*=\\s*\\(pb\\s*==\\s*null\\)\\s*\\?\\s*a\\s*:\\s*pb\\.next',
    ],
    JUMP_A: [
      '\\bpa\\s*=\\s*b\\b',
      'pa\\s*=\\s*b\\s+if\\s+pa\\s+is\\s+None\\s+else\\s+pa\\.next',
      'pa\\s*=\\s*\\(pa\\s*==\\s*null\\)\\s*\\?\\s*b\\s*:\\s*pa\\.next',
    ],
    FOUND: ['return\\s+pa\\b'],
    DONE: ['return\\s+pa\\b'],
  },
  'prep-math-powx-n': {
    INIT: ['res\\s*:?=\\s*1\\.0'],
    SKIP: ['N\\s*%\\s*2\\s*==\\s*1'],
    SQUARE: ['x\\s*\\*=\\s*x'],
    MULT: ['res\\s*\\*=\\s*x'],
    DONE: ['return\\s+res\\b'],
    NEGATE: ['x\\s*=\\s*1\\s*/\\s*x'],
  },
  'prep-prefix-sum-array-manipulation': {
    INIT: [
      'diff\\s*:=\\s*make\\(\\[\\]int64,\\s*n\\s*\\+\\s*2\\)',
      'diff\\s*=\\s*\\[0\\]\\s*\\*\\s*\\(n\\s*\\+\\s*2\\)',
      'long\\[\\]\\s*diff\\s*=\\s*new\\s+long\\[n\\s*\\+\\s*2\\]',
    ],
    QUERY: ['diff\\[a\\]\\s*\\+=\\s*k\\b'],
    SWEEP_START: [
      'i\\s*:=\\s*int32\\(1\\);\\s*i\\s*<=\\s*n',
      'range\\(1,\\s*n\\s*\\+\\s*1\\)',
      'int\\s+i\\s*=\\s*1;\\s*i\\s*<=\\s*n',
    ],
    MAX: ['res\\s*=\\s*cur\\b'],
    STEP: ['cur\\s*\\+=\\s*diff\\[i\\]'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-streams-io-find-median-in-stream': {
    INIT: [
      'm\\s*:=\\s*&medianHeaps\\{\\}',
      'self\\.low,\\s*self\\.high\\s*=\\s*\\[\\],\\s*\\[\\]',
      'PriorityQueue<Integer>\\s+low\\s*=\\s*new\\s+PriorityQueue<>\\(Comparator\\.reverseOrder\\(\\)\\)',
    ],
    ADD: [
      'm\\.pushLow\\(v\\)',
      'heapq\\.heappush\\(self\\.low,\\s*-value\\)',
      'low\\.add\\(value\\)',
    ],
    MOVE: [
      'm\\.pushHigh\\(m\\.popLow\\(\\)\\)',
      'heapq\\.heappush\\(self\\.high,\\s*-heapq\\.heappop\\(self\\.low\\)\\)',
      'high\\.add\\(low\\.remove\\(\\)\\)',
    ],
    REBALANCE: [
      'm\\.pushLow\\(m\\.popHigh\\(\\)\\)',
      'heapq\\.heappush\\(self\\.low,\\s*-heapq\\.heappop\\(self\\.high\\)\\)',
      'low\\.add\\(high\\.remove\\(\\)\\)',
    ],
    MEDIAN: [
      {
        when: 'low size=(\\d+), high size=\\1\\.',
        then: [
          'return\\s+float64\\(m\\.peekLow\\(\\)\\+m\\.peekHigh\\(\\)\\)\\s*/\\s*2',
          'return\\s*\\(-self\\.low\\[0\\]\\s*\\+\\s*self\\.high\\[0\\]\\)\\s*/\\s*2',
          'return\\s*\\(\\(long\\)\\s*low\\.element\\(\\)\\s*\\+\\s*high\\.element\\(\\)\\)\\s*/\\s*2\\.0',
        ],
      },
      {
        when: 'low size=\\d+, high size=\\d+\\.',
        then: [
          'return\\s+float64\\(m\\.peekLow\\(\\)\\)',
          'return\\s+float\\(-self\\.low\\[0\\]\\)',
          'return\\s+low\\.element\\(\\)',
        ],
      },
      'return\\s+float64\\(m\\.peekLow\\(\\)\\+m\\.peekHigh\\(\\)\\)\\s*/\\s*2',
      'return\\s*\\(-self\\.low\\[0\\]\\s*\\+\\s*self\\.high\\[0\\]\\)\\s*/\\s*2',
      'return\\s*\\(\\(long\\)\\s*low\\.element\\(\\)\\s*\\+\\s*high\\.element\\(\\)\\)\\s*/\\s*2\\.0',
    ],
    DONE: [
      'return\\s+float64\\(m\\.peekLow\\(\\)\\+m\\.peekHigh\\(\\)\\)\\s*/\\s*2',
      'return\\s*\\(-self\\.low\\[0\\]\\s*\\+\\s*self\\.high\\[0\\]\\)\\s*/\\s*2',
      'return\\s*\\(\\(long\\)\\s*low\\.element\\(\\)\\s*\\+\\s*high\\.element\\(\\)\\)\\s*/\\s*2\\.0',
    ],
  },
  'prep-streams-io-merge-k-sorted-streams-in-one': {
    INIT: ['h\\s*:=\\s*&mergeHeap\\{\\}', 'new PriorityQueue', 'heap\\s*=\\s*\\['],
    SEED: [
      'h\\.push\\(streamItem\\{val:\\s*s\\[0\\]',
      'stream\\[0\\]',
      'heap\\.add\\(new int\\[\\]\\{streams\\.get\\(stream\\)\\.get\\(0\\)',
    ],
    POP: ['\\.popMin\\(\\)', 'heappop\\(', '\\.remove\\(\\)'],
    PUSH: [
      'h\\.push\\(streamItem\\{val:\\s*streams\\[',
      'heappush\\(',
      'heap\\.add\\(new int\\[\\]\\{streams\\.get\\(item\\[1\\]\\)',
    ],
    DONE: ['return\\s+out\\b', 'return\\s+result\\b'],
    SKIP: [
      '^\\s*if\\s+len\\(s\\)\\s*>\\s*0|\\bif stream\\]|!streams\\.get\\(stream\\)\\.isEmpty\\(\\)',
    ],
  },
  'prep-strings-rotate-string': {
    INIT: [
      'len\\(s\\)\\s*!=\\s*len\\(goal\\)',
      'len\\(sb\\)\\s*!=\\s*len\\(gb\\)',
      'sb\\.length\\s*!=\\s*gb\\.length',
    ],
    DOUBLE: [
      'double\\s*:=\\s*s\\s*\\+\\s*s',
      'double\\s*=\\s*sb\\s*\\+\\s*sb',
      'new\\s+byte\\[sb\\.length\\s*\\*\\s*2\\]',
    ],
    WINDOW: [
      'i\\s*\\+\\s*len\\(sub\\)\\s*<=\\s*len\\(s\\)',
      'i\\s*\\+\\s*sub\\.length\\s*<=\\s*s\\.length',
    ],
    MISMATCH: [
      's\\[i:i\\s*\\+\\s*len\\(sub\\)\\]\\s*==\\s*sub',
      'Arrays\\.equals\\(Arrays\\.copyOfRange\\(s,\\s*i,\\s*i\\s*\\+\\s*sub\\.length\\),\\s*sub\\)',
    ],
    MATCH: [
      's\\[i:i\\s*\\+\\s*len\\(sub\\)\\]\\s*==\\s*sub',
      'Arrays\\.equals\\(Arrays\\.copyOfRange\\(s,\\s*i,\\s*i\\s*\\+\\s*sub\\.length\\),\\s*sub\\)',
    ],
    FOUND: ['^\\t\\t\\treturn true', '^ {12}return True\\b', '^ {16}return true;'],
    DONE: ['^\\treturn false\\b', '^ {4}return False\\b', '^ {8}return false;'],
    LEN: [
      [
        'len\\(s\\)\\s*!=\\s*len\\(goal\\)|len\\(sb\\)\\s*!=\\s*len\\(gb\\)|sb\\.length\\s*!=\\s*gb\\.length',
        'return\\s+[fF]alse',
      ],
    ],
  },
  'prep-strings-sum-of-prefix-scores-of-strings': {
    INIT: [
      'root\\s*:=\\s*&node\\{\\}',
      'root\\s*=\\s*\\{"ch":',
      'Node\\s+root\\s*=\\s*new\\s+Node\\(\\)',
    ],
    WORD: [
      'for\\s+_,\\s*w\\s*:=\\s*range\\s+words',
      'for\\s+w\\s+in\\s+words:',
      'for\\s*\\(String\\s+w\\s*:\\s*words\\)',
    ],
    PASS: ['cur\\.count\\+\\+', 'cur\\["count"\\]\\s*\\+=\\s*1'],
    SCORE: [
      'for i,\\s*w\\s*:=\\s*range\\s+words',
      'for i,\\s*w\\s+in\\s+enumerate\\(words\\)',
      'for\\s*\\(int i = 0; i < words\\.length; i\\+\\+\\)',
    ],
    ADD: ['res\\[i\\]\\s*\\+=\\s*cur\\b'],
    RESULT: ['res\\[i\\]\\s*\\+=\\s*cur\\b'],
    DONE: ['return res\\b'],
  },
  'prep-strings-word-wrap': {
    INIT: [
      'dp\\s*:=\\s*make\\(\\[\\]int',
      'dp\\s*=\\s*\\[0\\]\\s*\\*\\s*\\(n \\+ 1\\)',
      'long\\[\\]\\s*dp\\s*=\\s*new\\s+long',
    ],
    LINE: [
      'for\\s+i\\s*:=\\s*n\\s*-\\s*1;\\s*i\\s*>=\\s*0',
      'for\\s+i\\s+in\\s+range\\(n\\s*-\\s*1',
      'for\\s*\\(int\\s+i\\s*=\\s*n\\s*-\\s*1;\\s*i\\s*>=\\s*0',
    ],
    TRY: ['if\\s+cost\\s*<\\s*dp\\[i\\]', 'if\\s*\\(cost\\s*<\\s*dp\\[i\\]\\)'],
    PICK: ['dp\\[i\\]\\s*=\\s*cost\\b'],
    OVERFLOW: ['if\\s+length\\s*>\\s*max', 'if\\s*\\(length\\s*>\\s*maxWidth\\)'],
    NO_SOLUTION: [
      'len\\(word\\)\\s*>\\s*maxWidth',
      'any\\(length\\s*>\\s*max_width',
      'blen\\[k\\]\\s*>\\s*maxWidth',
    ],
    DONE: [
      'out\\s*:=\\s*\\[\\]string\\{\\}',
      'out\\s*=\\s*\\[\\]',
      'List<String>\\s*out\\s*=\\s*new\\s+ArrayList',
    ],
  },
  'prep-trees-print-leaves': {
    INIT: [
      'out\\s*:=\\s*\\[\\]int\\{\\}',
      'out:\\s*List\\[int\\]\\s*=\\s*\\[\\]',
      'List<Long>\\s*out\\s*=\\s*new ArrayList<>\\(\\)',
    ],
    VISIT: [
      'node\\.Left\\s*==\\s*nil\\s*&&\\s*node\\.Right\\s*==\\s*nil',
      'node\\.left\\s+is\\s+None\\s+and\\s+node\\.right\\s+is\\s+None',
      'node\\.left\\s*==\\s*null\\s*&&\\s*node\\.right\\s*==\\s*null',
    ],
    LEAF: [
      'out\\s*=\\s*append\\(out,\\s*node\\.[Vv]al\\)',
      'out\\.append\\(node\\.val\\)',
      'out\\.add\\(node\\.val\\)',
    ],
    BACK: ['dfs\\(node\\.Right\\)', 'dfs\\(node\\.right\\)', 'dfs\\(node\\.right,\\s*out\\)'],
    DONE: ['return\\s+out\\b'],
  },
  'prep-tries-find-distinct-palindromic-sub': {
    INIT: [
      'root\\s*:=\\s*buildSuffixTrie\\(s\\)',
      'root\\s*=\\s*build_suffix_trie\\(data\\)',
      'buildSuffixTrie\\(data\\)',
    ],
    BUILD: [
      'findPaliSub\\(root,\\s*""',
      'find_pali_sub\\(root,\\s*b""',
      'findPaliSub\\(root,\\s*new\\s+byte\\[0\\]',
    ],
    VISIT: [
      'for\\s+ch,\\s*child\\s*:=\\s*range\\s+node\\.children',
      'for\\s+ch,\\s*child\\s+in\\s+node\\.children\\.items\\(\\)',
      'node\\.children\\.entrySet\\(\\)',
    ],
    COUNT: ['count\\+\\+', 'count\\s*\\+=\\s*1\\b'],
    DONE: ['return\\s+count\\b'],
  },
  'imp-0-03-find-shortest-path-with-bfs--two-distance-path-reconstruction': {
    INIT: [
      'fromSource\\s*:=\\s*bfsDistances',
      'from_source\\s*=\\s*bfs_distances',
      'int\\[\\]\\s+fromSource\\s*=',
    ],
    BFS_START: ['distances\\[start\\]\\s*=\\s*0'],
    BFS_POP: ['\\bvertex\\s*:?=\\s*queue(?:\\[head\\]|\\.popleft\\(\\)|\\.remove\\(\\))'],
    BFS_SET: ['distances\\[neighbor\\]\\s*=\\s*distances\\[vertex\\]\\s*\\+\\s*1'],
    CHECK: ['if\\s*\\(?\\s*(?:fromSource|from_source)\\[dest\\]\\s*==\\s*-1'],
    REVERSE: [
      'reverse\\s*:=\\s*make',
      '^\\s*reverse\\s*=\\s*\\[\\[\\]',
      'int\\[\\]\\[\\]\\s+reverse\\s*=\\s*reverseGraph',
    ],
    BFS2: [
      'toDest\\s*:=\\s*bfsDistances',
      'to_dest\\s*=\\s*bfs_distances',
      'int\\[\\]\\s+toDest\\s*=',
    ],
    WALK: ['\\bpath\\s*:=\\s*make', '^\\s*path\\s*=\\s*\\[src\\]', 'int\\[\\]\\s+path\\s*=\\s*new'],
    REJECT: ['if\\s*\\(?\\s*(?:fromSource|from_source)\\[(?:next|neighbor)\\]'],
    STEP: ['^\\s*current\\s*=\\s*(?:next|neighbor)\\b'],
    DONE: [{ when: 'null', then: ['return\\s+(?:nil|None|null)\\b'] }, '^\\s*return\\s+path\\b'],
  },
  'imp-0-05-has-path-from-source-to-destination--recursive-dfs-reachability': {
    INIT: [
      { when: 'src == dest', then: ['if\\s*\\(?\\s*src\\s*==\\s*dest'] },
      'visited\\s*:=\\s*make',
      'visited\\s*=\\s*\\[False\\]',
      'return\\s+visit\\(adj,\\s*src',
    ],
    ENTER: ['^\\s*visited\\[vertex\\]\\s*=\\s*(?:true|True)'],
    REACH: [['if\\s*\\(?\\s*neighbor\\s*==\\s*dest', 'return\\s+(?:true|True)']],
    SEEN: ['if\\s*\\(?\\s*(?:!|not\\s+)visited\\[neighbor\\]'],
    DESCEND: ['if\\s*\\(?\\s*(?:!|not\\s+)visited\\[neighbor\\]'],
    BUBBLE: [['visited\\[neighbor\\]\\s*(?:&&|and)\\s*visit', 'return\\s+(?:true|True)']],
    FAIL: [['visited\\[neighbor\\]\\s*(?:&&|and)\\s*visit', 'return\\s+(?:false|False)']],
    DONE: [
      { when: 'trivially', then: [['src\\s*==\\s*dest', 'return\\s+(?:true|True)']] },
      'return\\s+visit\\((?:src|adj,\\s*src)',
    ],
  },
  'imp-0-08-topological-sort-with-dfs--indegree-queue-topological-sort': {
    INIT: ['\\bindegree\\s*:?=\\s*(?:make|\\[0\\])', 'int\\[\\]\\s+indegree\\s*='],
    COUNT: ['indegree\\[neighbor\\]\\s*(?:\\+\\+|\\+=\\s*1)'],
    SEED: [
      'queue\\s*=\\s*append\\(queue,\\s*vertex\\)',
      'queue\\s*=\\s*deque\\(vertex',
      'queue\\.add\\(vertex\\)',
    ],
    TAKE: [
      'order\\s*=\\s*append\\(order,\\s*vertex\\)',
      'order\\.append\\(vertex\\)',
      'order\\[size\\+\\+\\]\\s*=\\s*vertex',
    ],
    LOWER: ['indegree\\[neighbor\\]\\s*(?:--|-=\\s*1)'],
    FREE: ['queue\\s*=\\s*append\\(queue,\\s*neighbor\\)', 'queue\\.(?:append|add)\\(neighbor\\)'],
    DONE: [
      {
        when: 'no topological order exists',
        then: ['return\\s+nil\\b', 'return\\s+order\\s+if', 'return\\s+new\\s+int\\[0\\]'],
      },
      '^\\s*return\\s+order\\b',
    ],
  },
  'imp-18-number-of-good-paths--active-value-groups-union-find': {
    INIT: ['^\\s*result\\s*:?=\\s*(?:n\\b|len\\(vals\\))', '^\\s*int\\s+result\\s*=\\s*n\\b'],
    ACTIVATE: ['active\\[order\\[end\\]\\]\\s*=\\s*(?:true|True)'],
    INACTIVE: ['^\\s*if\\s*\\(?\\s*active\\[neighbor\\]'],
    SAME: ['^\\s*if\\s*\\(?\\s*(?:leftRoot|left_root)\\s*==\\s*(?:rightRoot|right_root)'],
    UNION: ['^\\s*union\\((?:parent,\\s*size,\\s*)?node,\\s*neighbor\\)'],
    COUNT: ['^\\s*result\\s*\\+=\\s*(?:sum\\()?count\\s*\\*'],
    DONE: ['^\\s*return\\s+result\\b'],
  },
  'imp-5-swim-in-rising-water--binary-search-reachability': {
    INIT: [
      'if grid\\[n-1\\]\\[n-1\\] > low',
      'low = max\\(grid\\[0\\]\\[0\\], grid\\[-1\\]\\[-1\\]\\)',
      'int low = Math\\.max\\(grid\\[0\\]\\[0\\]',
    ],
    HIGH: [
      'for row := range grid \\{',
      'high = max\\(elevation for',
      'high = Math\\.max\\(high, elevation\\)',
    ],
    PROBE: ['middle\\s*:?=\\s*low \\+', 'int middle = low \\+'],
    START_DRY: [
      [
        'def can_reach|func canReachAtElevation|boolean canReachAtElevation',
        'return (false|False)',
      ],
    ],
    SEED: [
      'queue := \\[\\]\\[2\\]int\\{\\{0, 0\\}\\}',
      'queue = deque\\(\\[\\(0, 0\\)\\]\\)',
      'queue\\.add\\(new int\\[\\]\\{0, 0\\}\\)',
    ],
    POP: [
      'current := queue\\[0\\]',
      'row, column = queue\\.popleft\\(\\)',
      'int\\[\\] current = queue\\.remove\\(\\)',
    ],
    REACH: ['return true', 'return True'],
    STUCK: [
      ['visited\\[next_?[rR]ow\\]\\[next_?[cC]olumn\\] = (true|True)', '^\\s*return (false|False)'],
    ],
    SHRINK: ['high = middle'],
    RAISE: ['low = middle \\+ 1'],
    DONE: ['^\\s*return low'],
  },
  'imp-62-filling-bookcase-shelves--top-down-shelf-breaks': {
    INIT: [
      '^\\s*memo\\s*:=\\s*make\\(',
      '^\\s*memo\\s*=\\s*\\{\\}',
      'int\\[\\]\\s+memo\\s*=\\s*new',
    ],
    BASE: ['^\\s*return\\s+0;?\\s*$'],
    HIT: ['^\\s*return\\s+memo\\[start\\];?\\s*$', '^\\s*if\\s+start\\s+in\\s+memo:'],
    ENTER: ['^\\s*(?:int\\s+)?width(?:,\\s*height,\\s*best)?\\s*:?=\\s*0\\b'],
    ADD: ['^\\s*width\\s*\\+=\\s*books\\[end\\]\\[0\\]'],
    BREAK: ['^\\s*break;?\\s*$'],
    BETTER: ['^\\s*best\\s*=\\s*candidate\\b', '^\\s*best\\s*=\\s*(?:Math\\.)?min\\(best'],
    NOGAIN: ['^\\s*if\\s+candidate\\s*<\\s*best\\b', '^\\s*best\\s*=\\s*(?:Math\\.)?min\\(best'],
    STORE: ['^\\s*memo\\[start\\]\\s*=\\s*best', '^\\s*return\\s+best\\s*$'],
    DONE: ['^\\s*return\\s+place\\(0'],
  },
  'imp-74-minimum-path-sum--top-down-memoization': {
    INIT: [
      '^\\s*memo\\s*:=\\s*map\\[',
      '^\\s*@lru_cache',
      'return\\s+minimum\\(grid,\\s*grid\\.length\\s*-\\s*1',
    ],
    BASE: ['return\\s+grid\\[0\\]\\[0\\]'],
    HIT: ['^\\s*return\\s+v\\s*$', '^\\s*@lru_cache', '^\\s*return\\s+cached\\s*;'],
    CALL: [
      'best\\s*:=\\s*1\\s*<<\\s*30',
      '^\\s*return\\s+grid\\[r\\]\\[c\\]\\s*\\+\\s*min\\(',
      'Integer\\s+cached\\s*=\\s*memo\\.get\\(key\\)',
    ],
    UP: [
      'best\\s*=\\s*min\\(best,\\s*btMinPathSum\\(grid,\\s*r\\s*-\\s*1',
      'int\\s+top\\s*=\\s*minimum\\(',
      '^\\s*return\\s+grid\\[r\\]\\[c\\]\\s*\\+\\s*min\\(',
    ],
    LEFT: [
      'best\\s*=\\s*min\\(best,\\s*btMinPathSum\\(grid,\\s*r,\\s*c\\s*-\\s*1',
      'int\\s+left\\s*=\\s*minimum\\(',
      '^\\s*return\\s+grid\\[r\\]\\[c\\]\\s*\\+\\s*min\\(',
    ],
    STORE: [
      'memo\\[key\\]\\s*=\\s*grid\\[r\\]\\[c\\]\\s*\\+\\s*best',
      'memo\\.put\\(key,\\s*result\\)',
      '^\\s*return\\s+grid\\[r\\]\\[c\\]\\s*\\+\\s*min\\(',
    ],
    DONE: [
      '^\\s*return\\s+btMinPathSum\\(grid,\\s*m\\s*-\\s*1',
      '^\\s*return\\s+minimum\\(len\\(grid\\)',
      '^\\s*return\\s+minimum\\(grid,\\s*grid\\.length',
    ],
  },
  'imp-83-sentence-screen-fitting--row-transition-cache': {
    INIT: ['^\\s*(?:int\\[\\]\\s+)?next_?[sS]tart\\s*:?=\\s*(?:make\\(|\\[0\\]|new\\b)'],
    START: ['^\\s*used,\\s*index,\\s*count\\s*:=', '^\\s*(?:int\\s+)?used\\s*=\\s*0\\b'],
    PLACE: [
      '^\\s*used\\s*\\+=\\s*(?:len\\(sentence\\[index\\]\\)|sentence\\[index\\]\\.length\\(\\))\\s*\\+\\s*1',
    ],
    WRAP: ['^\\s*count(?:\\+\\+|\\s*\\+=\\s*1)\\s*;?\\s*$'],
    CACHE: ['^\\s*next_?[sS]tart\\[start\\]\\s*=\\s*index\\b'],
    WALK: ['^\\s*total,\\s*start\\s*:=\\s*0,\\s*0', '^\\s*(?:int\\s+)?total\\s*=\\s*0\\b'],
    ROW: ['^\\s*total\\s*\\+=\\s*completed\\[start\\]'],
    JUMP: ['^\\s*start\\s*=\\s*next_?[sS]tart\\[start\\]'],
    DONE: ['^\\s*return\\s+total\\s*;?\\s*$'],
  },
};
