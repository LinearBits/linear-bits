/**
 * Code-focus patterns for the prep-tier problem library, shard 13 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-11-shortest-path-in-a-grid-with-obstacles-eliminati': {
    INIT: ['\\b0, 0, k\\b'],
    EXPAND: [
      '^\\s*r,\\s*c,\\s*rem\\s*:?=',
      '^\\s*int r = cur\\[0\\], c = cur\\[1\\], rem = cur\\[2\\]',
    ],
    GOAL: ['^\\s*if\\s*\\(?\\s*nr\\s*==\\s*m\\s*-\\s*1\\s*(?:&&|and)\\s*nc\\s*==\\s*n\\s*-\\s*1'],
    DONE: [
      { when: 'Start equals goal', then: ['^\\s*return 0;?$'] },
      { when: 'Manhattan', then: ['^\\s*return m \\+ n - 2;?$'] },
      { when: 'exhausted|answer is -1', then: ['^\\s*return -1;?$'] },
      '^\\s*return steps;?$',
    ],
  },
  'imp-5-swim-in-rising-water': {
    INIT: ['grid\\[0\\]\\[0\\],\\s*0,\\s*0'],
    SETTLE: ['heap\\.Pop\\(h\\)|heapq\\.heappop\\(heap\\)|heap\\.poll\\(\\)'],
    TARGET: ['^\\s*if\\s*\\(?\\s*(?:cur\\[1\\]|r)\\s*==\\s*n\\s*-\\s*1\\b'],
    DONE: [
      ['^\\s*if\\s*\\(?\\s*(?:cur\\[1\\]|r)\\s*==\\s*n\\s*-\\s*1\\b', '^\\s*return\\s+res\\b'],
    ],
  },
  'imp-53-find-first-and-last-position-of-element-in-sorte': {
    INIT: ['\\bfirst\\s*:?=\\s*bt_?[fF]irst_?[gG]reater_?[oO]r_?[eE]qual\\('],
    FIRST: [
      '\\blow,\\s*high\\s*:?=\\s*0,\\s*len\\(a\\)\\s*-\\s*1\\b|\\blow\\s*=\\s*0,\\s*high\\s*=\\s*a\\.length\\s*-\\s*1\\b',
    ],
    MID: [
      {
        when: '^Upper-bound',
        then: [['bt_?[fF]irst_?[gG]reater\\((?:int\\[\\]\\s+)?a\\b', '\\bmid\\s*:?=\\s*low\\b']],
      },
      {
        when: '^Lower-bound',
        then: [
          [
            'bt_?[fF]irst_?[gG]reater_?[oO]r_?[eE]qual\\((?:int\\[\\]\\s+)?a\\b',
            '\\bmid\\s*:?=\\s*low\\b',
          ],
        ],
      },
      '\\bmid\\s*:?=\\s*low\\b',
    ],
    RIGHT: [
      {
        when: 'first value above',
        then: [
          [
            'bt_?[fF]irst_?[gG]reater\\((?:int\\[\\]\\s+)?a\\b',
            '\\blow\\s*=\\s*mid\\s*\\+\\s*1\\b',
          ],
        ],
      },
      [
        'bt_?[fF]irst_?[gG]reater_?[oO]r_?[eE]qual\\((?:int\\[\\]\\s+)?a\\b',
        '\\blow\\s*=\\s*mid\\s*\\+\\s*1\\b',
      ],
    ],
    LEFT: [
      {
        when: 'first value above',
        then: [['bt_?[fF]irst_?[gG]reater\\((?:int\\[\\]\\s+)?a\\b', '\\bhigh\\s*=\\s*mid\\b']],
      },
      [
        'bt_?[fF]irst_?[gG]reater_?[oO]r_?[eE]qual\\((?:int\\[\\]\\s+)?a\\b',
        '\\bhigh\\s*=\\s*mid\\b',
      ],
    ],
    FOUND: ['if\\s*\\(?\\s*first\\s*==\\s*(?:len\\(nums\\)|nums\\.length)'],
    LAST: [
      '\\blow,\\s*high\\s*:?=\\s*0,\\s*len\\(a\\)\\s*$|\\blow\\s*=\\s*0,\\s*high\\s*=\\s*a\\.length\\s*;',
    ],
    DONE: ['return\\s+(?:\\[\\]int\\{|\\[|new\\s+int\\[\\]\\{)first\\b'],
    MISS: [
      {
        when: 'empty',
        then: [['len\\(nums\\)\\s*==\\s*0|nums\\.length\\s*==\\s*0', '^\\s*return\\b']],
      },
      ['if\\s*\\(?\\s*first\\s*==', '^\\s*return\\b'],
    ],
  },
  'imp-68-longest-string-chain': {
    INIT: ['\\bsort\\.Slice\\(words|\\bwords\\s*=\\s*sorted\\(|Arrays\\.sort\\(words'],
    FILL: [
      { when: 'new chain', then: ['\\bdp\\[w\\]\\s*=\\s*1\\b|\\bdp\\.put\\(w,\\s*1\\)'] },
      '\\bdp\\[w\\]\\s*=\\s*v\\s*\\+\\s*1|\\bdp\\.put\\(w,\\s*v\\s*\\+\\s*1\\)',
    ],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-80-race-car': {
    INIT: ['^\\s*q(?:\\s*:?=|\\.add\\().*\\b0, 1\\b'],
    LEVEL: [
      '^\\s*for\\s*\\(?\\s*(?:int\\s+)?i\\s*:?=\\s*0;\\s*i\\s*<\\s*sz\\b',
      '^\\s*for _ in range\\(len\\(q\\)\\)',
    ],
    HIT: ['^\\s*if\\s*\\(?\\s*np\\s*==\\s*target\\b'],
    DONE: [{ when: 'frontier emptied', then: ['^\\s*return -1;?$'] }, '^\\s*return steps;?$'],
  },
  'prep-arrays-rotate-array': {
    INIT: ['k\\s*%=\\s*n\\b'],
    SEG: [
      { when: '^Step 1', then: ['reverse\\((?:nums,\\s*)?0,\\s*n\\s*-\\s*1\\)'] },
      { when: '^Step 2', then: ['reverse\\((?:nums,\\s*)?0,\\s*k\\s*-\\s*1\\)'] },
      { when: '^Step 3', then: ['reverse\\((?:nums,\\s*)?k,\\s*n\\s*-\\s*1\\)'] },
    ],
    SKIP: [
      { when: '^Step 1', then: ['reverse\\((?:nums,\\s*)?0,\\s*n\\s*-\\s*1\\)'] },
      { when: '^Step 2', then: ['reverse\\((?:nums,\\s*)?0,\\s*k\\s*-\\s*1\\)'] },
      { when: '^Step 3', then: ['reverse\\((?:nums,\\s*)?k,\\s*n\\s*-\\s*1\\)'] },
    ],
    SWAP: [
      'nums\\[l\\],\\s*nums\\[r\\]\\s*=\\s*nums\\[r\\],\\s*nums\\[l\\]',
      'nums\\[l\\]\\s*=\\s*nums\\[r\\];',
    ],
    DONE: [
      { when: 'empty', then: ['^\\s*return;?$'] },
      'reverse\\((?:nums,\\s*)?k,\\s*n\\s*-\\s*1\\)',
    ],
  },
  'prep-design-design-tic-tac-toe': {
    INIT: [
      'rows:\\s*make\\(\\[\\]int,\\s*n\\)',
      'self\\.rows\\s*=\\s*\\[0\\]\\s*\\*\\s*size',
      'rows\\s*=\\s*new int\\[size\\];',
    ],
    MOVE: [
      't\\.rows\\[row\\]\\s*\\+=\\s*add',
      'self\\.rows\\[row\\]\\s*\\+=\\s*value',
      'rows\\[row\\]\\s*\\+=\\s*value;',
    ],
    DONE: ['return\\s+player\\b'],
  },
  'prep-design-dictionary-and-spell': {
    INIT: [
      'dictionaryAndSpell\\{root:\\s*&dictNode',
      'self\\.root\\s*=\\s*TrieNode\\(\\)',
      'Node\\s+root\\s*=\\s*new\\s+Node\\(\\)',
    ],
    HIT: [
      'return\\s+node\\.word\\b',
      'return\\s+node\\s+is\\s+not\\s+None\\s+and\\s+node\\.is_word\\b',
      'return\\s+node\\s*!=\\s*null\\s*&&\\s*node\\.word\\b',
    ],
    MISS: [
      'return\\s+node\\.word\\b',
      'return\\s+node\\s+is\\s+not\\s+None\\s+and\\s+node\\.is_word\\b',
      'return\\s+node\\s*!=\\s*null\\s*&&\\s*node\\.word\\b',
    ],
    SUGGEST: [
      {
        when: 'no stored word starts with',
        then: [
          ['suggest\\(', 'return\\s+out\\b'],
          ['def suggest\\(', 'return\\s+result\\b'],
          'if\\s*\\(start\\s*!=\\s*null\\)',
        ],
      },
      'out\\s*=\\s*append\\(out,\\s*path\\)',
      'result\\.append\\(path\\)',
      'result\\.add\\(path\\.toString\\(\\)\\)',
    ],
    DONE: [
      ['dfs\\(node,\\s*prefix\\)', 'return\\s+out\\b'],
      ['while\\s+stack\\b', 'return\\s+result\\b'],
      ['List<String>\\s+suggest\\(', 'return\\s+result;'],
    ],
    ADD: ['\\bnode\\.(?:word|is_word)\\s*=\\s*(?:true|True)\\b'],
  },
  'prep-intervals-insert-interval': {
    INIT: [
      'res\\s*:=\\s*make\\(\\[\\]\\[\\]int',
      'result,\\s*index\\s*=\\s*\\[\\],\\s*0',
      'result\\s*=\\s*new\\s+ArrayList',
    ],
    MERGE: [
      'end\\s*=\\s*ins\\[i\\]\\[1\\]',
      'new_interval\\[1\\]\\s*=\\s*max\\(new_interval\\[1\\]',
      'next\\[1\\]\\s*=\\s*Math\\.max\\(next\\[1\\]',
    ],
    PLACE: [
      'append\\(res,\\s*\\[\\]int\\{start,\\s*end\\}\\)',
      '\\[new_interval\\]',
      'result\\.add\\(next\\)',
    ],
    AFTER: [
      'for\\s+i\\s*<\\s*len\\(ins\\)\\s*\\{',
      'intervals\\[index:\\]',
      'while\\s*\\(index\\s*<\\s*intervals\\.length\\)\\s*result\\.add',
    ],
    DONE: ['return\\s+res\\b', 'return\\s+result\\s*\\+', 'result\\.toArray'],
    BEFORE: [
      'ins\\[i\\]\\[1\\]\\s*<\\s*x\\[0\\]',
      'intervals\\[index\\]\\[1\\]\\s*<\\s*new_interval\\[0\\]',
      'intervals\\[index\\]\\[1\\]\\s*<\\s*next\\[0\\]',
    ],
  },
  'prep-math-is-strobogrammatic-number': {
    INIT: ['pairs\\s*:=\\s*map', 'pairs\\s*=\\s*\\{', 'Map<\\w+,\\s*\\w+>\\s*pairs\\s*='],
    CHECK: [
      'pairs\\[s\\[lo\\]\\]',
      'pairs\\.get\\(s\\[lo\\]\\)',
      'pairs\\.get\\(s\\.charAt\\(lo\\)\\)',
    ],
    MATCH: ['lo\\+\\+', 'lo\\s*\\+=\\s*1'],
    DONE: ['return\\s+[tT]rue\\b'],
    FAIL: ['return\\s+[fF]alse\\b'],
  },
  'prep-math-multiply-strings': {
    INIT: ['pos\\s*:=\\s*make\\(', 'pos\\s*=\\s*\\[0\\]\\s*\\*', 'pos\\s*=\\s*new\\s+int\\['],
    MUL: ['mul\\s*:=\\s*int\\(', 'mul\\s*=\\s*\\(a\\[i\\]', 'int\\s+mul\\s*=\\s*\\(a\\[i\\]'],
    ADD: [
      'sum\\s*:=\\s*mul\\s*\\+\\s*pos',
      's\\s*=\\s*mul\\s*\\+\\s*pos',
      'sum\\s*=\\s*mul\\s*\\+\\s*pos',
    ],
    WRITE: ['pos\\[i\\s*\\+\\s*j\\s*\\+\\s*1\\]\\s*=\\s*\\w+\\s*%\\s*10'],
    DONE: [
      'return\\s+string\\(res\\)',
      'return\\s+bytes\\(res\\)',
      'return\\s+res\\.toString\\(\\)',
    ],
    ZERO: ['^\\s*return\\s+\\"0\\"'],
  },
  'prep-math-random-number': {
    INIT: [
      'rand\\.New\\(rand\\.NewSource\\(seed\\)\\)',
      'GoRand\\(new_source\\(seed\\)\\)',
      'new GoRand\\(newSource\\(seed\\)\\)',
    ],
    CHECK: ['min(?:Val|_val)\\s*>\\s*max(?:Val|_val)'],
    SPAN: ['return\\s+min(?:Val|_val)\\s*\\+\\s*rng\\.'],
    DRAW: ['return\\s+min(?:Val|_val)\\s*\\+\\s*rng\\.'],
    PICK: ['return\\s+min(?:Val|_val)\\s*\\+\\s*rng\\.'],
    SWAP: ['min(?:Val|_val)\\s*,\\s*max(?:Val|_val)\\s*=\\s*max', 'minVal\\s*=\\s*maxVal;'],
  },
  'prep-matrices-check-if-word-can-be-placed-in-crossword': {
    INIT: ['m\\s*,\\s*n\\s*,\\s*wLen', 'wLen\\s*=\\s*wb\\.length'],
    EXTEND: [
      'seg\\s*=\\s*append\\(seg,\\s*board\\[i\\]\\[j\\]\\)',
      'seg\\.append\\(board\\[i\\]\\[j\\]\\)',
      'seg\\.add\\(\\(byte\\)\\s*board\\[i\\]\\[j\\]\\)',
    ],
    REJECT: ['len\\(seg\\)\\s*!=\\s*wLen', 'seg\\.size\\(\\)\\s*!=\\s*wLen'],
    TEST: ["seg\\[i\\] != ' '", "c != ' '"],
    PLACE: ['return\\s+[Tt]rue\\b'],
    DONE: ['^\\treturn false\\b', '^ {4}return False\\b', '^\\s*return false;\\s*$'],
  },
  'prep-matrices-fill-rows-and-columns-with-1s': {
    INIT: [
      'row0,\\s*col0\\s*:?=\\s*[Ff]alse,\\s*[Ff]alse',
      'row0\\s*=\\s*false,\\s*col0\\s*=\\s*false',
    ],
    SCAN_ROW0: ['mat\\[0\\]\\[j\\]\\s*==\\s*1'],
    SCAN_COL0: ['mat\\[i\\]\\[0\\]\\s*==\\s*1'],
    MARK: ['mat\\[i\\]\\[j\\]\\s*==\\s*1'],
    APPLY: ['mat\\[i\\]\\[0\\]\\s*==\\s*1\\s*(\\|\\||or)\\s*mat\\[0\\]\\[j\\]\\s*==\\s*1'],
    DONE: ['if\\s*\\(?col0\\b'],
    BORDER: [
      {
        when: 'top row|first row|\\brow0\\b',
        then: [['if\\s*\\(?row0\\b', 'mat\\[0\\]\\[j\\]\\s*=\\s*1\\b']],
      },
      {
        when: 'left column|first column|\\bcol0\\b',
        then: [['if\\s*\\(?col0\\b', 'mat\\[i\\]\\[0\\]\\s*=\\s*1\\b']],
      },
    ],
  },
  'prep-matrices-max-region': {
    INIT: ['best\\s*:=\\s*0\\b', 'best\\s*=\\s*0\\b'],
    SEED: ['dfs\\(.*i,\\s*j\\)'],
    VISIT: ['^\\s*mat\\[i\\]\\[j\\]\\s*=\\s*0;?$'],
    RETURN: ['^\\s*return area;?$'],
    BEST: ['best\\s*=\\s*a\\b'],
    CLOSE: ['a\\s*>\\s*best\\b'],
    DONE: ['return\\s+best\\b'],
  },
  'prep-matrices-nearest-bikes': {
    INIT: ['var\\s+bikes,\\s*workers', 'bikes:\\s*List', 'List<int\\[\\]>\\s*bikes'],
    WORKER: ['workers\\s*=\\s*append\\(workers', 'workers\\.append\\(', 'workers\\.add\\('],
    BIKE: ['bikes\\s*=\\s*append\\(bikes', 'bikes\\.append\\(', 'bikes\\.add\\('],
    SCANNED: [
      'best\\s*:=\\s*int\\(',
      'best\\s*=\\s*\\(1\\s*<<\\s*63\\)',
      'best\\s*=\\s*Long\\.MAX_VALUE',
    ],
    IMPROVE: ['best\\s*=\\s*d\\b'],
    PAIR: ['d\\s*<\\s*best\\b'],
    DONE: ['return\\s+best\\b'],
  },
  'prep-sorting-max-chunks-to-make-sorted-ii': {
    INIT: [
      'var stack \\[\\]int',
      'stack:\\s*List\\[int\\]\\s*=\\s*\\[\\]',
      'Deque<Long> stack = new ArrayDeque<>\\(\\)',
    ],
    SCAN: ['mx\\s*:?=\\s*val\\b'],
    PUSH: ['append\\(stack,\\s*mx\\)', 'stack\\.append\\(mx\\)', 'stack\\.addLast\\(mx\\)'],
    MERGE: [
      'top\\s*:=\\s*stack\\[len\\(stack\\)-1\\]',
      'top\\s*=\\s*stack\\.pop\\(\\)',
      'top\\s*=\\s*stack\\.pollLast\\(\\)',
    ],
    DONE: ['return\\s+len\\(stack\\)', 'return\\s+stack\\.size\\(\\)'],
  },
  'prep-streams-io-clean-directories-recursively': {
    INIT: [
      'entries,\\s*err\\s*:=\\s*os\\.ReadDir\\(root\\)',
      'os\\.scandir\\(root\\)',
      'entries\\s*=\\s*Files\\.newDirectoryStream\\(root\\)',
    ],
    READ: [
      'entries,\\s*err\\s*:=\\s*os\\.ReadDir\\(root\\)',
      'os\\.scandir\\(root\\)',
      'entries\\s*=\\s*Files\\.newDirectoryStream\\(root\\)',
    ],
    CHECK: [
      'if\\s+len\\(remaining\\)\\s*==\\s*0',
      'if\\s+not\\s+os\\.listdir\\(root\\)',
      'empty\\s*=\\s*!remaining\\.iterator\\(\\)\\.hasNext\\(\\)',
    ],
    REMOVE: ['os\\.Remove\\(root\\)', 'os\\.rmdir\\(root\\)', 'Files\\.delete\\(root\\)'],
    DONE: [
      {
        when: 'root itself was removed|Nothing is left',
        then: [
          'return\\s+os\\.Remove\\(root\\)',
          'os\\.rmdir\\(root\\)',
          'Files\\.delete\\(root\\)',
        ],
      },
      'return\\s+nil\\b',
      'if\\s+not\\s+os\\.listdir\\(root\\)',
      'Files\\.delete\\(root\\)',
    ],
  },
  'prep-streams-io-reverse-content-of-file-in-place': {
    READ: ['os\\.ReadFile\\(', 'bytearray\\(file\\.read\\(\\)\\)', 'Files\\.readAllBytes\\('],
    SWAP: [
      'data\\[i\\],\\s*data\\[j\\]\\s*=',
      'data\\[left\\],\\s*data\\[right\\]\\s*=',
      'byte\\s+\\w+\\s*=\\s*data\\[left\\];',
    ],
    ADVANCE: [
      {
        when: 'meet|passed|complete',
        then: ['while\\s+left\\s*<\\s*right', '\\bi\\s*<\\s*j\\b', '\\bleft\\s*<\\s*right\\b'],
      },
      'i\\+1,\\s*j-1',
      'left\\s*\\+=\\s*1',
      'left\\+\\+',
    ],
    WRITE: ['os\\.WriteFile\\(', 'file\\.write\\(data\\)', 'Files\\.write\\(path,\\s*data\\)'],
  },
  'prep-strings-longest-palindromic-substring': {
    INIT: [
      'start,\\s*maxLen\\s*:=\\s*0,\\s*0',
      'start,\\s*max_len\\s*=\\s*0,\\s*0',
      'int\\[\\]\\s*state\\s*=\\s*new int\\[\\]\\{0,\\s*0\\}',
    ],
    CENTER: [
      {
        when: 'Odd-length',
        then: ['expand\\(i,\\s*i\\)', 'expand\\(b,\\s*n,\\s*i,\\s*i,\\s*state\\)'],
      },
      {
        when: 'Even-length',
        then: [
          'expand\\(i,\\s*i\\s*\\+\\s*1\\)',
          'expand\\(b,\\s*n,\\s*i,\\s*i\\s*\\+\\s*1,\\s*state\\)',
        ],
      },
    ],
    MATCH: ['s\\[l\\]\\s*==\\s*s\\[r\\]', 'b\\[l\\]\\s*==\\s*b\\[r\\]'],
    STOP: ['s\\[l\\]\\s*==\\s*s\\[r\\]', 'b\\[l\\]\\s*==\\s*b\\[r\\]'],
    BEST: [
      'maxLen\\s*=\\s*r\\s*-\\s*l\\s*-\\s*1',
      'max_len\\s*=\\s*r\\s*-\\s*l\\s*-\\s*1',
      'state\\[1\\]\\s*=\\s*r\\s*-\\s*l\\s*-\\s*1',
    ],
    TIE: [
      'r-l-1\\s*>\\s*maxLen',
      'r\\s*-\\s*l\\s*-\\s*1\\s*>\\s*max_len',
      'r\\s*-\\s*l\\s*-\\s*1\\s*>\\s*state\\[1\\]',
    ],
    DONE: [
      'return\\s+s\\[start\\s*:\\s*start\\+maxLen\\]',
      'return\\s+b\\[start:start \\+ max_len\\]',
      'return\\s+new String\\(b,\\s*state\\[0\\],\\s*state\\[1\\]',
    ],
  },
  'prep-strings-min-window-substring': {
    INIT: ['\\bneed\\b.*\\bmap\\[', 'need\\s*=\\s*\\{\\}', 'need\\s*=\\s*new HashMap'],
    EXPAND: ['have\\[c\\]\\+\\+', 'have\\[c\\]\\s*=', 'have\\.merge\\(c,'],
    RECORD: ['best_?[Ll]en\\s*=\\s*r\\s*-\\s*l\\s*\\+\\s*1'],
    SHRINK: ['have\\[left\\]', 'have\\.merge\\(left,'],
    DONE: ['return\\s+s\\[bestL', 'return\\s+sb\\[best_l', 'return\\s+new String\\(slice'],
  },
  'prep-strings-swap-adjacent-in-lr-string': {
    INIT: [
      'i,\\s*j\\s*:=\\s*0,\\s*0',
      'i,\\s*j\\s*=\\s*0,\\s*0',
      'int\\s+i\\s*=\\s*0,\\s*j\\s*=\\s*0',
    ],
    SKIP_TARGET: [
      "j\\s*<\\s*n\\s*&&\\s*target\\[j\\]\\s*==\\s*'X'",
      'j\\s*<\\s*n\\s+and\\s+tb\\[j\\]\\s*==\\s*X',
      "j\\s*<\\s*n\\s*&&\\s*tb\\[j\\]\\s*==\\s*'X'",
    ],
    COMPARE: ['start\\[i\\]\\s*!=\\s*target\\[j\\]', 'sb\\[i\\]\\s*!=\\s*tb\\[j\\]'],
    OK: ['^\\t\\ti\\+\\+$', '^ {8}i \\+= 1$', '^ {12}i\\+\\+;$'],
    SKIP_START: [
      "i\\s*<\\s*n\\s*&&\\s*start\\[i\\]\\s*==\\s*'X'",
      'i\\s*<\\s*n\\s+and\\s+sb\\[i\\]\\s*==\\s*X',
      "i\\s*<\\s*n\\s*&&\\s*sb\\[i\\]\\s*==\\s*'X'",
    ],
    BREAK: ['\\bbreak\\b'],
    DONE: ['return true\\b', 'return True\\b'],
    FAIL: [
      {
        when: 'One pointer reached the end',
        then: [
          [
            '\\(\\s*i\\s*==\\s*n\\s*\\)\\s*!=\\s*\\(\\s*j\\s*==\\s*n\\s*\\)',
            '^\\s*return\\s+[Ff]alse\\b',
          ],
        ],
      },
      {
        when: 'can never pass each other',
        then: [['(?:start|sb)\\[i\\]\\s*!=\\s*(?:target|tb)\\[j\\]', '^\\s*return\\s+[Ff]alse\\b']],
      },
      {
        when: "This is an 'L'",
        then: [
          [
            "(?:start|sb)\\[i\\]\\s*==\\s*'?L'?\\s*(?:&&|and)\\s*i\\s*<\\s*j",
            '^\\s*return\\s+[Ff]alse\\b',
          ],
        ],
      },
      {
        when: "This is an 'R'",
        then: [
          [
            "(?:start|sb)\\[i\\]\\s*==\\s*'?R'?\\s*(?:&&|and)\\s*i\\s*>\\s*j",
            '^\\s*return\\s+[Ff]alse\\b',
          ],
        ],
      },
    ],
  },
  'prep-trees-recover-binary-search-tree': {
    INIT: [
      'var\\s+first,\\s*second,\\s*prev\\s+\\*TreeNode',
      'first\\s*=\\s*second\\s*=\\s*prev\\s*=\\s*None',
      'first\\s*=\\s*null;',
    ],
    VISIT: [
      'prev\\s*!=\\s*nil\\s*&&\\s*prev\\.Val\\s*>\\s*node\\.Val',
      'prev\\s+is not None\\s+and\\s+prev\\.val\\s*>\\s*node\\.val',
      'prev\\s*!=\\s*null\\s*&&\\s*prev\\.val\\s*>\\s*node\\.val',
    ],
    INVERSION: ['second\\s*=\\s*node\\b'],
    IDENTIFY: ['inorder\\(root\\)'],
    SWAP: [
      'first\\.Val,\\s*second\\.Val\\s*=\\s*second\\.Val,\\s*first\\.Val',
      'first\\.val,\\s*second\\.val\\s*=\\s*second\\.val,\\s*first\\.val',
      'first\\.val\\s*=\\s*second\\.val;',
    ],
  },
  'prep-arrays-merge-two-sorted-arrays--front-buffer-merge': {
    INIT: ['merged\\s*:=\\s*make\\(', 'merged:\\s*List\\[int\\]\\s*=', 'long\\[\\]\\s+merged\\s*='],
    COMPARE: ['if\\s*\\(?\\s*a\\[left\\]\\s*<=\\s*b\\[right\\]'],
    TAKE_A: [
      'merged\\s*=\\s*append\\(merged,\\s*a\\[left\\]\\)',
      'merged\\.append\\(a\\[left\\]\\)',
      'merged\\[write\\+\\+\\]\\s*=\\s*a\\[left\\+\\+\\]',
    ],
    TAKE_B: [
      'merged\\s*=\\s*append\\(merged,\\s*b\\[right\\]\\)',
      'merged\\.append\\(b\\[right\\]\\)',
      'merged\\[write\\+\\+\\]\\s*=\\s*b\\[right\\+\\+\\]',
    ],
    TAIL_A: [
      'append\\(merged,\\s*a\\[left:m\\]',
      'merged\\.extend\\(a\\[left:m\\]\\)',
      'while\\s*\\(\\s*left\\s*<\\s*m\\s*\\)',
    ],
    TAIL_B: [
      'append\\(merged,\\s*b\\[right:n\\]',
      'merged\\.extend\\(b\\[right:n\\]\\)',
      'while\\s*\\(\\s*right\\s*<\\s*n\\s*\\)',
    ],
    DONE: ['copy\\(a,\\s*merged\\)', 'a\\[:\\]\\s*=\\s*merged', 'System\\.arraycopy\\(merged'],
  },
  'prep-arrays-reverse-array--extra-buffer-copy': {
    INIT: ['\\breversed(?:_nums)?\\s*:?=\\s*(?:make\\(|\\[0\\]|new\\s)'],
    PLACE: ['reversed(?:_nums)?\\[(?:len\\(nums\\)|nums\\.length)\\s*-\\s*1\\s*-\\s*index\\]\\s*='],
    DONE: [
      'copy\\(nums,\\s*reversed\\)|nums\\[:\\]\\s*=\\s*reversed_nums|System\\.arraycopy\\(reversed',
    ],
  },
  'imp-0-02-clone-graph--iterative-breadth-first-clone': {
    INIT: [
      { when: 'src is null', then: ['if\\s*\\(?\\s*src\\s*(?:==\\s*nil|is\\s+None|==\\s*null)'] },
      '\\bmemo\\b(?::[^=]*)?\\s*:?=\\s*(?:map|\\{|new)',
    ],
    SEED: [
      'queue\\s*:=\\s*\\[\\]\\*GraphNode\\{src\\}',
      'queue\\s*=\\s*deque\\(\\[src\\]\\)',
      'queue\\.add\\(src\\)',
    ],
    DEQUEUE: ['\\bcurrent\\s*:?=\\s*queue'],
    NEW: ['memo\\[neighbor\\]\\s*=', 'memo\\.put\\(neighbor'],
    WIRE: ['copy(?:Node)?\\.(?:Neighbors\\s*=\\s*append|neighbors\\.append|neighbors\\.add)'],
    DONE: [
      { when: 'null', then: ['^\\s*return\\s+(?:nil|None|null)\\b'] },
      'return\\s+memo(?:\\[src\\]|\\.get\\(src\\))',
    ],
  },
  'imp-24-number-of-islands--breadth-first-flood-fill': {
    INIT: ['\\b(?:cnt|count)\\s*:?=\\s*0\\b'],
    WATER: ["if\\s*\\(?\\s*grid\\[(?:r|row)\\]\\[(?:c|column)\\]\\s*!=\\s*'1'"],
    ISLAND: ['\\b(?:cnt|count)\\s*(?:\\+\\+|\\+=\\s*1)'],
    SEED: ["^\\s*grid\\[(?:r|row)\\]\\[(?:c|column)\\]\\s*=\\s*'0'"],
    VISIT: ['\\bcur\\s*:=\\s*q\\[0\\]', '=\\s*queue\\.popleft\\(\\)', '=\\s*queue\\.remove\\(\\)'],
    ENQUEUE: ["grid\\[(?:nr|next_row|nextRow)\\]\\[(?:nc|next_column|nextColumn)\\]\\s*=\\s*'0'"],
    DONE: ['return\\s+(?:cnt|count)\\b'],
  },
  'imp-66-longest-increasing-subsequence--quadratic-dynamic-programming': {
    INIT: [
      'dp\\s*:=\\s*make\\(\\[\\]int,\\s*n\\)',
      'dp\\s*=\\s*\\[1\\]\\s*\\*\\s*len\\(nums\\)',
      'int\\[\\]\\s+dp\\s*=\\s*new\\s+int',
    ],
    ONES: ['^\\s*dp\\[i\\]\\s*=\\s*1;?\\s*$', 'dp\\s*=\\s*\\[1\\]\\s*\\*\\s*len\\(nums\\)'],
    EXTEND: [
      '^\\s*dp\\[i\\]\\s*=\\s*dp\\[j\\]\\s*\\+\\s*1',
      'dp\\[i\\]\\s*=\\s*max\\(dp\\[i\\],\\s*dp\\[j\\]\\s*\\+\\s*1\\)',
      'dp\\[i\\]\\s*=\\s*Math\\.max\\(dp\\[i\\],\\s*dp\\[j\\]\\s*\\+\\s*1\\)',
    ],
    NOGAIN: [
      'dp\\[i\\]\\s*=\\s*(?:Math\\.)?max\\(dp\\[i\\],\\s*dp\\[j\\]\\s*\\+\\s*1\\)',
      'if\\s+nums\\[j\\]\\s*<\\s*nums\\[i\\]\\s*&&',
    ],
    SKIP: ['if\\s*\\(?\\s*nums\\[j\\]\\s*<\\s*nums\\[i\\]'],
    BEST: [
      'best\\s*=\\s*(?:Math\\.)?max\\(best,\\s*dp\\[i\\]\\)',
      { when: 'new best', then: ['^\\s*res\\s*=\\s*dp\\[i\\]'] },
      'if\\s+dp\\[i\\]\\s*>\\s*res',
    ],
    DONE: ['^\\s*return\\s+(?:res|best);?\\s*$'],
  },
  'imp-9-similar-string-groups--similarity-graph-components': {
    INIT: [
      'adjacency := make\\(\\[\\]\\[\\]int',
      'adjacency: List\\[List\\[int\\]\\] =',
      'List<List<Integer>> adjacency = new ArrayList',
    ],
    EDGE: [
      'adjacency\\[left\\] = append\\(adjacency\\[left\\], right\\)',
      'adjacency\\[left\\]\\.append\\(right\\)',
      'adjacency\\.get\\(left\\)\\.add\\(right\\)',
    ],
    SKIP: [
      { when: 'third differing position', then: [['differences > 2', 'return (false|False)']] },
      'return differences == 0 (\\|\\||or) differences == 2',
    ],
    COUNT: [
      'visited := make\\(\\[\\]bool',
      'visited = \\[False\\]',
      'boolean\\[\\] visited = new boolean',
    ],
    SEEN: [['if visited\\[start\\]|if \\(visited\\[start\\]\\)', '^\\s*continue;?$']],
    GROUP: ['^\\s*groups\\+\\+;?$', '^\\s*groups \\+= 1$'],
    POP: [
      'current := stack\\[len\\(stack\\)-1\\]',
      'current = stack\\.pop\\(\\)',
      'int current = stack\\.pop\\(\\)',
    ],
    DONE: ['^\\s*return groups;?$'],
  },
};
