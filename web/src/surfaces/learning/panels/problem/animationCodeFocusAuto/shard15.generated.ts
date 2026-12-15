/**
 * Code-focus patterns for the prep-tier problem library, shard 15 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-10-word-ladder': {
    INIT: [
      {
        when: 'check the end word first',
        then: [
          '^\\s*if\\s*\\(?\\s*(?:!wordSet\\[endWord\\]|end_word not in word_set|!wordSet\\.contains\\(endWord\\))',
        ],
      },
      '^\\s*(?:wordSet\\s*:=\\s*map\\[string\\]bool|word_set\\s*=\\s*set\\(word_list\\)|Set<String> wordSet\\s*=\\s*new HashSet)',
    ],
    SEED: [
      '^\\s*q\\s*:=\\s*\\[\\]string\\{beginWord\\}',
      '^\\s*q\\s*=\\s*deque\\(\\[begin_word\\]\\)',
      '^\\s*q\\.add\\(beginWord\\)',
    ],
    VISIT: ['\\bcur\\s*:?=\\s*(?:q\\[0\\]|q\\.popleft\\(\\)|q\\.poll\\(\\))'],
    ENQUEUE: ['^\\s*q\\s*=\\s*append\\(q, w\\)', '^\\s*q\\.(?:append|add)\\(w\\)'],
    FOUND: ['^\\s*if\\s*\\(?\\s*cur(?:\\s*==\\s*(?:endWord|end_word)\\b|\\.equals\\(endWord\\))'],
    DONE: [
      {
        when: 'before any search starts',
        then: [
          [
            '^\\s*if\\s*\\(?\\s*(?:!wordSet\\[endWord\\]|end_word not in word_set|!wordSet\\.contains\\(endWord\\))',
            '^\\s*return 0;?$',
          ],
        ],
      },
      {
        when: 'Queue drained|no transformation ladder exists',
        then: [['\\bsteps\\s*:?=\\s*0\\b', '^\\s*return 0;?$']],
      },
      '^\\s*return steps;?$',
    ],
  },
  'imp-30-decode-numbers': {
    INIT: ['_?bt_?[dD]ecode\\(digits,\\s*0,\\s*\\"\\"'],
    CHOOSE: ['_?bt_?[dD]ecode\\(s,\\s*idx\\s*\\+'],
    RECORD: ['\\*res\\s*=\\s*append\\(\\*res,\\s*path\\)', '\\bres\\.(?:append|add)\\(path\\)'],
    BACKTRACK: ['for\\b.*(?:range dict\\b|dict_map\\.items\\(\\)|dict\\.entrySet\\(\\))'],
    DONE: ['return\\s+res\\b'],
    SKIP: [
      'if\\s*\\(?idx\\s*\\+\\s*(?:len\\(key\\)|key\\.length\\(\\))\\s*<=\\s*(?:len\\(s\\)|s\\.length\\(\\))',
    ],
  },
  'imp-41-permutations': {
    INIT: ['copy\\(nums,\\s*a\\)', '\\bnums\\s*=\\s*(?:list\\(a\\)|a\\.clone\\(\\))'],
    CHOOSE: [
      'a\\[idx\\],\\s*a\\[i\\]\\s*=\\s*a\\[i\\],\\s*a\\[idx\\]',
      'int\\s+tmp\\s*=\\s*a\\[idx\\]',
    ],
    RECORD: [
      '\\*res\\s*=\\s*append\\(\\*res,\\s*row\\)',
      'res\\.append\\(list\\(a\\)\\)',
      'res\\.add\\(row\\)',
    ],
    BACKTRACK: [
      [
        '(?:btPerm|_bt_perm)\\(a,\\s*idx\\s*\\+\\s*1',
        'a\\[idx\\],\\s*a\\[i\\]\\s*=\\s*a\\[i\\],\\s*a\\[idx\\]|^\\s*tmp\\s*=\\s*a\\[idx\\]',
      ],
    ],
    DONE: ['return\\s+res\\b'],
  },
  'imp-49-kth-largest-element-in-an-array': {
    INIT: ['\\bn\\s*\\+\\s*1\\s*-\\s*k\\b'],
    PIVOT: ['\\bpivot\\s*:?=\\s*a\\[start\\]'],
    SCAN: [
      { when: '\u2265\\s*pivot', then: ['if\\s*\\(?\\s*a\\[i\\]\\s*<\\s*pivot'] },
      {
        when: '<\\s*pivot',
        then: [
          'a\\[pos\\],\\s*a\\[i\\]\\s*=\\s*a\\[i\\],\\s*a\\[pos\\]',
          'int\\s+tmp\\s*=\\s*a\\[pos\\]',
        ],
      },
      'if\\s*\\(?\\s*a\\[i\\]\\s*<\\s*pivot',
    ],
    PLACE: [
      'a\\[start\\],\\s*a\\[pos\\]\\s*=\\s*a\\[pos\\],\\s*a\\[start\\]',
      'int\\s+tmp\\s*=\\s*a\\[start\\]',
    ],
    RIGHT: ['pivot_?[iI]dx\\s*\\+\\s*1'],
    HIT: ['return\\s+a\\[pivot_?[iI]dx\\]'],
    LEFT: ['pivot_?[iI]dx\\s*-\\s*1'],
    BASE: ['return\\s+a\\[start\\]'],
  },
  'imp-67-longest-palindromic-subsequence': {
    INIT: [
      '^\\s*dp\\s*:=\\s*make\\(',
      '^\\s*dp\\s*=\\s*\\[\\[',
      '^\\s*long\\[\\]\\[\\]\\s+dp\\s*=',
    ],
    BASE: ['^\\s*dp\\[i\\]\\[i\\]\\s*=\\s*1\\b'],
    MATCH: ['^\\s*dp\\[i\\]\\[j\\]\\s*=\\s*dp\\[i\\s*\\+\\s*1\\]\\[j\\s*-\\s*1\\]\\s*\\+\\s*2\\b'],
    SKIP: ['^\\s*dp\\[i\\]\\[j\\]\\s*=\\s*(?:Math\\.)?max\\('],
    DONE: ['^\\s*return\\s+dp\\[0\\]\\[n\\s*-\\s*1\\]'],
  },
  'prep-database-department-top-three-salaries': {
    INIT: [
      'deptNames\\s*:=\\s*make\\(map',
      'dept_names\\s*=\\s*\\{\\}',
      'groups\\s*=\\s*new HashMap',
    ],
    GROUP: [
      'groupedEmployees\\[emp\\.DepartmentID\\]\\s*=\\s*append',
      'grouped\\.setdefault\\(',
      'groups\\.computeIfAbsent\\(',
    ],
    DEPT: [
      'for _, deptID := range sortedDeptIDs',
      'for dept_id in sorted\\(grouped\\)',
      'for \\(Map\\.Entry.*groups\\.entrySet\\(\\)\\)',
    ],
    RANK: [
      'sort\\.Slice\\(uniqueSalaries',
      'sorted\\(.*reverse=True\\)',
      '\\.sorted\\(Comparator\\.reverseOrder\\(\\)\\)',
    ],
    TOP3: ['limit\\s*:=\\s*3', '\\[:3\\]', '\\.limit\\(3\\)'],
    INCLUDE: [
      'topSalariesSet\\[emp\\.Salary\\]',
      'emp\\.salary in top',
      'salaries\\.contains\\(employee\\.salary\\)',
    ],
    SKIP: [
      'topSalariesSet\\[emp\\.Salary\\]',
      'emp\\.salary in top',
      'salaries\\.contains\\(employee\\.salary\\)',
    ],
    DEPT_DONE: [
      'results\\s*=\\s*append\\(results,\\s*deptHighEarners',
      'for dept_id in sorted\\(grouped\\)',
      'for \\(Map\\.Entry.*groups\\.entrySet\\(\\)\\)',
    ],
    DONE: ['return\\s+results\\b', 'return\\s+result\\b'],
  },
  'prep-design-read-n-characters-given-read4-ii-call-multiple-times': {
    INIT: [
      'return\\s+Solution\\{\\}',
      'self\\.buffer,\\s*self\\.index\\s*=\\s*\\[\\],\\s*0',
      'int index, size;',
    ],
    REFILL: [
      { when: 'end of file', then: ['^\\s*if\\s*\\(?\\s*(?:s\\.n4|size)\\s*==\\s*0\\b'] },
      's\\.n4\\s*=\\s*read4\\(',
      'self\\.read4\\(block\\)',
      'source\\.read\\(cache\\)',
    ],
    COPY: [
      'buf\\[total\\]\\s*=\\s*s\\.buf4\\[s\\.i4\\]',
      '^\\s*character\\s*=\\s*self\\.buffer\\[self\\.index\\]',
      'output\\[written\\+\\+\\]\\s*=\\s*cache\\[index\\+\\+\\]',
    ],
    READ: ['^\\s*return\\s+(?:total|written)\\b'],
    DONE: ['^\\s*return\\s+(?:total|written)\\b'],
  },
  'prep-intervals-merge-intervals': {
    SORT: ['sort\\.Slice\\(intervals', 'intervals\\.sort\\(', 'Arrays\\.sort\\(intervals'],
    SEED: [
      'res\\s*:=\\s*\\[\\]\\[\\]int\\{intervals\\[0\\]\\}',
      'res\\s*=\\s*\\[intervals\\[0\\]\\]',
      'res\\.add\\(intervals\\[0\\]\\)',
    ],
    EXTEND: ['last\\[1\\]\\s*=\\s*cur\\[1\\]'],
    NEW: ['res\\s*=\\s*append\\(res,\\s*cur\\)', 'res\\.append\\(cur\\)', 'res\\.add\\(cur\\)'],
    ABSORB: ['if\\s*\\(?\\s*cur\\[1\\]\\s*>\\s*last\\[1\\]'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-math-integer-to-english-words': {
    INIT: [
      'var\\s+parts\\s+\\[\\]string',
      'parts\\s*=\\s*\\[\\]',
      'List<String>\\s*parts\\s*=\\s*new\\s+ArrayList',
    ],
    CHUNK: ['^\\s*(?:for|while)\\s*\\(?\\s*(?:num|n)\\s*>\\s*0\\b'],
    NAME: ['helper\\(\\s*\\w+\\s*%\\s*1000\\s*\\)'],
    PREPEND: [
      'append\\(\\[\\]string\\{s\\}',
      'parts\\s*=\\s*\\[s\\]\\s*\\+\\s*parts',
      'parts\\.add\\(0,\\s*s\\)',
    ],
    SCALE: ['s\\s*\\+=.*thousands\\[idx\\]', 's\\s*\\+=.*THOUSANDS\\[idx\\]'],
    DONE: ['strings\\.Join\\(parts', '\\.join\\(parts\\)', 'String\\.join\\('],
    SKIP: ['%\\s*1000\\s*!=\\s*0'],
    ZERO: ['return\\s+\\"Zero\\"'],
  },
  'prep-stacks-queues-implement-queue-with-max': {
    INIT: [
      '^\\s*return &QueueWithMax\\{\\}',
      'self\\.queue\\s*=\\s*deque\\(\\)',
      'Deque<Long>\\s*queue\\s*=',
    ],
    ENQ_PUSH: [
      'append\\(q\\.queue,\\s*val\\)',
      'self\\.queue\\.append\\(val\\)',
      'queue\\.addLast\\(val\\)',
    ],
    ENQ_DQ_PUSH: [
      'append\\(q\\.maxDQ,\\s*val\\)',
      'self\\.max_dq\\.append\\(val\\)',
      'maxDQ\\.addLast\\(val\\)',
    ],
    ENQ_DROP: [
      'q\\.maxDQ\\s*=\\s*q\\.maxDQ\\[:len\\(q\\.maxDQ\\)-1\\]',
      'self\\.max_dq\\.pop\\(\\)',
      'maxDQ\\.pollLast\\(\\)',
    ],
    MAX: [
      'return\\s+q\\.maxDQ\\[0\\]',
      'return\\s+self\\.max_dq\\[0\\]',
      'return\\s+maxDQ\\.peekFirst\\(\\)',
    ],
    DEQ_POP: [
      'v\\s*:=\\s*q\\.queue\\[0\\]',
      'self\\.queue\\.popleft\\(\\)',
      'queue\\.pollFirst\\(\\)',
    ],
    DEQ_KEEP: [
      'q\\.maxDQ\\[0\\]\\s*==\\s*v',
      'self\\.max_dq\\[0\\]\\s*==\\s*v',
      'maxDQ\\.peekFirst\\(\\)\\s*==\\s*v',
    ],
    DEQ_DQ_POP: [
      'q\\.maxDQ\\s*=\\s*q\\.maxDQ\\[1:\\]',
      'self\\.max_dq\\.popleft\\(\\)',
      '\\bmaxDQ\\.pollFirst\\(\\)',
    ],
    DONE: [
      'return\\s+q\\.maxDQ\\[0\\]',
      'return\\s+self\\.max_dq\\[0\\]',
      'return\\s+maxDQ\\.peekFirst\\(\\)',
    ],
  },
  'prep-stacks-queues-simplify-path': {
    INIT: [
      'var\\s+stack\\s*\\[\\]string',
      '^\\s*stack\\s*=\\s*\\[\\]\\s*$',
      'Deque<String>\\s*stack\\s*=',
    ],
    SKIP: [
      'part\\s*==\\s*""\\s*\\|\\|\\s*part\\s*==\\s*"\\."',
      'part\\s*==\\s*""\\s*or\\s*part\\s*==\\s*"\\."',
      'part\\.equals\\(""\\)\\s*\\|\\|\\s*part\\.equals\\("\\."\\)',
    ],
    PUSH: ['append\\(stack,\\s*part\\)', 'stack\\.append\\(part\\)', 'stack\\.addLast\\(part\\)'],
    POP: [
      'stack\\s*=\\s*stack\\[:len\\(stack\\)-1\\]',
      'stack\\.pop\\(\\)',
      'stack\\.removeLast\\(\\)',
    ],
    DONE: [
      'return\\s+"/"\\s*\\+\\s*strings\\.Join\\(stack',
      'return\\s+"/"\\s*\\+\\s*"/"\\.join\\(stack\\)',
      'return\\s+sb\\.toString\\(\\)',
    ],
  },
  'prep-streams-io-check-palindrome-in-stream': {
    INIT: [
      'return\\s+&palindromeStream\\{\\}',
      'self\\.characters\\s*=\\s*\\[\\]',
      'StringBuilder\\s+characters\\s*=\\s*new\\s+StringBuilder\\(\\)',
    ],
    LETTER: ['\\bcharacters\\s*=\\s*append\\(ps\\.characters|\\bcharacters\\.append\\('],
    CHECK: ['\\bleft,\\s*right\\s*:?=\\s*0,|\\bint left = 0, right ='],
    MATCH: ['if\\s*\\(?\\s*(?:ps\\.|self\\.)?characters(?:\\[left\\]|\\.charAt\\(left\\))\\s*!='],
    DONE: [
      { when: 'returns false', then: ['return\\s+(?:false|False)\\b'] },
      { when: 'returns true', then: ['return\\s+(?:true|True)\\b'] },
    ],
    MISMATCH: [
      'if\\s*\\(?\\s*(?:ps\\.|self\\.)?characters(?:\\[left\\]|\\.charAt\\(left\\))\\s*!=',
    ],
  },
  'prep-strings-longest-common-prefix': {
    INIT: [
      '\\bfirst\\s*=\\s*strs\\[0\\]',
      'for\\s+i\\s*:=\\s*0;\\s*i\\s*<\\s*len\\(strs\\[0\\]\\)',
    ],
    COLUMN: [
      'c\\s*:=\\s*strs\\[0\\]\\[i\\]',
      'c\\s*=\\s*first\\[i\\]',
      'char\\s+c\\s*=\\s*first\\.charAt\\(i\\)',
    ],
    MATCH: ['strs\\[j\\]\\[i\\]\\s*!=\\s*c', 'strs\\[j\\]\\.charAt\\(i\\)\\s*!=\\s*c'],
    COLUMN_OK: ['for\\s*\\(?\\s*(?:int\\s+)?j\\b\\s*(?::=|=|in\\b)'],
    MISMATCH: [
      'return\\s+strs\\[0\\]\\[:i\\]',
      'return\\s+first\\[:i\\]',
      'return\\s+first\\.substring\\(0,\\s*i\\)',
    ],
  },
  'prep-strings-shortest-way-to-form-string': {
    INIT: [
      'res,\\s*j\\s*:=\\s*0,\\s*0',
      'res,\\s*j\\s*=\\s*0,\\s*0',
      'int\\s+res\\s*=\\s*0,\\s*j\\s*=\\s*0',
    ],
    PASS: [
      'for\\s+j\\s*<\\s*len\\(target\\)',
      'while\\s+j\\s*<\\s*len\\(tgt\\)',
      'while\\s*\\(j\\s*<\\s*tgt\\.length\\)',
    ],
    MATCH: ['j\\+\\+', 'j\\s*\\+=\\s*1'],
    ENDPASS: ['res\\+\\+', 'res\\s*\\+=\\s*1'],
    SKIP: ['source\\[i\\]\\s*==\\s*target\\[j\\]', 'src\\[i\\]\\s*==\\s*tgt\\[j\\]'],
    DONE: ['return\\s+res\\b'],
    FAIL: ['^\\s*return\\s+-1\\b'],
  },
  'prep-trees-convert-binary-search-tree-to-sorted-doubly-linked-list': {
    INIT: [
      'var\\s+first,\\s*last\\s*\\*TreeNode',
      'self\\.first\\s*=\\s*None',
      'first\\s*=\\s*null;',
    ],
    GO_LEFT: ['inorder\\(node\\.[Ll]eft\\)'],
    FIRST: ['(self\\.)?first\\s*=\\s*node\\b'],
    ADVANCE: ['(self\\.)?last\\s*=\\s*node\\b'],
    LINK: ['(self\\.)?last\\.[Rr]ight\\s*=\\s*node\\b'],
    GO_RIGHT: ['inorder\\(node\\.[Rr]ight\\)'],
    CLOSE: ['(self\\.)?first\\.[Ll]eft\\s*=\\s*(self\\.)?last\\b'],
    DONE: ['return\\s+(?:nil|None|null)\\b'],
  },
  'prep-trees-inorder-successor-in-bst': {
    INIT: ['cur\\s*(:=|=)\\s*root\\b'],
    CANDIDATE: ['res\\s*=\\s*cur\\b'],
    GO_RIGHT: ['cur\\s*=\\s*cur\\.[Rr]ight\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-trees-is-complete': {
    INIT: [
      'q\\s*:=\\s*\\[\\]\\*TreeNode\\{root\\}',
      'q\\s*=\\s*deque\\(\\[root\\]\\)',
      'q\\.add\\(root\\)',
    ],
    VISIT: [
      'node\\s*:=\\s*q\\[0\\]',
      'node\\s*=\\s*q\\.popleft\\(\\)',
      'node\\s*=\\s*q\\.get\\(head\\)',
    ],
    GAP: ['end\\s*=\\s*(true|True)'],
    DONE: ['^\\treturn\\s+true\\b', '^ {4}return\\s+True\\b', '^ {8}return\\s+true\\b'],
    BREAK: ['return\\s+(false|False)'],
  },
  'prep-trees-serialize-and-deserialize': {
    INIT: [
      'q\\s*:=\\s*\\[\\]\\*TreeNode\\{root\\}',
      'q\\s*=\\s*\\[root\\]',
      'queue\\.add\\(root\\)',
      '=\\s*\\[root\\]',
    ],
    ENQUEUE: [
      'q\\s*:=\\s*\\[\\]\\*TreeNode\\{root\\}',
      'q\\s*=\\s*\\[root\\]',
      'queue\\.add\\(root\\)',
      '=\\s*\\[root\\]',
    ],
    VISIT: [
      'parts\\s*=\\s*append\\(parts,\\s*itoa\\(node\\.Val\\)\\)',
      'parts\\.append\\(_itoa\\(node\\.val\\)\\)',
      'parts\\.add\\(itoa\\(node\\.val\\)\\)',
    ],
    NIL: [
      'parts\\s*=\\s*append\\(parts,\\s*"#"\\)',
      'parts\\.append\\("#"\\)',
      'parts\\.add\\("#"\\)',
    ],
    SERIALIZED: [
      'data\\s*:=\\s*joinComma\\(parts\\)',
      'data\\s*=\\s*_join_comma\\(parts\\)',
      'data\\s*=\\s*joinComma\\(parts\\)',
    ],
    BUILD: [
      '&TreeNode\\{Val:\\s*atoi\\(vals\\[idx\\]\\)\\}',
      'TreeNode\\(_atoi\\(vals\\[idx\\]\\)\\)',
      'new\\s+TreeNode\\(atoi\\(vals\\.get\\(token\\)\\)\\)',
    ],
    'READ-NIL': ['vals\\[idx\\]\\s*!=\\s*"#"', 'vals\\.get\\(token\\)\\.equals\\("#"\\)'],
    DONE: [
      'return\\s+data,\\s*deserializeTree\\(data\\)',
      'return\\s+data,\\s*_deserialize_tree\\(data\\)',
      'return\\s+new\\s+Object\\[\\]\\{data,\\s*deserializeTree\\(data\\)\\}',
    ],
  },
  'imp-13-robot-room-cleaner--iterative-backtracking-stack': {
    INIT: [
      '^\\s*visited\\s*:=\\s*map\\[',
      '^\\s*visited\\s*=\\s*\\{\\(0,\\s*0\\)\\}',
      '^\\s*visited\\.add\\("0,0"\\)',
    ],
    STACK: [
      '^\\s*stack\\s*:=\\s*\\[\\]cleaningFrame\\{\\{',
      '^\\s*stack\\s*=\\s*\\[\\[0,\\s*0,\\s*0,\\s*0\\]\\]',
      'stack\\.push\\(new int\\[\\]\\s*\\{0,\\s*0,\\s*0,\\s*0\\}',
    ],
    CLEAN: [
      { when: 'start cell', then: ['robot\\.[cC]lean\\(\\)'] },
      [
        '^\\s*(?:visited\\[position\\]\\s*=\\s*true|visited\\.add\\((?:next_)?position\\))',
        'robot\\.[cC]lean\\(\\)',
      ],
    ],
    POP: ['^\\s*stack\\s*=\\s*stack\\[:len\\(stack\\)-1\\]', '^\\s*stack\\.pop\\(\\);?\\s*$'],
    SKIP: [
      '^\\s*if\\s*\\(?\\s*(?:visited\\[position\\]|next_position in visited|visited\\.contains\\(position\\))',
    ],
    WALL: ['^\\s*if\\s*\\(?\\s*(?:!|not\\s+)robot\\.[mM]ove\\(\\)'],
    MOVE: ['^\\s*if\\s*\\(?\\s*(?:!|not\\s+)robot\\.[mM]ove\\(\\)'],
    PUSH: [
      '^\\s*stack\\s*=\\s*append\\(stack,\\s*cleaningFrame',
      '^\\s*stack\\.append\\(\\[next_position',
      'stack\\.push\\(new int\\[\\]\\s*\\{nextRow',
    ],
    DONE: ['^\\s*(?:for len\\(stack\\) > 0|while stack:|while \\(!stack\\.isEmpty\\(\\)\\))'],
  },
  'imp-14-the-earliest-moment-when-everyone-become-friends--binary-search-connectivity-time': {
    INIT: [
      '^\\s*ordered\\s*:=\\s*append\\(',
      '^\\s*ordered\\s*=\\s*sorted\\(logs\\)',
      '^\\s*int\\[\\]\\[\\]\\s*ordered\\s*=\\s*logs\\.clone\\(\\)',
    ],
    FULL: [
      'if\\s*!connectedBy\\(len\\(ordered\\)\\s*-\\s*1\\)',
      'if\\s+not\\s+connected_by\\(len\\(ordered\\)\\s*-\\s*1\\)',
      '!connectedBy\\(ordered,\\s*ordered\\.length\\s*-\\s*1',
    ],
    RANGE: ['^\\s*left,\\s*right\\s*:?=\\s*0,', '^\\s*int\\s+left\\s*=\\s*0;'],
    MID: ['^\\s*(?:int\\s+)?middle\\s*:?=\\s*left'],
    CHECK: ['if\\s*\\(?\\s*(?:connectedBy\\((?:ordered,\\s*)?middle|connected_by\\(middle)'],
    RIGHT: ['^\\s*right\\s*=\\s*middle\\b'],
    LEFT: ['^\\s*left\\s*=\\s*middle\\s*\\+\\s*1'],
    DONE: [
      {
        when: 'full check failed',
        then: [
          [
            'connectedBy\\(len\\(ordered\\)|connected_by\\(len\\(ordered\\)|connectedBy\\(ordered,\\s*ordered\\.length',
            'return\\s+-1\\b',
          ],
        ],
      },
      [
        '^\\s*(?:for|while)\\s*\\(?\\s*left\\s*<\\s*right',
        'return\\s+ordered\\[left\\]\\[0\\]\\s*;?\\s*$',
      ],
    ],
  },
  'imp-19-maximum-score-of-a-node-sequence--full-neighbor-path-enumeration': {
    INIT: ['^\\s*(?:int\\s+)?best\\s*:?=\\s*-1\\b'],
    EDGE: [['^\\s*(?:int\\s+)?best\\s*:?=\\s*-1\\b', '^\\s*for\\b.*\\bedges\\b']],
    IMPROVE: ['^\\s*best\\s*=\\s*(?:score\\b|max\\(|Math\\.max\\()'],
    TRY: ['^\\s*if\\s+score\\s*>\\s*best\\b', '^\\s*best\\s*=\\s*(?:max\\(|Math\\.max\\()'],
    SKIP: [
      {
        when: 'The only neighbour',
        then: ['^\\s*if\\s*\\(?\\s*first\\s*==\\s*(?:middleRight|middle_right)\\b'],
      },
      '^\\s*if\\s*\\(?\\s*fourth\\s*==\\s*(?:middleLeft|middle_left)\\s*(?:\\|\\||or)\\s*fourth\\s*==\\s*first\\b',
    ],
    DONE: ['^\\s*return\\s+best\\b'],
  },
  'imp-57-check-if-an-original-string-exists-given-two-enc--breadth-first-encoded-state-search': {
    INIT: ['^\\s*(?:ArrayDeque<State>\\s+)?queue\\s*:?=\\s*(?:\\[\\]encodedState|deque\\(|new)'],
    POP: ['queue\\[head\\]|queue\\.popleft\\(\\)|queue\\.removeFirst\\(\\)'],
    FOUND: ['^\\s*return\\s+(?:true|True);?\\s*$'],
    ENDSKIP: ['^\\s*continue;?\\s*$'],
    PUSH: [
      {
        when: "^s1's digit run",
        then: [
          'enqueue\\(.*\\bindex\\s*\\+\\s*1,\\s*(?:state\\.)?second_?[iI]ndex,\\s*(?:state\\.)?difference\\s*\\+\\s*value',
        ],
      },
      {
        when: "^s2's digit run",
        then: [
          'enqueue\\(.*(?:state\\.)?first_?[iI]ndex,\\s*index\\s*\\+\\s*1,\\s*(?:state\\.)?difference\\s*-\\s*value',
        ],
      },
      {
        when: 'hidden s1 letter covers',
        then: [
          'enqueue\\(.*(?:state\\.)?second_?[iI]ndex\\s*\\+\\s*1,\\s*(?:state\\.)?difference\\s*-\\s*1\\b',
        ],
      },
      {
        when: 'hidden s2 letter covers',
        then: [
          'enqueue\\(.*(?:state\\.)?first_?[iI]ndex\\s*\\+\\s*1,\\s*(?:state\\.)?second_?[iI]ndex,\\s*(?:state\\.)?difference\\s*\\+\\s*1\\b',
        ],
      },
      {
        when: 'letters match',
        then: [
          'enqueue\\(.*first_?[iI]ndex\\s*\\+\\s*1,\\s*(?:state\\.)?second_?[iI]ndex\\s*\\+\\s*1,\\s*0\\s*\\}?\\)',
        ],
      },
    ],
    SEEN: [
      {
        when: "^s1's digit run",
        then: [
          'enqueue\\(.*\\bindex\\s*\\+\\s*1,\\s*(?:state\\.)?second_?[iI]ndex,\\s*(?:state\\.)?difference\\s*\\+\\s*value',
        ],
      },
      {
        when: "^s2's digit run",
        then: [
          'enqueue\\(.*(?:state\\.)?first_?[iI]ndex,\\s*index\\s*\\+\\s*1,\\s*(?:state\\.)?difference\\s*-\\s*value',
        ],
      },
      {
        when: 'hidden s1 letter covers',
        then: [
          'enqueue\\(.*(?:state\\.)?second_?[iI]ndex\\s*\\+\\s*1,\\s*(?:state\\.)?difference\\s*-\\s*1\\b',
        ],
      },
      {
        when: 'hidden s2 letter covers',
        then: [
          'enqueue\\(.*(?:state\\.)?first_?[iI]ndex\\s*\\+\\s*1,\\s*(?:state\\.)?second_?[iI]ndex,\\s*(?:state\\.)?difference\\s*\\+\\s*1\\b',
        ],
      },
      {
        when: 'letters match',
        then: [
          'enqueue\\(.*first_?[iI]ndex\\s*\\+\\s*1,\\s*(?:state\\.)?second_?[iI]ndex\\s*\\+\\s*1,\\s*0\\s*\\}?\\)',
        ],
      },
    ],
    STUCK: [['difference\\s*<\\s*0', 'difference\\s*==\\s*0\\b']],
    MISS: ['^\\s*return\\s+(?:false|False);?\\s*$'],
  },
  'imp-58-climbing-stairs--top-down-memoization': {
    INIT: ['memo\\s*:=\\s*map', 'memo\\s*=\\s*\\{\\}', 'return\\s+ways\\(n,\\s*new\\s+HashMap'],
    BASE: ['return\\s+(?:k|steps)\\s*;?\\s*$'],
    HIT: ['^\\s*return\\s+v\\s*$', 'return\\s+memo\\[steps\\]', 'return\\s+cached'],
    CALL: [
      'memo\\[k\\]\\s*=\\s*btClimbStairs',
      'memo\\[steps\\]\\s*=\\s*_i64\\(ways',
      'long\\s+result\\s*=\\s*ways',
    ],
    STORE: [
      'memo\\[k\\]\\s*=\\s*btClimbStairs',
      'memo\\[steps\\]\\s*=\\s*_i64\\(ways',
      'memo\\.put\\(steps',
    ],
    DONE: ['return\\s+btClimbStairs\\(n,', 'return\\s+ways\\(n\\)', 'return\\s+ways\\(n,\\s*new'],
  },
  'imp-64-perfect-squares--breadth-first-square-removal': {
    INIT: [
      'squares\\s*:=\\s*make',
      '^\\s*squares\\s*=\\s*\\[\\]',
      'List<Integer>\\s+squares\\s*=\\s*new',
    ],
    SEED: [
      'queue\\s*:=\\s*\\[\\]int\\{n\\}',
      'queue\\s*=\\s*deque\\(\\[n\\]\\)',
      'queue\\.add\\(n\\);',
    ],
    LEVEL: ['^\\s*steps\\s*(?:\\+\\+|\\+=\\s*1);?\\s*$'],
    POP: [
      'remaining\\s*:=\\s*queue\\[0\\]',
      'remaining\\s*=\\s*queue\\.popleft\\(\\)',
      'int\\s+remaining\\s*=\\s*queue\\.remove\\(\\)',
    ],
    BREAK: ['^\\s*break;?\\s*$'],
    FOUND: ['^\\s*return\\s+steps;?\\s*$'],
    PUSH: [
      'queue\\s*=\\s*append\\(queue,\\s*next\\)',
      'queue\\.append\\(next_remaining\\)',
      'queue\\.add\\(next\\);',
    ],
    SEEN: [
      'if\\s+!visited\\[next\\]',
      'if\\s+next_remaining\\s+not\\s+in\\s+visited',
      'if\\s*\\(!visited\\[next\\]\\)',
    ],
    DONE: [['for\\s+len\\(queue\\)|while\\s+queue|while\\s*\\(!queue', '^\\s*return\\s+0;?\\s*$']],
  },
  'imp-78-decode-ways--bottom-up-decoding-table': {
    INIT: [
      { when: 'no decoding exists|nothing to decode', then: ['^\\s*return\\s+0\\s*;?\\s*$'] },
      '^\\s*ways\\s*:=\\s*make\\(',
      '^\\s*ways\\s*=\\s*\\[0\\]',
      '^\\s*long\\[\\]\\s+ways\\s*=',
    ],
    BASE: ['^\\s*ways\\[0\\]'],
    ONE: ['^\\s*ways\\[index\\]\\s*\\+=\\s*ways\\[index\\s*-\\s*1\\]'],
    NO_ONE: [
      '^\\s*if\\s*\\(?\\s*s\\[index\\s*-\\s*1\\]\\s*!=',
      '^\\s*if\\s*\\(\\s*s\\.charAt\\(index\\s*-\\s*1\\)\\s*!=',
    ],
    TWO: ['^\\s*ways\\[index\\]\\s*\\+=\\s*ways\\[index\\s*-\\s*2\\]'],
    NO_TWO: ['^\\s*if\\s*\\(?\\s*(?:twoDigits\\s*>=\\s*10|10\\s*<=\\s*two_digits)'],
    DONE: [
      { when: '^Return 0: .* cannot be decoded at all\\.$', then: ['^\\s*return\\s+0\\s*;?\\s*$'] },
      '^\\s*return\\s+ways\\[',
    ],
  },
  'two-sum-sorted--per-index-complement-search': {
    INIT: [
      '^\\s*for left, value := range numbers',
      '^\\s*for left, value in enumerate',
      '^\\s*for \\(int left = 0;',
    ],
    PICK: ['^\\s*(?:int )?complement :?= target - '],
    GO_RIGHT: ['^\\s*low = middle \\+ 1'],
    GO_LEFT: ['^\\s*high = middle\\b'],
    NO_PARTNER: ['^\\s*if \\(?low < '],
    FOUND: ['^\\s*return .*left \\+ 1, low \\+ 1'],
    MISS: ['^\\s*return (?:nil|None|null;)\\s*$'],
  },
};
