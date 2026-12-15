/**
 * Code-focus patterns for the prep-tier problem library, shard 10 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-20-course-schedule': {
    INIT: ['\\bindeg\\b.*=\\s*(?:make\\(|\\[0\\]|new\\s+int)'],
    SEED: ['\\bq\\s*=\\s*append\\(q,\\s*i\\)', '\\bq\\s*=\\s*deque\\(', '\\bq\\.add\\(i\\)'],
    TAKE: [
      '\\border\\s*=\\s*append\\(order,\\s*v\\)',
      '\\border\\.append\\(v\\)',
      '\\border\\[count\\+\\+\\]\\s*=\\s*v\\b',
    ],
    FREE: ['\\bq\\s*=\\s*append\\(q,\\s*nb\\)', '\\bq\\.append\\(nb\\)', '\\bq\\.add\\(nb\\)'],
    LOWER: ['\\bindeg\\[nb\\]\\s*(?:--|-=\\s*1)'],
    DONE: [
      { when: 'no order exists|return null|cycle', then: ['return\\s+(?:nil|None|null)\\b'] },
      'return\\s+order\\b',
    ],
  },
  'imp-26-subsets': {
    INIT: [
      '^\\s*res\\s*:?=\\s*make\\(',
      '^\\s*res\\s*:\\s*List\\b.*=\\s*\\[\\]',
      '\\bres\\s*=\\s*new\\b',
    ],
    RECORD: [
      '\\*res\\s*=\\s*append\\(\\*res',
      'res\\.append\\(list\\(path\\)\\)',
      'res\\.add\\(new\\b.*\\(path\\)\\)',
    ],
    CHOOSE: ['path\\.(?:append|add)\\(a\\[i\\]\\)', 'append\\(path,\\s*a\\[i\\]\\)'],
    BACKTRACK: [
      'path\\.pop\\(\\)|path\\.remove\\(path\\.size\\(\\)\\s*-\\s*1\\)',
      '^\\s*for i := idx;',
    ],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-45-word-search-ii': {
    INIT: ['\\broot\\s*:?=\\s*(?:&trieNode\\{\\}|(?:new\\s+)?TrieNode\\(\\))'],
    TRY: ['\\(board,\\s*m,\\s*n,\\s*r,\\s*c,\\s*root\\b'],
    MATCH: ["board\\[r\\]\\[c\\]\\s*=\\s*'#'"],
    MISMATCH: [
      { when: "off the board|holds '#'", then: ['if\\s*\\(?\\s*r\\s*<\\s*0\\b'] },
      'if\\s*\\(?\\s*child\\s*(?:==\\s*nil|is\\s+None|==\\s*null)\\b',
    ],
    FOUND: [
      '\\*res\\s*=\\s*append\\(\\*res,\\s*child\\.word\\)|\\bres\\.(?:append|add)\\(child\\.word\\)',
    ],
    BACKTRACK: ['board\\[r\\]\\[c\\]\\s*=\\s*ch\\b'],
    SKIP: [
      {
        when: 'collected and cleared',
        then: ['if\\s*\\(?\\s*(?:child\\.word\\s*!=\\s*\\"\\"|!child\\.word\\.isEmpty\\(\\))'],
      },
      'if\\s*\\(?\\s*child\\s*(?:==\\s*nil|is\\s+None|==\\s*null)\\b',
    ],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-50-find-right-interval': {
    INIT: [
      '\\bsort\\.Slice\\(order\\b',
      '\\border\\s*=\\s*sorted\\(',
      '\\bArrays\\.sort\\(order\\b',
    ],
    INTERVAL: [
      '^\\s*for i, interval := range intervals\\b',
      '^\\s*for _, end in intervals:',
      ['\\bint\\[\\] res = new int\\[n\\]', '^\\s*for \\(int i = 0; i < n; i\\+\\+\\)'],
    ],
    MID: ['\\bmid\\s*:?=\\s*low\\s*\\+'],
    RIGHT: ['^\\s*below\\s*=\\s*mid\\b'],
    LEFT: ['^\\s*high\\s*=\\s*mid\\s*-\\s*1\\b'],
    NONE: ['\\bres(?:\\[i\\]\\s*=|\\.append\\().*-1\\)?;?$'],
    PICK: ['\\bres(?:\\[i\\]\\s*=|\\.append\\().*order\\[below\\s*\\+\\s*1\\]'],
    DONE: ['^\\s*return res;?$'],
  },
  'imp-72-maximum-and-sum-of-array': {
    INIT: [
      '^\\s*memo\\s*:=\\s*map\\[',
      '^\\s*memo\\s*:\\s*Dict\\[',
      '^\\s*Map<Integer,\\s*Integer>\\s+memo\\s*=',
    ],
    BASE: ['^\\s*return\\s+0\\b'],
    FILL: ['^\\s*memo\\[state\\]\\s*=\\s*res\\b', '^\\s*memo\\.put\\(state,\\s*res\\)'],
    DONE: ['^\\s*return\\s+(?:btMaxAndSum|_bt_max_and_sum)\\(nums,\\s*0,\\s*0\\b'],
  },
  'imp-79-partition-array-into-two-arrays-to-minimize-sum-': {
    INIT: ['\\btotal\\s*:?=\\s*0\\b'],
    SPLIT: ['\\bleft,\\s*right\\s*:?=|\\bleft\\s*=\\s*Arrays\\.copyOfRange\\('],
    LEFT: ['\\bls\\b.*=\\s*_?gen_?[sS]ubset_?[sS]ums\\(left\\)'],
    RIGHT: ['sort\\.Ints\\(rs\\[i\\]\\)|\\brs\\[i\\]\\.sort\\(\\)|Arrays\\.sort\\(rs\\[i\\]\\)'],
    PAIR: ['\\bidx\\s*:?=\\s*(?:sort\\.Search|bisect\\.bisect_left|lowerBound)\\('],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'prep-arrays-merge-two-sorted-arrays': {
    INIT: [
      'i,\\s*j,\\s*k\\s*:=\\s*m\\s*-\\s*1',
      'i,\\s*j,\\s*k\\s*=\\s*m\\s*-\\s*1',
      'int\\s+i\\s*=\\s*m\\s*-\\s*1,\\s*j\\s*=\\s*n\\s*-\\s*1',
    ],
    COMPARE: [
      'i\\s*>=\\s*0\\s*&&\\s*a\\[i\\]\\s*>\\s*b\\[j\\]',
      'i\\s*>=\\s*0\\s*and\\s*a\\[i\\]\\s*>\\s*b\\[j\\]',
    ],
    WRITE: [
      { when: 'step i back', then: ['a\\[k\\]\\s*=\\s*a\\[i\\]'] },
      { when: 'step j back', then: ['a\\[k\\]\\s*=\\s*b\\[j\\]'] },
    ],
    DONE: ['for\\s+j\\s*>=\\s*0', 'while\\s+j\\s*>=\\s*0', 'while\\s*\\(\\s*j\\s*>=\\s*0\\s*\\)'],
  },
  'prep-intervals-schedule-meetings': {
    INIT: ['func\\s+canAttendAll\\(', 'def\\s+can_attend_all\\(', 'boolean\\s+canAttendAll\\('],
    SORT: ['\\.sort\\(', 'sort\\.Slice\\('],
    COMPARE: [
      '\\.Start\\s*<\\s*.*\\.End',
      'index - 1\\]\\[1\\] <= intervals\\[index\\]\\[0\\]',
      'intervals\\[i - 1\\]\\[1\\] > intervals\\[i\\]\\[0\\]',
    ],
    CONFLICT: ['return\\s+false', 'index - 1\\]\\[1\\] <= intervals\\[index\\]\\[0\\]'],
    OK: [
      '\\.Start\\s*<\\s*.*\\.End',
      'intervals\\[i - 1\\]\\[1\\] > intervals\\[i\\]\\[0\\]',
      'index - 1\\]\\[1\\] <= intervals\\[index\\]\\[0\\]',
    ],
    DONE: ['return\\s+true', 'return\\s+all\\('],
  },
  'prep-linked-lists-delete-every-kth-node-in-dll': {
    INIT: ['count\\s*(:=|=)\\s*0\\b'],
    COUNT: ['count\\+\\+', 'count\\s*\\+=\\s*1'],
    WALK: ['step\\+\\+', 'step\\s*\\+=\\s*1'],
    HIT: ['step\\s*==\\s*k\\b'],
    DELETE: [
      'prev,\\s*next\\s*:=\\s*cur\\.Prev,\\s*cur\\.Next',
      'prev,\\s*nxt\\s*=\\s*cur\\.prev,\\s*cur\\.next',
      'prev\\s*=\\s*cur\\.prev,\\s*next\\s*=\\s*cur\\.next',
    ],
    DONE: ['^\\treturn head$', '^ {4}return head$', '^ {8}return head;$'],
  },
  'prep-linked-lists-reverse-linked-list': {
    INIT: ['var\\s+prev\\s*\\*ListNode', '\\bprev\\s*=\\s*(None|null)\\b'],
    SAVE: ['\\b(next|nxt)\\s*(:=|=)\\s*head\\.(Next|next)\\b'],
    FLIP: ['head\\.(Next|next)\\s*=\\s*prev\\b'],
    'ADVANCE-PREV': ['\\bprev\\s*=\\s*head\\b'],
    'ADVANCE-HEAD': ['\\bhead\\s*=\\s*(next|nxt)\\b'],
    DONE: ['return\\s+prev\\b'],
  },
  'prep-math-sum-of-digits': {
    INIT: ['(sum|total)\\s*:?=\\s*0\\b'],
    PEEL: ['(sum|total)\\s*\\+=\\s*n\\s*%\\s*10', '(sum|total)\\s*\\+=\\s*digit'],
    SHIFT: ['n\\s*/=\\s*10\\b', 'n\\s*//=\\s*10'],
    DONE: ['return\\s+(sum|total)\\b'],
    ABS: ['n\\s*=\\s*-n\\b', 'digit\\s*=\\s*-digit', 'digit\\s*<\\s*0\\s*\\?\\s*-digit'],
  },
  'prep-matrices-longest-increasing-path': {
    INIT: ['memo\\s*:=\\s*make\\(', 'memo\\s*=\\s*\\[\\[0\\]', 'memo\\s*=\\s*new\\s+int'],
    VISIT: ['best\\s*:?=\\s*1\\b'],
    BLOCK: ['mat\\[ni\\]\\[nj\\]\\s*>\\s*mat\\[i\\]\\[j\\]'],
    MEMO: ['memo\\[i\\]\\[j\\]\\s*=\\s*best'],
    BEST: ['ans\\s*=\\s*v\\b'],
    STEP: ['mat\\[ni\\]\\[nj\\]\\s*>\\s*mat\\[i\\]\\[j\\]'],
    EXTEND: ['best\\s*=\\s*v\\b'],
    CACHE: ['return\\s+memo\\[i\\]\\[j\\]'],
    DONE: ['return\\s+ans\\b'],
  },
  'prep-matrices-word-search-on-board': {
    INIT: [
      'visited\\s*:=\\s*make\\(\\[\\]\\[\\]bool',
      'visited\\s*=\\s*\\[\\[False\\]',
      'boolean\\[\\]\\[\\]\\s*visited\\s*=\\s*new\\s+boolean',
    ],
    START: ['dfs\\([^)]*i,\\s*j,\\s*0\\)'],
    MARK: ['visited\\[i\\]\\[j\\]\\s*=\\s*true', 'visited\\[i\\]\\[j\\]\\s*=\\s*True'],
    REJECT: ['^\\t\\t\\treturn false$', '^ {12}return False$', '^ {12}return false;$'],
    MATCH: ['^\\t\\t\\treturn true$', '^ {12}return True$', '^ {12}return true;$'],
    UNMARK: ['visited\\[i\\]\\[j\\]\\s*=\\s*false', 'visited\\[i\\]\\[j\\]\\s*=\\s*False'],
    DONE: [
      { when: 'was found', then: ['dfs\\([^)]*i,\\s*j,\\s*0\\)'] },
      {
        when: 'not on the board',
        then: ['^\\treturn false$', '^ {4}return False$', '^ {8}return false;$'],
      },
    ],
  },
  'prep-sorting-equal-sum-arrays-with-minimum-number-of-operations': {
    INIT: [
      'sum1,\\s*sum2\\s*:=\\s*0,\\s*0',
      'sum1\\s*=\\s*sum\\(nums1\\)',
      'long sum1 = 0,\\s*sum2\\s*=\\s*0;',
    ],
    SETUP: [
      'len\\(nums1\\)\\s*>\\s*len\\(nums2\\)\\s*\\*\\s*6',
      'nums1\\.length\\s*>\\s*nums2\\.length\\s*\\*\\s*6',
    ],
    SWAP: ['sum1\\s*>\\s*sum2'],
    DIFF: ['diff\\s*:?=\\s*sum2\\s*-\\s*sum1'],
    BUCKET: [
      'var contrib \\[6\\]int',
      'contrib\\s*=\\s*\\[0\\]\\s*\\*\\s*6',
      'contrib\\s*=\\s*new\\s+long\\[6\\]',
    ],
    TAKE: ['ops\\s*\\+=\\s*take'],
    DONE: ['return\\s+ops\\b'],
    IMPOSSIBLE: ['return\\s+-1\\b'],
    SKIP: ['\\btake\\s*:?=\\s*contrib\\['],
  },
  'prep-stacks-queues-calculate-postfix': {
    INIT: [
      'var\\s+stack\\s*\\[\\]int',
      '^\\s*stack\\s*=\\s*\\[\\]\\s*$',
      'long\\[\\]\\s*stack\\s*=\\s*new\\s+long\\[',
    ],
    PUSH: ['(?:append\\(|\\]\\s*=\\s*).*\\bsign\\s*\\*\\s*v\\b'],
    POP: [
      'b\\s*:=\\s*stack\\[len\\(stack\\)-1\\]',
      'b\\s*=\\s*stack\\[-1\\]',
      'b\\s*=\\s*stack\\[top\\s*-\\s*1\\]',
    ],
    APPLY: ['applyOp\\(a,\\s*b,\\s*tok\\)', 'apply_op\\(a,\\s*b,\\s*tok\\)'],
    DONE: ['return\\s+stack\\[0\\]'],
  },
  'prep-streams-io-count-words-in-file': {
    INIT: ['count\\s*:=\\s*0', 'count\\s*=\\s*0'],
    SCAN: [
      'for\\s+scanner\\.Scan\\(\\)',
      'while\\s*\\(\\s*scanner\\.hasNext\\(\\)\\s*\\)',
      '^\\s*count\\s*\\+=\\s*1\\b',
    ],
    DONE: ['return\\s+count,\\s*scanner\\.Err\\(\\)', 'return\\s+count\\b'],
  },
  'prep-strings-find-all-subset-words': {
    INIT: ['cnt\\s*:=\\s*map\\[byte\\]int\\{\\}', 'cnt\\s*=\\s*\\{\\}', 'cnt\\s*=\\s*new HashMap'],
    WORD: [
      'range\\s+words\\s*\\{',
      'for\\s+w\\s+in\\s+words:',
      'for\\s*\\(String\\s+w\\s*:\\s*words\\)',
    ],
    FIT: [
      'tmp\\[w\\[i\\]\\]\\+\\+',
      'tmp\\[b\\]\\s*=\\s*tmp\\.get\\(b,\\s*0\\)\\s*\\+\\s*1',
      'tmp\\.merge\\(',
    ],
    ACCEPT: ['append\\(out,\\s*w\\)', 'out\\.append\\(w\\)', 'out\\.add\\(w\\)'],
    OVER: ['ok\\s*=\\s*false', 'ok\\s*=\\s*False'],
    DONE: ['return\\s+out\\b'],
  },
  'prep-strings-is-isomorphic': {
    INIT: [
      'm1,\\s*m2\\s*:=\\s*map\\[',
      'm1:\\s*dict\\[.*\\]\\s*=\\s*\\{\\}',
      'Map<Integer,\\s*Integer>\\s*m1\\s*=\\s*new HashMap',
    ],
    SCAN: [
      'if\\s+v,\\s*ok\\s*:=\\s*m1\\[a\\]',
      'if\\s+a\\s+in\\s+m1\\s+and\\s+m1\\[a\\]\\s*!=\\s*b',
      'if\\s*\\(m1\\.containsKey\\(a\\)',
    ],
    MAP: ['m1\\[a\\]\\s*=\\s*b', 'm1\\.put\\(a,\\s*b\\)'],
    DONE: ['return\\s+true\\b', 'return\\s+True\\b'],
    CONFLICT: [
      'if\\s+v,\\s*ok\\s*:=\\s*m1\\[a\\]',
      'if\\s+a\\s+in\\s+m1\\s+and\\s+m1\\[a\\]\\s*!=\\s*b',
      'if\\s*\\(m1\\.containsKey\\(a\\)',
    ],
  },
  'prep-strings-minimum-remove-to-make-valid-parentheses': {
    INIT: ['var\\s+stack\\s*\\[\\]', 'stack\\s*=\\s*\\[\\]', 'stack\\s*=\\s*new ArrayList'],
    SKIP: [
      'for\\s+i\\s*:=\\s*0;\\s*i\\s*<\\s*len\\(buf\\)',
      'for\\s+i\\s+in\\s+range\\(len\\(buf\\)\\)',
      'for\\s*\\(int\\s+i\\s*=\\s*0;\\s*i\\s*<\\s*buf\\.length',
    ],
    DROP: ["buf\\[i\\]\\s*=\\s*'\\*'", "buf\\[i\\]\\s*=\\s*ord\\('\\*'\\)"],
    PUSH: ['stack\\s*=\\s*append\\(stack', 'stack\\.append\\(i\\)', 'stack\\.add\\(i\\)'],
    MATCH: ['stack\\s*=\\s*stack\\[', 'stack\\.pop\\(\\)', 'stack\\.remove\\(stack\\.size\\(\\)'],
    DONE: ['return\\s+string\\(res\\)', 'return\\s+res\\.decode', 'return\\s+new String\\(res,'],
  },
  'prep-strings-reverse-words': {
    INIT: [
      'b\\s*:=\\s*\\[\\]byte\\(s\\)',
      'b\\s*=\\s*bytearray\\(s\\.encode',
      'full\\s*=\\s*s\\.getBytes',
    ],
    TRIM: [
      "start\\s*<=\\s*end\\s*&&\\s*b\\[start\\]\\s*==\\s*' '",
      "start\\s*<=\\s*end\\s+and\\s+b\\[start\\]\\s*==\\s*ord\\('",
      "start\\s*<=\\s*end\\s*&&\\s*full\\[start\\]\\s*==\\s*' '",
    ],
    SWAP: ['b\\[l\\],\\s*b\\[r\\]\\s*=\\s*b\\[r\\],\\s*b\\[l\\]', 'b\\[l\\]\\s*=\\s*b\\[r\\];'],
    'AFTER-REVERSE': [
      'rev\\(0,\\s*len\\(b\\)-1\\)',
      'rev\\(0,\\s*len\\(b\\)\\s*-\\s*1\\)',
      'rev\\(b,\\s*0,\\s*b\\.length\\s*-\\s*1\\)',
    ],
    DONE: ['return\\s+string\\(b\\)', 'return\\s+b\\.decode', 'return\\s+new String\\(b,'],
    WORD: ['\\brev\\((?:b,\\s*)?i,\\s*j\\s*-\\s*1\\)'],
  },
  'prep-strings-reverse-words-in-a-string': {
    INIT: [
      'words\\s*:=\\s*strings\\.Fields\\(s\\)',
      'words\\s*=\\s*s\\.split\\(\\)',
      'words\\s*=\\s*s\\.trim\\(\\)\\.split\\(',
    ],
    SPLIT: [
      'words\\s*:=\\s*strings\\.Fields\\(s\\)',
      'words\\s*=\\s*s\\.split\\(\\)',
      'words\\s*=\\s*s\\.trim\\(\\)\\.split\\(',
    ],
    COMPARE: ['l\\s*<\\s*r', 'words\\.reverse\\(\\)', 'i\\s*>=\\s*0'],
    SWAP: [
      'words\\[l\\],\\s*words\\[r\\]\\s*=\\s*words\\[r\\],\\s*words\\[l\\]',
      'words\\.reverse\\(\\)',
      'out\\.append\\(words\\[i\\]\\)',
    ],
    DONE: [
      'return\\s+strings\\.Join\\(words',
      '\\.join\\(words\\)',
      'return\\s+out\\.toString\\(\\)',
    ],
  },
  'prep-strings-strings-differ-by-one-character': {
    INIT: [
      'L\\s*:=\\s*len\\(dict\\[0\\]\\)',
      'L\\s*=\\s*len\\(words\\[0\\]\\)',
      'int\\s+L\\s*=\\s*words\\[0\\]\\.length',
    ],
    COLUMN: [
      'for i := 0; i < L; i\\+\\+',
      'for i in range\\(L\\)',
      'for \\(int i = 0; i < L; i\\+\\+\\)',
    ],
    STORE: ['seen\\[p\\]\\s*=\\s*true', 'seen\\.add\\(p\\)'],
    FOUND: ['return true\\b', 'return True\\b'],
    DONE: ['^\\treturn false\\b', '^ {4}return False\\b', '^ {8}return false;'],
  },
  'prep-trees-binary-tree-right-side-view': {
    INIT: [
      '^\\s*res\\s*:=\\s*\\[\\]int\\{\\}',
      'res:\\s*List\\[int\\]\\s*=\\s*\\[\\]',
      'List<Long>\\s*res\\s*=\\s*new\\s+ArrayList',
    ],
    RECORD: [
      'res\\s*=\\s*append\\(res,\\s*node\\.Val\\)',
      'res\\.append\\(node\\.val\\)',
      'res\\.add\\(node\\.val\\)',
    ],
    VISIT: ['if\\s+depth\\s*==\\s*len\\(res\\)', 'if\\s*\\(depth\\s*==\\s*res\\.size\\(\\)\\)'],
    DONE: [
      {
        when: 'tree is empty',
        then: ['^\\s*if\\s*\\(?\\s*node\\s*(?:==\\s*nil|is None|==\\s*null)\\b'],
      },
      'return\\s+res\\b',
    ],
  },
  'prep-trees-binary-tree-vertical-order-traversal': {
    INIT: [
      'q\\s*:=\\s*\\[\\]item\\{\\{root,\\s*0\\}\\}',
      'q\\.append\\(\\(root,\\s*0\\)\\)',
      'queue\\.add\\(new Object\\[\\]\\{root,\\s*0\\}\\)',
    ],
    VISIT: [
      'cols\\[cur\\.col\\]\\s*=\\s*append\\(cols\\[cur\\.col\\],\\s*cur\\.node\\.Val\\)',
      'cols\\[col\\]\\.append\\(node\\.val\\)',
      'cols\\.computeIfAbsent\\(col',
    ],
    ENQUEUE: [
      'q\\s*=\\s*append\\(q,\\s*item\\{cur\\.node\\.(Left|Right)',
      'q\\.append\\(\\(node\\.(left|right),\\s*col\\s*[+-]\\s*1\\)\\)',
      'queue\\.add\\(new Object\\[\\]\\{node\\.(left|right)',
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-trees-serialize-and-deserialize-binary-tree': {
    INIT: [
      'var\\s+sb\\s+strings\\.Builder',
      'parts\\s*=\\s*\\[\\]',
      'StringBuilder\\s+sb\\s*=\\s*new\\s+StringBuilder\\(\\)',
    ],
    VISIT: [
      'sb\\.WriteString\\(strconv\\.Itoa\\(node\\.Val\\)',
      'parts\\.append\\(str\\(node\\.val\\)',
      'sb\\.append\\(Long\\.toString\\(node\\.val\\)\\)',
    ],
    NIL: [
      'sb\\.WriteString\\("null,"\\)',
      'parts\\.append\\("null,"\\)',
      'sb\\.append\\("null,"\\)',
    ],
    SERIALIZED: [
      'return\\s+sb\\.String\\(\\)',
      'return\\s+""\\.join\\(parts\\)',
      'return\\s+sb\\.toString\\(\\)',
    ],
    BUILD: [
      '&TreeNode\\{Val:\\s*val,\\s*Left:\\s*dfs\\(\\),\\s*Right:\\s*dfs\\(\\)\\}',
      'node\\s*=\\s*TreeNode\\(val\\)',
      'new\\s+TreeNode\\(val\\)',
    ],
    READ_NIL: [
      'tokens\\[idx\\]\\s*==\\s*"null"',
      'tokens\\[self\\._idx\\]\\s*==\\s*"null"',
      'tokens\\[idx\\]\\.equals\\("null"\\)',
    ],
    DONE: ['return\\s+dfs\\(\\)', 'return\\s+desDfs\\(\\)'],
  },
  'prep-trees-step-by-step-directions-from-a-binary-tree-node-to-another': {
    INIT: [
      'var\\s+sp,\\s*dp\\s+\\[\\]byte',
      'first,\\s*second\\s*=\\s*\\[\\],\\s*\\[\\]',
      'StringBuilder\\s+first\\s*=\\s*new\\s+StringBuilder\\(\\),\\s*second\\s*=\\s*new\\s+StringBuilder\\(\\)',
    ],
    'VISIT-START': [
      "\\*path\\s*=\\s*append\\(\\*path,\\s*'L'\\)",
      'out\\.append\\(\\"L\\"\\)',
      "out\\.append\\('L'\\)",
    ],
    'HIT-START': [
      'node\\.Val\\s*==\\s*val',
      'node\\.val\\s*==\\s*target',
      'node\\.value\\s*==\\s*target',
    ],
    'START-DONE': [
      'findPath\\(root,\\s*startValue,\\s*&sp\\)',
      'path\\(root,\\s*start,\\s*first\\)',
    ],
    'VISIT-DEST': [
      "\\*path\\s*=\\s*append\\(\\*path,\\s*'L'\\)",
      'out\\.append\\(\\"L\\"\\)',
      "out\\.append\\('L'\\)",
    ],
    'HIT-DEST': [
      'node\\.Val\\s*==\\s*val',
      'node\\.val\\s*==\\s*target',
      'node\\.value\\s*==\\s*target',
    ],
    'DEST-DONE': [
      'findPath\\(root,\\s*destValue,\\s*&dp\\)',
      'path\\(root,\\s*destination,\\s*second\\)',
    ],
    'PREFIX-MATCH': ['^\\s*i\\+\\+\\s*$', '^\\s*common\\s*\\+=\\s*1\\b', '\\bcommon\\+\\+;'],
    LCA: [
      'sp\\[i\\]\\s*==\\s*dp\\[i\\]',
      'first\\[common\\]\\s*==\\s*second\\[common\\]',
      'while\\s*\\(\\s*common\\s*<\\s*first\\.length\\(\\)',
    ],
    BUILD: [
      {
        when: 'no turns below',
        then: [
          'for\\s+k\\s*:=\\s*i;\\s*k\\s*<\\s*len\\(sp\\)',
          '\\"U\\"\\s*\\*\\s*\\(len\\(first\\)\\s*-\\s*common\\)',
          '\\"U\\"\\.repeat\\(first\\.length\\(\\)\\s*-\\s*common\\)',
        ],
      },
      "sb\\.WriteByte\\('U'\\)",
      '\\"U\\"\\s*\\*\\s*\\(len\\(first\\)\\s*-\\s*common\\)',
      '\\"U\\"\\.repeat\\(first\\.length\\(\\)\\s*-\\s*common\\)',
    ],
    DONE: [
      'sb\\.Write\\(dp\\[i:\\]\\)',
      '\\"\\"\\.join\\(second\\[common:\\]\\)',
      'second\\.substring\\(common\\)',
    ],
  },
  'prep-tries-implement-trie-methods': {
    INIT: [
      '&Trie\\{root:\\s*&TrieNode\\{\\}\\}',
      'self\\.root\\s*=\\s*TrieNode\\(\\)',
      'root\\s*=\\s*new\\s+TrieNode\\(\\)',
    ],
    OP: [
      {
        when: 'insert\\(',
        then: [
          'func \\(t \\*Trie\\) insert\\(word string\\) \\{',
          'def insert\\(self, word\\):',
          'void insert\\(String word\\) \\{',
        ],
      },
      {
        when: 'search\\(',
        then: [
          'func \\(t \\*Trie\\) search\\(word string\\) bool \\{',
          'def search\\(self, word\\):',
          'boolean search\\(String word\\) \\{',
        ],
      },
      {
        when: 'startsWith\\(',
        then: [
          'func \\(t \\*Trie\\) startsWith\\(prefix string\\) bool \\{',
          'def starts_with\\(self, prefix\\):',
          'boolean startsWith\\(String prefix\\) \\{',
        ],
      },
    ],
    CREATE: [
      'node\\.children\\[idx\\]\\s*=\\s*&TrieNode\\{\\}',
      'node\\.children\\[idx\\]\\s*=\\s*TrieNode\\(\\)',
      'node\\.children\\[idx\\]\\s*=\\s*new\\s+TrieNode\\(\\)',
    ],
    END: ['node\\.isEnd\\s*=\\s*true', 'node\\.is_end\\s*=\\s*True'],
    WALK: ['node\\s*=\\s*node\\.children\\[idx\\]'],
    HIT: [
      {
        when: 'search returns true',
        then: [
          'return\\s+node\\s*!=\\s*nil\\s*&&\\s*node\\.isEnd',
          'return\\s+node\\s+is not None\\s+and\\s+node\\.is_end',
          'return\\s+node\\s*!=\\s*null\\s*&&\\s*node\\.isEnd',
        ],
      },
      {
        when: 'startsWith returns true',
        then: [
          'return\\s+node\\s*!=\\s*nil(?!\\s*&&)',
          'return\\s+node\\s+is not None(?!\\s+and)',
          'return\\s+node\\s*!=\\s*null(?!\\s*&&)',
        ],
      },
    ],
    MISS: [
      {
        when: 'isEnd = false|prefix of some word',
        then: [
          'return\\s+node\\s*!=\\s*nil\\s*&&\\s*node\\.isEnd',
          'return\\s+node\\s+is not None\\s+and\\s+node\\.is_end',
          'return\\s+node\\s*!=\\s*null\\s*&&\\s*node\\.isEnd',
        ],
      },
      {
        when: "no '.' edge|fails immediately",
        then: ['return\\s+false\\b', 'return\\s+False\\b', 'return\\s+false;'],
      },
    ],
    DONE: [
      'func \\(t \\*Trie\\) startsWith\\(prefix string\\) bool \\{',
      'def starts_with\\(self, prefix\\):',
      'boolean startsWith\\(String prefix\\) \\{',
    ],
  },
  'prep-arrays-move-all-zeros-to-end--stable-buffer-rewrite': {
    INIT: [
      '\\bnonZeros\\s*:=\\s*make\\(',
      '\\bnon_zeros\\s*=\\s*\\[',
      '\\breordered\\s*=\\s*new\\s',
    ],
    KEEP: [
      'nonZeros\\s*=\\s*append\\(',
      '\\bnon_zeros\\s*=\\s*\\[',
      'reordered\\[write\\+\\+\\]\\s*=\\s*value',
    ],
    SKIP: ['if\\s*\\(?\\s*value\\s*!=\\s*0', '\\bnon_zeros\\s*=\\s*\\['],
    COPY: [
      'copy\\(nums,\\s*nonZeros\\)',
      'nums\\[:\\]\\s*=\\s*non_zeros',
      'System\\.arraycopy\\(reordered',
    ],
    FILL: [
      'nums\\[index\\]\\s*=\\s*0\\b',
      'nums\\[:\\]\\s*=\\s*non_zeros',
      'System\\.arraycopy\\(reordered',
    ],
    DONE: [
      'for\\s+index\\s*:=\\s*len\\(nonZeros\\)',
      'nums\\[:\\]\\s*=\\s*non_zeros',
      'System\\.arraycopy\\(reordered',
    ],
  },
  'prep-arrays-rotate-array--extra-buffer-copy': {
    INIT: ['k\\s*%=\\s*n\\b'],
    ALLOC: ['\\brotated\\s*:?=\\s*(?:make\\(|\\[0\\]|new\\s)'],
    PLACE: ['rotated\\[\\(index\\s*\\+\\s*k\\)\\s*%\\s*n\\]\\s*='],
    DONE: [
      { when: 'empty', then: ['^\\s*return;?$'] },
      'copy\\(nums,\\s*rotated\\)|nums\\[:\\]\\s*=\\s*rotated|System\\.arraycopy\\(rotated',
    ],
  },
  'imp-2-alien-dictionary--depth-first-character-order': {
    INIT: [
      'present\\s*:=\\s*\\[256\\]bool',
      'adjacency:\\s*Dict\\[str,\\s*Set\\[str\\]\\]\\s*=',
      'Map<Character,\\s*Set<Character>>\\s+adjacency\\s*=',
    ],
    EDGE: [
      'adjacency\\[first\\[character\\]\\]\\[second\\[character\\]\\]\\s*=\\s*true',
      'adjacency\\[left\\]\\.add\\(right\\)',
      'adjacency\\.get\\(first\\.charAt\\(character\\)\\)\\.add',
    ],
    ENTER: ['state\\[character\\]\\s*=\\s*1\\b', 'state\\.put\\(character,\\s*1\\)'],
    SEEN: [
      [
        '(?:state\\[character\\]|state\\.get\\(character,\\s*0\\)|currentState)\\s*==\\s*2',
        'return\\s+[tT]rue',
      ],
    ],
    CYCLE: [
      [
        '(?:state\\[character\\]|state\\.get\\(character,\\s*0\\)|currentState)\\s*==\\s*1',
        'return\\s+[fF]alse',
      ],
    ],
    FINISH: ['order\\s*=\\s*append\\(order,\\s*character\\)', 'order\\.append\\(character\\)'],
    REVERSE: [
      'for\\s+left,\\s*right\\s*:=\\s*0',
      'return\\s+""\\.join\\(reversed\\(order\\)\\)',
      'return\\s+order\\.reverse\\(\\)',
    ],
    DONE: [
      {
        when: 'proper prefix',
        then: [
          [
            'len\\(first\\)\\s*>\\s*len\\(second\\)|first\\.length\\(\\)\\s*>\\s*second\\.length\\(\\)',
            'return\\s+""',
          ],
        ],
      },
      {
        when: 'cycle',
        then: [
          [
            'present\\[character\\]\\s*&&\\s*!visit|if\\s+not\\s+visit\\(character\\)|if\\s*\\(!visit\\(character,',
            'return\\s+""',
          ],
        ],
      },
      'return\\s+string\\(order\\)',
      'return\\s+""\\.join\\(reversed\\(order\\)\\)',
      'return\\s+order\\.reverse\\(\\)',
    ],
  },
  'imp-6-find-shortest-path-with-dijkstra-s--bellman-ford-edge-relaxation': {
    INIT: [
      '\\bdistance\\s*:=\\s*make',
      '\\bdistance\\s*=\\s*\\[infinity\\]',
      'long\\[\\]\\s+distance\\s*=',
    ],
    SOURCE: ['distance\\[src\\]\\s*=\\s*0\\b'],
    PASS: [
      '\\bchanged\\s*:=\\s*false',
      '\\bchanged\\s*=\\s*False',
      'boolean\\s+changed\\s*=\\s*false',
    ],
    UNREACHED: [
      'if\\s*\\(?\\s*distance\\[(?:from|source)\\]\\s*==\\s*(?:infinity|Long\\.MAX_VALUE)',
    ],
    RELAX: ['distance\\[edge\\.[nN]ext\\]\\s*=\\s*candidate'],
    KEEP: ['if\\s*\\(?\\s*candidate\\s*<\\s*distance\\[edge\\.[nN]ext\\]'],
    STOP: [['if\\s*\\(?\\s*(?:!|not\\s+)changed', '\\bbreak\\b']],
    DONE: ['return\\s+distance\\b'],
  },
  'imp-71-maximal-square--rolling-row-dynamic-programming': {
    INIT: ['^\\s*(?:int\\s+)?best\\s*:?=\\s*0\\b'],
    ONE: ['dp\\[column\\]\\s*=\\s*(?:smallest\\s*\\+\\s*1|(?:Math\\.)?min\\()'],
    ZERO: ['dp\\[column\\]\\s*=\\s*0\\b'],
    DONE: ['return\\s+best\\s*\\*\\s*best\\b'],
  },
};
