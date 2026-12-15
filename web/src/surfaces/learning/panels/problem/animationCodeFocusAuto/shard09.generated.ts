/**
 * Code-focus patterns for the prep-tier problem library, shard 09 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-14-the-earliest-moment-when-everyone-become-friends': {
    INIT: ['sort\\.Sort\\(|\\blogs\\.sort\\(|sorted\\(logs|Arrays\\.sort\\(logs'],
    UNION: [
      { when: 'already in the same component', then: ['if\\s*\\(?rx\\s*==\\s*ry\\b'] },
      'parent\\[ry\\]\\s*=\\s*rx\\b',
    ],
    CONNECTED: ['if\\s*\\(?groups\\s*==\\s*1\\b'],
    DONE: [{ when: '-1|never fully connects', then: ['return\\s+-1\\b'] }, 'return\\s+l\\[0\\]'],
  },
  'imp-19-maximum-score-of-a-node-sequence': {
    INIT: ['\\btop3\\s*:?=\\s*(?:make\\(|\\[\\[\\])|\\btop3\\s*=\\s*new\\s+ArrayList'],
    TOP3: ['\\btop3\\[u\\]\\s*=\\s*_?insert_?[Tt]op3\\(', '^\\s*insertTop3\\(top3\\.get\\(u\\)'],
    EDGE: [['\\bres\\s*:?=\\s*-1\\b', '^\\s*for\\b.*\\bedges\\b']],
    IMPROVE: ['^\\s*res\\s*=\\s*s\\b'],
    TRY: ['if\\s*\\(?\\s*s\\s*>\\s*res\\b'],
    SKIP: ['if\\s*\\(?\\s*b\\s*==\\s*u\\s*(?:\\|\\||or)\\s*b\\s*==\\s*a\\b'],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-38-nested-list-weight-sum': {
    INIT: ['^\\s*(?:sum\\s*:=\\s*0|total\\s*=\\s*0|int\\s+sum\\s*=\\s*0)\\b'],
    DESCEND: ['\\+=\\s*_?bt_?[dD]epth_?[sS]um\\('],
    ADD: ['\\+=\\s*item\\.[vV]al\\s*\\*\\s*depth\\b'],
    ASCEND: ['^\\s*return\\s+(?:sum|total)\\b'],
    DONE: ['return\\s+_?bt_?[dD]epth_?[sS]um\\(\\w+,\\s*1\\)'],
  },
  'imp-43-permutations': {
    INIT: ['(?:btPermStr|_bt_perm_str)\\(path,\\s*0,'],
    SWAP: [
      'path\\[low\\],\\s*path\\[i\\]\\s*=\\s*path\\[i\\],\\s*path\\[low\\]',
      'char\\s+tmp\\s*=\\s*path\\[low\\]',
    ],
    RECORD: ['\\*res\\s*=\\s*append\\(\\*res|res\\.append\\(|res\\.add\\('],
    UNDO: [
      [
        '(?:btPermStr|_bt_perm_str)\\(path,\\s*low\\s*\\+\\s*1',
        'path\\[low\\],\\s*path\\[i\\]\\s*=|^\\s*tmp\\s*=\\s*path\\[low\\]',
      ],
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-arrays-self-exclude-product': {
    INIT: ['out\\s*:=\\s*make\\(', 'out\\s*=\\s*\\[0\\]', 'long\\[\\]\\s+out\\s*='],
    PREFIX: [
      {
        when: 'Carry the prefix forward',
        then: ['out\\[i\\]\\s*=\\s*out\\[i\\s*-\\s*1\\]\\s*\\*\\s*nums\\[i\\s*-\\s*1\\]'],
      },
      { when: 'identity', then: ['out\\[0\\]\\s*=\\s*1\\b'] },
    ],
    SUFFIX: [
      { when: 'Suffix pass begins', then: ['suffix\\s*:?=\\s*1\\b'] },
      { when: 'Fold', then: ['suffix\\s*\\*=\\s*nums\\[i\\]'] },
      { when: 'Multiplying the left product', then: ['out\\[i\\]\\s*\\*=\\s*suffix\\b'] },
    ],
    DONE: ['return\\s+out\\b'],
  },
  'prep-design-design-parking-system': {
    INIT: [
      '\\[4\\]int\\{0,\\s*big,\\s*medium,\\s*small\\}',
      'self\\.slots\\s*=\\s*\\[0,\\s*big,\\s*medium,\\s*small\\]',
      'slots\\s*=\\s*new int\\[\\]\\{0,\\s*big,\\s*medium,\\s*small\\}',
    ],
    ADD: ['slots\\[carType\\]--', 'slots\\[car_type\\]\\s*-=\\s*1'],
    REJECT: ['return\\s+false\\b', 'return\\s+False\\b'],
    DONE: [
      'type\\s+ParkingSystem\\s+struct\\{\\s*slots\\s+\\[4\\]int\\s*\\}',
      '^class\\s+ParkingSystem:',
      'class\\s+ParkingSystem\\s*\\{',
    ],
  },
  'prep-hash-maps-find-x-to-make-array-sum-to-k': {
    INIT: ['sort\\.Ints\\(a\\)', 'a\\.sort\\(\\)', 'Arrays\\.sort\\(a\\)'],
    BOUNDS: [
      'lo,\\s*hi\\s*:=\\s*a\\[0\\],\\s*a\\[len\\(a\\)-1\\]',
      'lo, hi = a\\[0\\], a\\[-1\\]',
      'long lo = a\\[0\\], hi = a\\[a\\.length - 1\\];',
    ],
    TEST: ['cappedSum\\(a,\\s*mid\\)\\s*>=\\s*target', 'capped_sum\\(a,\\s*mid\\)\\s*>=\\s*target'],
    DONE: ['return\\s+lo\\b'],
  },
  'prep-intervals-distance-of-nearest-stores': {
    INIT: [
      'res\\s*:=\\s*make\\(\\[\\]float64',
      'res\\s*=\\s*\\[0\\.0\\]\\s*\\*\\s*len\\(customers\\)',
      'res\\s*=\\s*new\\s+double\\[customers\\.length\\]',
    ],
    CUSTOMER: ['best\\s*:?=\\s*-1\\.0'],
    IMPROVE: ['best\\s*=\\s*d\\b'],
    KEEP: ['best\\s*<\\s*0\\s*\\|\\|\\s*d\\s*<\\s*best', 'best\\s*<\\s*0\\s*or\\s*d\\s*<\\s*best'],
    RECORD: ['res\\[i\\]\\s*=\\s*best\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-linked-lists-detect-loop': {
    INIT: [
      'slow,\\s*fast\\s*:=\\s*head,\\s*head',
      'slow,\\s*fast\\s*=\\s*head,\\s*head',
      'slow\\s*=\\s*head,\\s*fast\\s*=\\s*head',
    ],
    STEP: ['fast\\s*=\\s*fast\\.[Nn]ext\\.[Nn]ext'],
    MEET: ['slow\\s*(==|is)\\s*fast'],
    RESET: ['\\bslow\\s*=\\s*head\\b(?!,)'],
    WALK: [
      '^\\t{4}slow\\s*=\\s*slow\\.Next',
      '^ {16}slow\\s*=\\s*slow\\.next',
      '^ {20}slow\\s*=\\s*slow\\.next;',
    ],
    ENTRY: ['return\\s+slow\\b'],
    NULL: ['^\\treturn nil$', '^ {4}return None$', '^ {8}return null;$'],
  },
  'prep-math-count-set-bits-in-number': {
    INIT: ['count\\s*:?=\\s*0\\b'],
    SELECT: ['n\\s*!=\\s*0'],
    CLEAR: ['n\\s*&=\\s*n\\s*-\\s*1'],
    DONE: ['return\\s+count\\b'],
  },
  'prep-math-maximum-number-of-visible-points': {
    INIT: ['same\\s*:?=\\s*0\\b'],
    DUP: ['\\+\\s*360\\b'],
    GROW: ['j\\s*(\\+\\+|\\+=\\s*1)'],
    BEST: ['res\\s*=\\s*j\\s*-\\s*i\\b'],
    SHRINK: [
      ['res,\\s*j\\s*:=\\s*0,\\s*0', 'for\\s+i\\s*:=\\s*0;\\s*i\\s*<\\s*n;\\s*i\\+\\+'],
      ['res,\\s*j\\s*=\\s*0,\\s*0', 'for\\s+i\\s+in\\s+range\\(n\\)'],
      [
        'int\\s+res\\s*=\\s*0,\\s*j\\s*=\\s*0',
        'for\\s*\\(int\\s+i\\s*=\\s*0;\\s*i\\s*<\\s*n;\\s*i\\+\\+\\)',
      ],
    ],
    DONE: ['return\\s+res\\s*\\+\\s*same\\b'],
  },
  'prep-math-next-greater-element-iii': {
    INIT: ['s\\s*:=\\s*\\[\\]byte', 's\\s*=\\s*list\\(', 'char\\[\\]\\s*s\\s*='],
    SCAN_PIVOT: ['i\\s*(--|-=\\s*1)'],
    PIVOT: ['if\\s*\\(?\\s*i\\s*<\\s*0'],
    SCAN_SWAP: ['j\\s*(--|-=\\s*1)'],
    FIND_SWAP: ['s\\[j\\]\\s*<=\\s*s\\[i\\]'],
    SWAP: ['s\\[i\\],\\s*s\\[j\\]\\s*=\\s*s\\[j\\],\\s*s\\[i\\]', 's\\[i\\]\\s*=\\s*s\\[j\\];'],
    REVERSE_START: [
      'l,\\s*r\\s*:=\\s*i\\s*\\+\\s*1',
      'l,\\s*r\\s*=\\s*i\\s*\\+\\s*1',
      'l\\s*=\\s*i\\s*\\+\\s*1',
    ],
    REVERSE_SWAP: [
      's\\[l\\],\\s*s\\[r\\]\\s*=\\s*s\\[r\\],\\s*s\\[l\\]',
      's\\[l\\]\\s*=\\s*s\\[r\\];',
    ],
    DONE: ['return\\s+(\\(int\\)\\s*)?val\\b'],
    NO_PIVOT: ['return\\s+-1\\b'],
    OVERFLOW: [
      ['val\\s*>\\s*(?:math\\.MaxInt32|INT32_MAX|Integer\\.MAX_VALUE)', 'return\\s+-1\\b'],
    ],
  },
  'prep-stacks-queues-calculate-infix': {
    INIT: [
      'var nums \\[\\]int64',
      'nums\\s*=\\s*\\[\\]',
      'ArrayList<Long> nums = new ArrayList<>\\(\\)',
    ],
    PUSH_NUM: ['append\\(nums,\\s*val\\)', 'nums\\.append\\(val\\)', 'nums\\.add\\(val\\)'],
    PUSH_OP: ['append\\(ops,\\s*c\\)', 'ops\\.append\\(c\\)', 'ops\\.add\\(c\\)'],
    APPLY: [
      {
        when: 'arrives',
        then: [
          '^\\t\\t\\tapplyTop\\(\\)',
          '^ {12}apply_top\\(\\)',
          '^ {16}applyTop\\(nums, ops\\);',
        ],
      },
      {
        when: 'End of expression',
        then: ['^\\t\\tapplyTop\\(\\)', '^ {8}apply_top\\(\\)', '^ {12}applyTop\\(nums, ops\\);'],
      },
    ],
    APPLIED: [
      'append\\(nums,\\s*applyInfix\\(',
      'nums\\.append\\(apply_infix\\(',
      'nums\\.add\\(applyInfix\\(',
    ],
    DONE: ['return\\s+nums\\[0\\]', 'return\\s+nums\\.get\\(0\\)'],
  },
  'prep-strings-longest-substring-with-unique': {
    INIT: [
      'last\\s*:=\\s*map\\[',
      'last\\s*=\\s*\\{\\}',
      'Map<Byte,\\s*Integer>\\s*last\\s*=\\s*new HashMap',
    ],
    READ: [
      'idx,\\s*ok\\s*:=\\s*last\\[c\\]',
      'c\\s+in\\s+last\\s+and\\s+last\\[c\\]\\s*>=\\s*l',
      'idx\\s*!=\\s*null\\s*&&\\s*idx\\s*>=\\s*l',
    ],
    BEST: ['best\\s*=\\s*r\\s*-\\s*l\\s*\\+\\s*1'],
    JUMP: ['l\\s*=\\s*idx\\s*\\+\\s*1', 'l\\s*=\\s*last\\[c\\]\\s*\\+\\s*1'],
    RECORD: ['last\\[c\\]\\s*=\\s*r\\b', 'last\\.put\\(c,\\s*r\\)'],
    DONE: ['return\\s+best\\b'],
    STALE: [
      'idx,\\s*ok\\s*:=\\s*last\\[c\\]',
      'c\\s+in\\s+last\\s+and\\s+last\\[c\\]\\s*>=\\s*l',
      'idx\\s*!=\\s*null\\s*&&\\s*idx\\s*>=\\s*l',
    ],
  },
  'prep-strings-min-insertions-to-form-palin': {
    INIT: ['n\\s*:=\\s*len\\(s\\)', 'n\\s*=\\s*len\\(b\\)', 'int n\\s*=\\s*b\\.length'],
    BASE: ['dp\\[i\\]\\[i\\]\\s*=\\s*1'],
    SKIP: ['dp\\[l\\]\\[r\\]\\s*=\\s*max\\(dp\\[l', 'dp\\[l\\]\\[r\\]\\s*=\\s*Math\\.max\\(dp\\[l'],
    MATCH: ['dp\\[l\\]\\[r\\]\\s*=\\s*dp\\[l\\s*\\+\\s*1\\]\\[r\\s*-\\s*1\\]\\s*\\+\\s*2'],
    DONE: ['return\\s+n\\s*-\\s*dp\\[0\\]\\[n\\s*-\\s*1\\]'],
  },
  'prep-strings-ransom-note': {
    INIT: ['cnt\\s*:=\\s*map\\[', 'cnt\\s*=\\s*\\{\\}', 'cnt\\s*=\\s*new HashMap'],
    COUNT: [
      'cnt\\[magazine\\[i\\]\\]\\+\\+',
      'cnt\\[b\\]\\s*=\\s*cnt\\.get\\(b',
      'cnt\\.merge\\(b,',
    ],
    CHECK: [
      'if\\s+cnt\\[c\\]\\s*==\\s*0',
      'if\\s+cnt\\.get\\(b,\\s*0\\)\\s*==\\s*0',
      'if\\s*\\(v\\s*==\\s*0\\)',
    ],
    SPEND: ['cnt\\[c\\]--', 'cnt\\[b\\]\\s*-=\\s*1', 'cnt\\.put\\(b,\\s*v\\s*-\\s*1\\)'],
    DONE: ['return\\s+[Tt]rue\\b'],
    FAIL: ['return\\s+[Ff]alse\\b'],
  },
  'prep-trees-binary-tree-traversal-iteratively': {
    INIT: [
      'stack\\s*:=\\s*\\[\\]\\*TreeNode\\{\\}',
      'result,\\s*stack\\s*=\\s*\\[\\],\\s*\\[\\]',
      'Deque<TreeNode>\\s*stack\\s*=\\s*new\\s*ArrayDeque',
    ],
    PUSH: [
      'stack\\s*=\\s*append\\(stack,\\s*cur\\)',
      'stack\\.append\\(node\\)',
      'stack\\.push\\(node\\)',
    ],
    VISIT: [
      'out\\s*=\\s*append\\(out,\\s*cur\\.Val\\)',
      'result\\.append\\(node\\.val\\)',
      'result\\.add\\(node\\.value\\)',
    ],
    RIGHT: ['cur\\s*=\\s*cur\\.Right', 'node\\s*=\\s*node\\.right'],
    DONE: ['return\\s+out\\b', 'return\\s+result\\b'],
  },
  'prep-trees-flip-tree': {
    INIT: ['root\\.[Ll]eft,\\s*root\\.[Rr]ight\\s*=\\s*flipTree', 'root\\.left\\s*=\\s*newLeft\\b'],
    ENTER: ['flipTree\\(root\\.[Rr]ight\\)'],
    LEAF: ['root\\s*(==\\s*nil|is\\s+None|==\\s*null)'],
    SWAP: ['root\\.[Ll]eft,\\s*root\\.[Rr]ight\\s*=\\s*flipTree', 'root\\.left\\s*=\\s*newLeft\\b'],
    DONE: ['return\\s+root\\b'],
  },
  'prep-trees-is-bst': {
    INIT: ['valid\\(root,\\s*(nil|None|null),\\s*(nil|None|null)\\)'],
    VISIT: ['node\\s*(==\\s*(nil|null)|is\\s+None)'],
    PASS: ['valid\\(node\\.[Ll]eft,\\s*lo,\\s*node\\)'],
    DONE: ['valid\\(root,\\s*(nil|None|null),\\s*(nil|None|null)\\)'],
    FAIL: [
      'hi\\s*(!=\\s*nil|!=\\s*null|is\\s+not\\s+None)\\s*(&&|and)\\s*node\\.[Vv]al\\s*>=\\s*hi\\.[Vv]al',
    ],
  },
  'prep-trees-nary-tree-distance-of-two-nodes': {
    INIT: [
      'lca\\s*(:=|=)\\s*findLowestCommonAncestor\\(root',
      'lca\\s*=\\s*find_lowest_common_ancestor\\(\\s*root',
    ],
    LCA_DESCEND: [
      'findLowestCommonAncestor\\(child,\\s*a,\\s*b\\)',
      'find_lowest_common_ancestor\\(child,\\s*a,\\s*b\\)',
    ],
    LCA_HIT: ['return\\s+root\\b'],
    LCA_BUBBLE: ['return\\s+found\\b'],
    LCA_FOUND: [
      { when: 'only target that came back', then: ['return\\s+found\\b'] },
      'count\\s*>=\\s*2',
    ],
    LEVEL_START: ['frontier\\s*(:=|=)'],
    LEVEL_STEP: ['level\\s*(\\+\\+|\\+=\\s*1)'],
    LEVEL_HIT: ['return\\s+level\\b'],
    DONE: ['return\\s+levelDistance\\(lca', 'return\\s+level_distance\\(lca'],
    LEVEL_ZERO: [
      ['(?:func levelDistance|def level_distance|int levelDistance)\\(', 'return\\s+0\\b'],
    ],
  },
  'prep-trees-nary-tree-lowest-common-ancestor': {
    INIT: ['count\\s*(:=|=)\\s*0'],
    VISIT: [
      'findLowestCommonAncestor\\(child,\\s*a,\\s*b\\)',
      'find_lowest_common_ancestor\\(child,\\s*a,\\s*b\\)',
    ],
    PROPAGATE: ['return\\s+found\\b'],
    MISS: ['lca\\s*!=\\s*nil', 'lca\\s+is\\s+not\\s+None', 'lca\\s*!=\\s*null'],
    HIT: ['return\\s+root\\b'],
    'HIT-COUNT': ['count\\s*(\\+\\+|\\+=\\s*1)'],
    LCA: ['count\\s*>=\\s*2'],
    RESULT: ['count\\s*>=\\s*2'],
  },
  'prep-arrays-task-scheduler--priority-queue-cooldown-simulation': {
    INIT: [
      'frequencies\\s*:=\\s*map\\[',
      'available\\s*=\\s*\\[-count',
      'Map<Byte,\\s*Long>\\s+frequencies\\s*=',
    ],
    COUNT: ['frequencies\\[task\\]\\+\\+', 'Counter\\(tasks\\)', 'frequencies\\.put\\(task'],
    HEAP: [
      'heap\\.Init\\(&available\\)',
      'heapq\\.heapify\\(available\\)',
      'available\\.addAll\\(',
    ],
    TICK: ['^\\s*time\\s*(?:\\+\\+|\\+=\\s*1)'],
    RUN: [
      'remaining\\s*:=\\s*heap\\.Pop',
      'remaining\\s*=\\s*heapq\\.heappop',
      'long\\s+remaining\\s*=\\s*available\\.remove\\(\\)',
    ],
    COOL: ['cooling\\s*=\\s*append\\(cooling', 'cooling\\.append\\(', 'cooling\\.addLast\\('],
    IDLE: [
      'if\\s+available\\.Len\\(\\)\\s*>\\s*0',
      '^\\s*if\\s+available\\s*:',
      'if\\s*\\(\\s*!available\\.isEmpty\\(\\)\\s*\\)',
    ],
    RELEASE: [
      'heap\\.Push\\(&available',
      'heapq\\.heappush\\(available',
      'available\\.add\\(cooling',
    ],
    DONE: ['return\\s+time\\b'],
  },
  'bubble-sort--cocktail-shaker-passes': {
    INIT: ['^\\s*left, right :?= 0', '^\\s*int left = 0;'],
    CMP_UP: ['^\\s*if \\(?nums\\[index\\] > nums\\[index ?\\+ ?1\\]'],
    SWAP_UP: [
      '^\\s*nums\\[index\\], nums\\[index ?\\+ ?1\\] = ',
      [
        '^\\s*if \\(nums\\[index\\] > nums\\[index \\+ 1\\]\\)',
        '^\\s*int value = nums\\[index\\];',
      ],
    ],
    LOCK_RIGHT: ['^\\s*right(?:--| -= 1);?\\s*$'],
    CMP_DOWN: ['^\\s*if \\(?nums\\[index ?- ?1\\] > nums\\[index\\]'],
    SWAP_DOWN: [
      '^\\s*nums\\[index ?- ?1\\], nums\\[index\\] = ',
      [
        '^\\s*if \\(nums\\[index - 1\\] > nums\\[index\\]\\)',
        '^\\s*int value = nums\\[index - 1\\];',
      ],
    ],
    LOCK_LEFT: ['^\\s*left(?:\\+\\+| \\+= 1);?\\s*$'],
    DONE: [
      { when: 'return early', then: ['^\\s*return;?\\s*$'] },
      '^\\s*(?:for|while) \\(?left < right',
    ],
  },
  'imp-22-find-degree-of-vertex--explicit-adjacency-counting': {
    INIT: ['^\\s*(?:int\\s+)?degree\\s*:?=\\s*0\\b'],
    STEP: ['^\\s*degree\\s*(?:\\+\\+|\\+=\\s*1)'],
    DONE: ['^\\s*return\\s+degree\\b'],
  },
  'longest-substring--duplicate-shrinking-set': {
    INIT: ['^\\s*window :?= ', '^\\s*Set<Character> window = '],
    CLASH: [
      '^\\s*for window\\[s\\[right\\]\\]',
      '^\\s*while character in window',
      '^\\s*while \\(window\\.contains\\(character\\)\\)',
    ],
    DROP: ['^\\s*delete\\(window, s\\[left\\]\\)', '^\\s*window\\.remove\\('],
    ADD: ['^\\s*window\\[s\\[right\\]\\] = true', '^\\s*window\\.add\\(character\\)'],
    BEST: ['^\\s*best = length', '^\\s*best = (?:Math\\.)?max\\(best'],
    DONE: ['^\\s*return best;?\\s*$'],
  },
};
