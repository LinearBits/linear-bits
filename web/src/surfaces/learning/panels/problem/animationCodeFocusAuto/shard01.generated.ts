/**
 * Code-focus patterns for the prep-tier problem library, shard 01 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-0-08-topological-sort-with-dfs': {
    INIT: [
      '^\\s*var stack \\[\\]int',
      '\\bstack\\s*(?::\\s*List\\[int\\]\\s*)?=\\s*(?:\\[\\]|new ArrayList)',
      '\\bpostorder\\b[^=]*=\\s*(?:\\[\\]|new ArrayList)',
    ],
    ENTER: [
      '^\\s*visited\\[v\\]\\s*=\\s*(?:true|True)\\b',
      '\\bseen\\[root\\]\\s*=\\s*(?:true|True)\\b',
    ],
    WALK: [
      '^\\s*(?:btTopoSort|_bt_topo_sort)\\(adj, visited, nb\\b',
      '\\bstack\\.append\\(\\[neighbor,\\s*0\\]\\)',
      '\\bdfs\\.push\\(new int\\[\\]\\{neighbor,\\s*0\\}\\)',
    ],
    PUSH: [
      '^\\s*\\*stack\\s*=\\s*append\\(\\*stack, v\\)',
      '^\\s*stack\\.(?:append|add)\\(v\\)',
      '\\bpostorder\\.(?:append|add)\\(node\\)',
    ],
    RESUME: [
      '^\\s*for\\b.*\\bnb\\b.*\\badj\\[v\\]',
      '\\bnode,\\s*next_index\\s*=\\s*stack\\[-1\\]',
      '\\bframe\\s*=\\s*dfs\\.peek\\(\\)',
    ],
    SKIP: [
      '^\\s*if\\s*\\(?\\s*(?:!|not\\s+)visited\\[nb\\]',
      '\\bif\\s*\\(?\\s*(?:!|not\\s+)seen\\[neighbor\\]',
    ],
    DONE: ['^\\s*return\\s+(?:stack|result|postorder)\\b'],
  },
  'imp-63-0-1-knapsack': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make\\(|\\[0\\]|new\\b)'],
    BASE: ['\\bdp\\s*:?=\\s*(?:make\\(|\\[0\\]|new\\b)'],
    FILL: [
      { when: 'too heavy', then: ['for\\s*\\(?\\s*(?:int\\s+)?c\\b.*\\bcapacity\\b'] },
      { when: '\\(take it\\)', then: ['\\bdp\\[c\\]\\s*=\\s*dp\\[c\\s*-\\s*w\\]'] },
      'if\\s*\\(?\\s*dp\\[c\\s*-\\s*w\\]\\s*\\+\\s*v\\s*>\\s*dp\\[c\\]',
    ],
    DONE: ['return\\s+dp\\[capacity\\]'],
  },
  'imp-75-minimum-deletions-to-make-string-balanced': {
    INIT: [
      '^\\s*bCount,\\s*dp\\s*:=\\s*0,\\s*0',
      '^\\s*b_count\\s*=\\s*0\\b',
      '^\\s*int\\s+bCount\\s*=\\s*0\\b',
    ],
    SEE_A: [
      { when: 'cheaper than deleting', then: ['^\\s*dp\\s*(?:\\+\\+|\\+=\\s*1\\b)'] },
      { when: "no more than deleting|has no 'b' before", then: ['^\\s*dp\\s*=\\s*b_?[cC]ount\\b'] },
    ],
    SEE_B: ['\\bbCount\\+\\+|\\bb_count\\s*\\+=\\s*1\\b'],
    DONE: ['^\\s*return\\s+dp\\b'],
  },
  'imp-84-student-attendance-record-ii': {
    INIT: ['\\bdp\\s*:=\\s*\\[2\\]\\[3\\]|\\bdp\\s*=\\s*\\[\\[0|\\bdp\\s*=\\s*new\\s+long\\[2\\]'],
    BASE: ['^\\s*dp\\[0\\]\\[0\\]\\s*=\\s*1\\b'],
    FILL: ['^\\s*nd\\[0\\]\\[0\\]\\s*='],
    SKIP: ['for\\s*\\(?\\s*(?:i\\s*:=\\s*2\\b|_\\s+in\\s+range\\(2,|int\\s+i\\s*=\\s*2\\b)'],
    DONE: ['return\\s+(?:\\(int\\)\\s*)?res\\b'],
  },
  'prep-arrays-find-duplicate-number': {
    INIT: ['nums\\[nums\\[0\\]\\]'],
    STEP1: ['nums\\[nums\\[fast\\]\\]'],
    MEET: ['slow\\s*!=\\s*fast'],
    RESET: ['slow\\s*=\\s*0\\b'],
    STEP2: ['^\\s*fast\\s*=\\s*nums\\[fast\\]\\s*;?\\s*$'],
    FOUND: ['return\\s+slow\\b'],
  },
  'prep-arrays-trap-most-water': {
    INIT: ['l\\s*,\\s*r\\s*:?=\\s*0', 'int\\s+l\\s*=\\s*0'],
    MEASURE: ['w\\s*\\*\\s*h\\s*>\\s*best'],
    MOVE: [
      {
        when: 'advance l',
        then: [
          ['if\\s*\\(?\\s*height\\[l\\]\\s*<\\s*height\\[r\\]', '\\bl\\s*(?:\\+\\+|\\+=\\s*1)'],
        ],
      },
      {
        when: 'advance r',
        then: [['if\\s*\\(?\\s*height\\[l\\]\\s*<\\s*height\\[r\\]', '\\br\\s*(?:--|-=\\s*1)']],
      },
      'height\\[l\\]\\s*<\\s*height\\[r\\]',
    ],
    DONE: ['return\\s+best\\b'],
  },
  'prep-design-design-in-memory-file-system': {
    INIT: [
      'FileSystem\\{&fsNode',
      'self\\.root\\s*=\\s*Node\\(\\)',
      'Node root\\s*=\\s*new Node\\(\\)',
    ],
    CREATE: [
      'cur\\.children\\[part\\]\\s*=\\s*&fsNode',
      'children\\.setdefault\\(part,\\s*Node\\(\\)\\)',
      'children\\.computeIfAbsent\\(part,',
    ],
    MKDIR: [
      'func \\(fs \\*FileSystem\\) Mkdir\\(path string\\)',
      '_find\\(path,\\s*True\\)(?!\\.content)',
      'void mkdir\\(String path\\)',
    ],
    WALK: [
      'cur\\s*=\\s*cur\\.children\\[part\\]',
      'node\\s*=\\s*node\\.children\\[part\\]',
      'node\\.children\\.get\\(part\\)',
    ],
    ADD: [
      'node\\.content\\s*\\+=\\s*content',
      '_find\\(path,\\s*True\\)\\.content\\.append\\(content\\)',
      'find\\(path,\\s*true\\)\\.content\\.append\\(content\\)',
    ],
    LS: [
      'func \\(fs \\*FileSystem\\) Ls\\(path string\\)',
      'def ls\\(self, path: str\\)',
      'List<String> ls\\(String path\\)',
    ],
    READ: [
      'return\\s+node\\.content\\b',
      '\\.join\\(self\\._find\\(path\\)\\.content\\)',
      'return find\\(path,\\s*false\\)\\.content\\.toString\\(\\)',
    ],
    DONE: [
      'return\\s+node\\.content\\b',
      '\\.join\\(self\\._find\\(path\\)\\.content\\)',
      'return find\\(path,\\s*false\\)\\.content\\.toString\\(\\)',
    ],
  },
  'prep-design-version-control-snapshot': {
    INIT: [
      'history:\\s*\\[\\]map',
      'self\\.history\\s*=\\s*\\[\\{\\}\\]',
      'history\\.add\\(new\\s+HashMap',
    ],
    SET: [
      'append\\(vc\\.history,\\s*cur\\)',
      'history\\.append\\(current\\)',
      'history\\.add\\(current\\)',
    ],
    MISS: [
      { when: 'does not exist', then: ['^\\s*if\\s*\\(?\\s*version < 0 (?:\\|\\||or) version >='] },
      'return\\s+val,\\s*ok',
      '^ {8}return \\[0, False\\]',
      '^\\s*return new Object\\[\\]\\{0, false\\}',
    ],
    GET: [
      '^\\s*return val, ok$',
      '^\\s*return \\[snapshot\\[key\\], True\\]',
      'return new Object\\[\\]\\{snapshot\\.get\\(key\\), true\\}',
    ],
    VERSION: [
      'return\\s+len\\(vc\\.history\\)\\s*-\\s*1',
      'return\\s+len\\(self\\.history\\)\\s*-\\s*1',
      'return\\s+history\\.size\\(\\)\\s*-\\s*1',
    ],
    DONE: [
      'return\\s+len\\(vc\\.history\\)\\s*-\\s*1',
      'return\\s+len\\(self\\.history\\)\\s*-\\s*1',
      'return\\s+history\\.size\\(\\)\\s*-\\s*1',
    ],
  },
  'prep-intervals-meeting-rooms-ii': {
    INIT: [
      'starts\\s*:=\\s*make\\(\\[\\]int',
      'starts\\s*=\\s*\\[v\\[0\\]\\s*for\\s*v\\s*in\\s*intervals\\]',
      'starts\\s*=\\s*new\\s+long\\[n\\]',
    ],
    SORT: ['sort\\.Ints\\(starts\\)', 'starts\\.sort\\(\\)', 'Arrays\\.sort\\(starts\\)'],
    NEED: ['rooms\\+\\+', 'rooms\\s*\\+=\\s*1'],
    REUSE: ['endIdx\\+\\+', 'end_idx\\s*\\+=\\s*1'],
    DONE: ['return\\s+rooms\\b'],
  },
  'prep-linked-lists-merge-k-sorted-lists': {
    INIT: ['(len\\(lists\\)|lists\\.size\\(\\))\\s*>\\s*1'],
    ROUND: ['i\\s*<\\s*(len\\(lists\\)|lists\\.size\\(\\))'],
    PAIR: ['mergeTwo\\(l1,\\s*l2\\)'],
    TAKE_B: ['cur\\.(Next|next)\\s*=\\s*b\\b'],
    TAKE_A: ['cur\\.(Next|next)\\s*=\\s*a\\b'],
    TAIL_A: ['^\\t\\tcur\\.Next = a\\b', '^ {8}cur\\.next = a\\b', '^ {12}cur\\.next = a;'],
    MERGED: [
      'merged\\s*=\\s*append\\(merged,\\s*mergeTwo\\(l1,\\s*l2\\)\\)',
      'merged\\.(append|add)\\(mergeTwo\\(l1,\\s*l2\\)\\)',
    ],
    CARRY: ['i\\s*\\+\\s*1\\s*<\\s*(len\\(lists\\)|lists\\.size\\(\\))'],
    TAIL_B: ['^\\t\\tcur\\.Next = b\\b', '^ {8}cur\\.next = b\\b', '^ {12}cur\\.next = b;'],
    DONE: ['return\\s+lists\\[0\\]', 'return\\s+lists\\.get\\(0\\)'],
  },
  'prep-math-factorial-number': {
    INIT: ['n\\s*<\\s*0'],
    BASE: ['result\\s*:?=\\s*1\\b'],
    MUL: ['result\\s*\\*=\\s*i\\b'],
    DONE: ['return\\s+result\\b'],
  },
  'prep-math-prime-number': {
    INIT: ['n\\s*<\\s*2'],
    ODD: ['n\\s*%\\s*2\\s*==\\s*0'],
    TEST: ['n\\s*%\\s*i\\s*==\\s*0'],
    PRIME: ['return\\s+[Tt]rue\\b'],
    COMPOSITE: [['n\\s*%\\s*i\\s*==\\s*0', '^\\s*return\\s+[Ff]alse\\b']],
    GUARD: [['n\\s*<\\s*2', '^\\s*return\\s+[Ff]alse\\b']],
  },
  'prep-matrices-min-distance-of-meeting-point': {
    INIT: [
      'var\\s+rows,\\s*cols\\b',
      'rows\\s*:\\s*List\\[int\\]\\s*=\\s*\\[\\]',
      'List<Integer>\\s*rows',
    ],
    SORT: ['sort\\.Ints\\(a\\)', 'a\\.sort\\(\\)', 'Collections\\.sort\\(a\\)'],
    PINCH: [
      'dist\\s*\\+=\\s*a\\[hi\\]\\s*-\\s*a\\[lo\\]',
      'dist\\s*\\+=\\s*a\\.get\\(hi\\)\\s*-\\s*a\\.get\\(lo\\)',
    ],
    'AXIS-DONE': ['return\\s+dist\\b'],
    DONE: ['min[Dd]ist1[Dd]\\(rows\\)', 'min_dist_1d\\(rows\\)'],
  },
  'prep-matrices-spiral-matrix': {
    INIT: [
      'top,\\s*bot,\\s*left,\\s*right\\s*:=\\s*0',
      'top,\\s*bot,\\s*left,\\s*right\\s*=\\s*0',
      'int\\s+top\\s*=\\s*0',
    ],
    TOP: ['matrix\\[top\\]\\[c\\]'],
    SHRINK: [
      { when: 'top boundary', then: ['\\btop\\+\\+', 'top\\s*\\+=\\s*1'] },
      { when: 'right boundary', then: ['\\bright--', 'right\\s*-=\\s*1'] },
      { when: 'bottom boundary', then: ['\\bbot--', 'bot\\s*-=\\s*1'] },
      { when: 'left boundary', then: ['\\bleft\\+\\+', 'left\\s*\\+=\\s*1'] },
    ],
    RIGHT: ['matrix\\[r\\]\\[right\\]'],
    BOTTOM: ['matrix\\[bot\\]\\[c\\]'],
    LEFT: ['matrix\\[r\\]\\[left\\]'],
    GUARD: [
      { when: 'top', then: ['if\\s*\\(?\\s*top\\s*<=\\s*bot'] },
      { when: 'left', then: ['if\\s*\\(?\\s*left\\s*<=\\s*right'] },
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-prefix-sum-continuous-subarray-sum': {
    INIT: [
      'modMap\\s*:=\\s*map\\[int\\]int\\{0:\\s*-1\\}',
      'mod_map\\s*=\\s*\\{0:\\s*-1\\}',
      'modMap\\.put\\(0L,\\s*-1L\\)',
    ],
    SCAN: [
      'prefix\\s*=\\s*\\(prefix\\s*\\+\\s*num\\)\\s*%\\s*k',
      'prefix\\s*=\\s*\\(prefix\\s*\\+\\s*nums\\[\\(int\\)\\s*i\\]\\)\\s*%\\s*k',
    ],
    STORE: [
      'modMap\\[prefix\\]\\s*=\\s*i\\b',
      'mod_map\\[prefix\\]\\s*=\\s*i\\b',
      'modMap\\.put\\(prefix,\\s*i\\)',
    ],
    FOUND: ['return\\s+true\\b', 'return\\s+True\\b'],
    DONE: ['return\\s+false\\b', 'return\\s+False\\b'],
    TOOSHORT: ['if\\s*\\(?\\s*i\\s*-\\s*prev\\s*>=\\s*2'],
  },
  'prep-stacks-queues-buildings-with-an-ocean-view': {
    INIT: ['maxH\\s*:=\\s*0', 'maxH\\s*=\\s*0', 'long maxH = 0;'],
    SCAN: ['heights\\[i\\]\\s*>\\s*maxH'],
    VIEW: ['append\\(res,\\s*i\\)', 'res\\.append\\(i\\)', 'res\\.add\\(i\\)'],
    BLOCKED: ['heights\\[i\\]\\s*>\\s*maxH'],
    DONE: ['return\\s+res\\b', 'return\\s+out\\b'],
  },
  'prep-stacks-queues-validate-parentheses': {
    INIT: [
      'var\\s+stack\\s+\\[\\]rune',
      'stack\\s*=\\s*\\[\\]',
      'Deque<Integer>\\s+stack\\s*=\\s*new\\s+ArrayDeque<>\\(\\)',
    ],
    PUSH: ['stack\\s*=\\s*append\\(stack,\\s*c\\)', 'stack\\.append\\(c\\)', 'stack\\.push\\(c\\)'],
    POP: ['stack\\s*=\\s*stack\\[:len\\(stack\\)-1\\]', 'stack\\.pop\\(\\)'],
    DONE: ['return\\s+len\\(stack\\)\\s*==\\s*0', 'return\\s+stack\\.isEmpty\\(\\)'],
    FAIL: ['return\\s+false\\b', 'return\\s+False\\b'],
  },
  'prep-streams-io-find-kth-largest-in-stream': {
    INIT: [
      'h\\s*:=\\s*&kthHeap\\{\\}',
      'self\\.k,\\s*self\\.heap\\s*=',
      'PriorityQueue<Integer>\\s+heap\\s*=\\s*new\\s+PriorityQueue<>\\(\\)',
    ],
    PUSH: [
      '^\\s*h\\.push\\(v\\)',
      'heapq\\.heapify\\(self\\.heap\\)',
      'for\\s*\\(\\s*int\\s+value\\s*:\\s*nums\\s*\\)\\s*add\\(value\\)',
    ],
    ADD: [
      ['return\\s+func\\(v int\\)', 'h\\.push\\(v\\)'],
      'heapq\\.heappush\\(self\\.heap,\\s*value\\)',
      'heap\\.add\\(value\\)',
    ],
    KTH: [
      'return\\s+h\\.vals\\[0\\]',
      'return\\s+self\\.heap\\[0\\]',
      'return\\s+heap\\.element\\(\\)',
    ],
    TRIM: [
      {
        when: '^Heap size',
        then: [
          'h\\.popMin\\(\\)',
          'heapq\\.heappop\\(self\\.heap\\)',
          'heap\\.size\\(\\)\\s*>\\s*k\\)\\s*heap\\.remove\\(\\)',
        ],
      },
      {
        when: '^Size',
        then: [
          ['return\\s+func\\(v int\\)', 'h\\.popMin\\(\\)'],
          ['def add\\(', 'heapq\\.heappop\\(self\\.heap\\)'],
          'heap\\.size\\(\\)\\s*>\\s*k\\)\\s*heap\\.remove\\(\\)',
        ],
      },
      'h\\.popMin\\(\\)',
      'heapq\\.heappop\\(self\\.heap\\)',
      'heap\\.size\\(\\)\\s*>\\s*k\\)\\s*heap\\.remove\\(\\)',
    ],
    DONE: [
      'return\\s+h\\.vals\\[0\\]',
      'return\\s+self\\.heap\\[0\\]',
      'return\\s+heap\\.element\\(\\)',
    ],
  },
  'prep-strings-find-anagram-substring-indices': {
    SEED: [
      "diff\\[p\\[i\\]-'a'\\]\\+\\+",
      'diff\\[pb\\[i\\]\\s*-\\s*A\\]\\s*\\+=\\s*1',
      'diff\\[\\(pb\\[i\\]',
    ],
    ADD: [
      "diff\\[s\\[i\\]-'a'\\]--",
      'diff\\[sb\\[i\\]\\s*-\\s*A\\]\\s*-=\\s*1',
      'diff\\[\\(sb\\[i\\]\\s*&\\s*0xff\\)\\s*-\\s*A\\]--',
    ],
    MATCH: [
      'append\\(out,\\s*i-len\\(p\\)\\+1\\)',
      'out\\.append\\(i\\s*-\\s*len\\(pb\\)\\s*\\+\\s*1\\)',
      'out\\.add\\(i\\s*-\\s*pb\\.length\\s*\\+\\s*1\\)',
    ],
    DROP: [
      "diff\\[s\\[i-len\\(p\\)\\]-'a'\\]\\+\\+",
      'diff\\[sb\\[i\\s*-\\s*len\\(pb\\)\\]\\s*-\\s*A\\]\\s*\\+=\\s*1',
      'diff\\[\\(sb\\[i\\s*-\\s*pb\\.length\\]',
    ],
    CHECK: ['d\\s*!=\\s*0'],
    DONE: ['return\\s+out\\b', 'return\\s+res\\b'],
    INIT: ['return\\s+\\[\\]int\\{\\}', 'return\\s+\\[\\]\\s*$', 'return\\s+new\\s+int\\[0\\]'],
  },
  'prep-trees-populate-next-pointers-to-right': {
    INIT: ['leftmost\\s*(:=|=)\\s*root'],
    DROP: ['cur\\s*(:=|=)\\s*leftmost'],
    WIRE_LR: [
      'cur\\.Left\\.Next\\s*=\\s*cur\\.Right\\b',
      'cur\\.left\\.next\\s*=\\s*cur\\.right\\b',
    ],
    WIRE_GAP: [
      'cur\\.Right\\.Next\\s*=\\s*cur\\.Next\\.Left\\b',
      'cur\\.right\\.next\\s*=\\s*cur\\.next\\.left\\b',
    ],
    STEP: ['cur\\s*=\\s*cur\\.[Nn]ext\\b'],
    DONE: ['return\\s+root\\b'],
  },
  'prep-trees-print-vertical': {
    INIT: [
      'q\\s*:=\\s*\\[\\]pair\\{\\{root,\\s*0\\}\\}',
      'q\\.append\\(\\(root,\\s*0\\)\\)',
      'nodeQ\\.add\\(root\\)',
    ],
    DEQUEUE: ['p\\s*:=\\s*q\\[0\\]', '\\.popleft\\(\\)', 'nodeQ\\.poll\\(\\)'],
    PLACE: [
      'cols\\[p\\.col\\]\\s*=\\s*append\\(cols\\[p\\.col\\]',
      'cols\\.setdefault\\(col,',
      'cols\\.computeIfAbsent\\(col,',
    ],
    PUSH_LEFT: [
      'append\\(q,\\s*pair\\{p\\.node\\.Left',
      'q\\.append\\(\\(node\\.left,\\s*col\\s*-\\s*1\\)\\)',
      'nodeQ\\.add\\(node\\.left\\)',
    ],
    PUSH_RIGHT: [
      'append\\(q,\\s*pair\\{p\\.node\\.Right',
      'q\\.append\\(\\(node\\.right,\\s*col\\s*\\+\\s*1\\)\\)',
      'nodeQ\\.add\\(node\\.right\\)',
    ],
    DONE: ['return\\s+out\\b'],
  },
  'prep-arrays-find-majority-element--frequency-map': {
    INIT: ['counts\\s*:=\\s*make', 'counts\\s*=\\s*\\{\\}', 'Map<Long,\\s*Integer>\\s+counts'],
    THRESHOLD: ['threshold\\s*:?=\\s*len\\(nums\\)', 'int\\s+threshold\\s*=\\s*nums\\.length'],
    COUNT: [
      'counts\\[value\\]\\+\\+',
      'counts\\[value\\]\\s*=\\s*counts\\.get\\(',
      'int\\s+count\\s*=\\s*counts\\.getOrDefault',
    ],
    FOUND: ['return\\s+value\\b'],
    MISS: ['return\\s+0\\b'],
  },
  'imp-1-subset-component--iterative-subset-dsu': {
    INIT: [
      'active\\s*:=\\s*\\[\\]uint64\\{\\}',
      '^\\s*active\\s*=\\s*\\[value',
      'List<Long>\\s+active\\s*=',
    ],
    SPLIT: ['^\\s*(?:int\\s+)?inactive\\s*:?=\\s*len|^\\s*int\\s+inactive\\s*='],
    MASK: [
      'parent\\s*:=\\s*\\[64\\]uint8\\{\\}',
      '^\\s*parent\\s*=\\s*list\\(range\\(64\\)\\)',
      'int\\[\\]\\s+parent\\s*=\\s*new int\\[64\\]',
    ],
    MERGE: ['^\\s*parent\\[left\\]\\s*=\\s*right'],
    SAME: ['if\\s*\\(?left\\s*!=\\s*right'],
    COUNT: ['^\\s*total\\s*\\+=\\s*(?:int64\\()?components'],
    DONE: ['return\\s+total\\s*<<\\s*inactive'],
  },
  'imp-25-critical-connections-in-a-network--edge-removal-reachability-check': {
    INIT: [
      '^\\s*bridges\\s*:=\\s*make\\(',
      '^\\s*bridges\\s*:\\s*List\\[List\\[int\\]\\]\\s*=\\s*\\[\\]',
      '^\\s*List<List<Integer>>\\s+bridges\\s*=\\s*new\\b',
    ],
    EXCLUDE: ['^\\s*for\\b.*\\bexcluded\\b'],
    POP: [
      '^\\s*node\\s*:=\\s*stack\\[len\\(stack\\)\\s*-\\s*1\\]',
      '^\\s*(?:int\\s+)?node\\s*=\\s*stack\\.pop\\(\\)',
    ],
    BRIDGE: ['^\\s*bridges\\s*=\\s*append\\(bridges', '^\\s*bridges\\.(?:append|add)\\('],
    KEEP: ['^\\s*if\\s*\\(?\\s*(?:!|not\\s+)visited\\[(?:connection\\[1\\]|target)\\]'],
    DONE: ['^\\s*return\\s+bridges\\b'],
  },
  'max-subarray-sum-k--prefix-sum-window-query': {
    INIT: ['^\\s*if \\(?k <= 0'],
    ALLOC: ['^\\s*(?:int\\[\\] )?prefix :?= '],
    PREFIX: ['prefix\\[index ?\\+ ?1\\] = prefix\\[index\\]', 'prefix\\.append\\(prefix\\[-1\\]'],
    SEED: ['^\\s*(?:int )?best :?= prefix\\[k\\]'],
    BEST: ['^\\s*best = windowSum', '^\\s*best = (?:Math\\.)?max\\(best'],
    QUERY: ['^\\s*if windowSum > best', '^\\s*best = (?:Math\\.)?max\\(best'],
    DONE: [{ when: 'return 0\\b', then: ['^\\s*return 0;?\\s*$'] }, '^\\s*return best;?\\s*$'],
  },
};
