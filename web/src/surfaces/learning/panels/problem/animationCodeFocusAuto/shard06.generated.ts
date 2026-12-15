/**
 * Code-focus patterns for the prep-tier problem library, shard 06 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-27-combinations': {
    INIT: [
      '\\bres\\s*:=\\s*make\\(|^\\s*res\\s*(?::[^=]*)?=\\s*\\[\\]|\\bres\\s*=\\s*new\\s+ArrayList',
    ],
    CHOOSE: [
      '\\bpath\\.add\\(num\\)|btComb\\(num\\s*\\+\\s*1,.*append\\(path,\\s*num\\)|_bt_comb\\(num\\s*\\+\\s*1,.*path\\s*\\+\\s*\\[num\\]',
    ],
    RECORD: [
      '\\*res\\s*=\\s*append\\(\\*res|\\bres\\.append\\(path|\\bres\\.add\\(new\\s+ArrayList<>\\(path\\)\\)',
    ],
    BACKTRACK: ['\\bpath\\.remove\\(path\\.size\\(\\)\\s*-\\s*1\\)', '^\\s*for\\s+num\\b'],
    PRUNE: ['^\\s*for\\b.*\\bn\\s*-\\s*\\(k\\s*-'],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-33-strobogrammatic-number-ii': {
    INIT: ['^\\s*path\\s*:?=\\s*(?:make\\(|\\[)|char\\[\\]\\s+path\\s*=\\s*new\\b'],
    REJECT: ["low\\s*==\\s*0\\s*(?:&&|and)\\s*pair\\[0\\]\\s*==\\s*'0'"],
    CHOOSE: ['path\\[low\\]\\s*=\\s*pair\\[0\\]'],
    RECORD: [
      {
        when: 'middle slot',
        then: [
          [
            'low\\s*==\\s*high',
            '\\*res\\s*=\\s*append\\(\\*res|\\bres\\.append\\(|\\bres\\.add\\(',
          ],
        ],
      },
      {
        when: 'Pointers crossed',
        then: [
          ['low\\s*>\\s*high', '\\*res\\s*=\\s*append\\(\\*res|\\bres\\.append\\(|\\bres\\.add\\('],
        ],
      },
    ],
    BACKTRACK: ['^\\s*for\\b.*\\bpair\\b.*\\bpairs\\b'],
    DONE: [
      [
        '^\\s*path\\s*:?=\\s*(?:make\\(|\\[)|char\\[\\]\\s+path\\s*=\\s*new\\b',
        '^\\s*return\\s+res\\b',
      ],
    ],
  },
  'imp-36-letter-combinations-of-a-phone-number': {
    INIT: [
      {
        when: 'No digits',
        then: ['if\\s*\\(?\\s*(?:len\\(digits\\)|digits\\.length\\(\\))\\s*==\\s*0'],
      },
      '\\bres(?::\\s*List\\[str\\])?\\s*:?=\\s*(?:make|\\[\\]|new)',
    ],
    CHOOSE: ['_?bt_?[lL]etters\\(digits,\\s*idx\\s*\\+\\s*1'],
    RECORD: ['\\bres\\s*=\\s*append\\(\\*res,\\s*path\\)|\\bres\\.(?:append|add)\\(path\\)'],
    DONE: [
      {
        when: 'Nothing to explore',
        then: ['return\\s+(?:\\[\\]string\\{\\}|\\[\\]|new java\\.util\\.ArrayList)'],
      },
      '^\\s*return\\s+res\\b',
    ],
  },
  'imp-37-maximum-length-of-a-concatenated-string-with-uni': {
    INIT: [
      '^\\s*var\\s+masks\\b',
      '^\\s*masks\\s*(?::[^=]*)?=\\s*\\[\\]',
      '^\\s*List<Integer>\\s+masks\\s*=',
    ],
    INCLUDE: ['(?:btMaxLength|_bt_max_length)\\(masks,\\s*i\\s*\\+\\s*1'],
    BEST: ['^\\s*(?:\\*res|res\\[0\\])\\s*=\\s*cnt\\b'],
    CONFLICT: ['^\\s*if\\s*\\(*\\s*path\\s*&\\s*masks'],
    BACKTRACK: ['^\\s*for\\s*\\(?\\s*(?:int\\s+)?i\\s*(?::=|=|in\\s+range\\()\\s*idx\\b'],
    DONE: ['^\\s*return\\s+res\\b'],
    SKIP: ['^\\s*if\\s*\\(*\\s*mask\\s*&\\s*bit\\b'],
  },
  'imp-44-word-search': {
    INIT: ['\\bm,\\s*n\\s*:?=\\s*len\\(board\\)', 'int\\s+m\\s*=\\s*board\\.length'],
    TRY: ['if\\s*\\(?\\s*(?:btWordSearch|bt)\\(.*,\\s*0\\)'],
    MATCH: ["board\\[r\\]\\[c\\]\\s*=\\s*'#'"],
    MISMATCH: ['if\\s*\\(?\\s*r\\s*<\\s*0\\b'],
    FOUND: ['if\\s*\\(?\\s*idx\\s*==\\s*(?:len\\(word\\)|word\\.length\\(\\))'],
    DONE: [
      {
        when: 'Answer = true',
        then: [['for\\s*\\(?\\s*(?:int\\s+)?r\\b\\s*(?::=|=|in\\b)', 'return\\s+(?:true|True)\\b']],
      },
      {
        when: 'Answer = false',
        then: [
          ['for\\s*\\(?\\s*(?:int\\s+)?r\\b\\s*(?::=|=|in\\b)', 'return\\s+(?:false|False)\\b'],
        ],
      },
      ['for\\s*\\(?\\s*(?:int\\s+)?r\\b\\s*(?::=|=|in\\b)', 'return\\s+(?:false|False)\\s*;?\\s*$'],
    ],
    BACKTRACK: ['board\\[r\\]\\[c\\]\\s*=\\s*tmp\\b'],
  },
  'imp-65-longest-common-subsequence': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make\\(|\\[\\[|new\\b)'],
    BASE: ['\\bdp\\[i\\]\\s*=\\s*make\\(', '\\bdp\\s*:?=\\s*(?:\\[\\[|new\\b)'],
    FILL: [
      {
        when: 'match extends the diagonal',
        then: ['dp\\[i\\]\\[j\\]\\s*=\\s*dp\\[i\\s*-\\s*1\\]\\[j\\s*-\\s*1\\]\\s*\\+\\s*1'],
      },
      { when: 'carry the better neighbour', then: ['dp\\[i\\]\\[j\\]\\s*=\\s*(?:Math\\.)?max\\('] },
      'if\\s*\\(?\\s*(?:text1\\[i\\s*-\\s*1\\]|a\\[i\\s*-\\s*1\\])\\s*==',
    ],
    DONE: ['return\\s+dp\\[m\\]\\[n\\]'],
  },
  'imp-8-merging-communities': {
    INIT: ['\\bdsu\\s*:?=\\s*(?:NewDSU|DSU|new\\s+DSU)\\(n\\)'],
    MERGE: [
      {
        when: 'already in the same community|nothing merges',
        then: [['if\\s*\\(?\\s*rx\\s*==\\s*ry\\b', '^\\s*return;?$']],
      },
      '\\bparent\\[ry\\]\\s*=\\s*rx\\b',
    ],
    QUERY: ['\\bdsu\\.(?:Size|size_of|sizeOf)\\(u\\)'],
    DONE: [
      '\\bw\\.flush\\(\\)',
      'for\\s*\\(?\\s*(?:int\\s+)?(?:i|_)\\b.*\\brange\\(q\\)',
      'for\\s+i\\s*:=\\s*0;\\s*i\\s*<\\s*q;',
    ],
  },
  'prep-arrays-max-sum-of-subarray-size-k': {
    INIT: ['sum\\s*:=\\s*0\\b', 'sum\\s*=\\s*0\\b', '\\bs\\s*=\\s*0\\b'],
    SEED: ['sum\\s*\\+=\\s*nums\\[i\\]', '\\bs\\s*\\+=\\s*nums\\[i\\]'],
    BEST: [
      {
        when: 'our best so far|first full window',
        then: [
          'best\\s*:=\\s*sum\\b',
          'long\\s+best\\s*=\\s*sum\\b',
          '^\\s{1,7}best\\s*=\\s*s\\s*$',
        ],
      },
      {
        when: 'beats the previous best|Update best',
        then: ['^\\s+best\\s*=\\s*sum\\b', '^\\s{8,}best\\s*=\\s*s\\b'],
      },
    ],
    SLIDE: [
      'sum\\s*\\+=\\s*nums\\[i\\]\\s*-\\s*nums\\[i\\s*-\\s*k\\]',
      '\\bs\\s*\\+=\\s*nums\\[i\\]\\s*-\\s*nums\\[i\\s*-\\s*k\\]',
    ],
    KEEP: ['sum\\s*>\\s*best', '\\bs\\s*>\\s*best\\b'],
    DONE: ['return\\s+best\\b'],
  },
  'prep-arrays-next-permutation': {
    INIT: ['\\bi\\s*:?=\\s*n\\s*-\\s*2\\b'],
    SCAN_DIP: ['nums\\[i\\]\\s*>=\\s*nums\\[i\\s*\\+\\s*1\\]'],
    DIP_FOUND: ['nums\\[i\\]\\s*>=\\s*nums\\[i\\s*\\+\\s*1\\]'],
    NO_DIP: ['if\\s*\\(?\\s*i\\s*>=\\s*0'],
    SWAP_PHASE: ['\\bj\\s*:?=\\s*n\\s*-\\s*1\\b'],
    SCAN_SWAP: ['nums\\[j\\]\\s*<=\\s*nums\\[i\\]'],
    SWAP_TARGET: ['nums\\[j\\]\\s*<=\\s*nums\\[i\\]'],
    SWAP: [
      'nums\\[i\\],\\s*nums\\[j\\]\\s*=\\s*nums\\[j\\],\\s*nums\\[i\\]',
      'int\\s+tmp\\s*=\\s*nums\\[i\\]',
    ],
    REVERSE_PHASE: ['l\\s*,\\s*r\\s*:?=\\s*i\\s*\\+\\s*1', 'l\\s*=\\s*i\\s*\\+\\s*1'],
    REVERSE_SWAP: [
      'nums\\[l\\],\\s*nums\\[r\\]\\s*=\\s*nums\\[r\\],\\s*nums\\[l\\]',
      'int\\s+tmp\\s*=\\s*nums\\[l\\]',
    ],
    DONE: ['for\\s+l\\s*<\\s*r', 'while\\s+l\\s*<\\s*r', 'while\\s*\\(\\s*l\\s*<\\s*r\\s*\\)'],
  },
  'prep-arrays-two-sum': {
    INIT: ['seen\\s*:=\\s*map\\[', 'seen\\s*=\\s*\\{\\}', 'seen\\s*=\\s*new\\s*HashMap'],
    SCAN: [
      'if\\b.*seen\\[target\\s*-\\s*v\\]',
      'target\\s*-\\s*v\\s+in\\s+seen',
      'seen\\.get\\(target\\s*-\\s*v\\)',
    ],
    STORE: ['seen\\[v\\]\\s*=\\s*i\\b', 'seen\\.put\\(v'],
    FOUND: [
      'return\\s*\\[\\]int\\{j,\\s*i\\}',
      'return\\s*\\[seen\\[target\\s*-\\s*v\\],\\s*i\\]',
      'return\\s*new\\s*long\\[\\]\\{j,\\s*i\\}',
    ],
    DONE: ['return\\s+(?:nil|None|null)\\b'],
  },
  'prep-design-insert-delete-getrandom-o1': {
    INIT: [
      'RandomizedSet\\{idx:\\s*map\\[int\\]int\\{\\}\\}',
      'self\\.values,\\s*self\\.indices\\s*=\\s*\\[\\],\\s*\\{\\}',
      'Map<Integer,\\s*Integer>\\s*indices\\s*=\\s*new HashMap',
    ],
    INSERT: [
      {
        when: 'already present',
        then: [
          'if\\s+_,\\s*ok\\s*:=\\s*s\\.idx\\[val\\];\\s*ok',
          'if\\s+value\\s+in\\s+self\\.indices',
          'if\\s*\\(\\s*indices\\.containsKey\\(value\\)\\s*\\)',
        ],
      },
      's\\.nums\\s*=\\s*append\\(s\\.nums,\\s*val\\)',
      'self\\.values\\.append\\(value\\)',
      'values\\.add\\(value\\)',
    ],
    REMOVE: [
      {
        when: 'not in map',
        then: [
          'if\\s+!ok\\b',
          'if\\s+value\\s+not\\s+in\\s+self\\.indices',
          'if\\s*\\(\\s*index\\s*==\\s*null\\s*\\)',
        ],
      },
      {
        when: 'self-assignment',
        then: [
          'if\\s+index\\s*<\\s*len\\(self\\.values\\)',
          'if\\s*\\(\\s*index\\s*<\\s*values\\.size\\(\\)\\s*\\)',
          's\\.nums\\[i\\]\\s*=\\s*last',
        ],
      },
      {
        when: 'copy the last value',
        then: [
          's\\.nums\\[i\\]\\s*=\\s*last',
          'self\\.values\\[index\\]\\s*=\\s*last',
          'values\\.set\\(index,\\s*last\\)',
        ],
      },
      {
        when: 'Pop the last slot',
        then: [
          's\\.nums\\s*=\\s*s\\.nums\\[:len\\(s\\.nums\\)-1\\]',
          'self\\.values\\.pop\\(\\)',
          'values\\.remove\\(values\\.size\\(\\)\\s*-\\s*1\\)',
        ],
      },
    ],
    RANDOM: [
      'rand\\.Intn\\(len\\(s\\.nums\\)\\)',
      'random\\.choice\\(self\\.values\\)',
      'random\\.nextInt\\(values\\.size\\(\\)\\)',
    ],
    DONE: [
      '^\\s*nums\\s+\\[\\]int\\b',
      'self\\.values,\\s*self\\.indices\\s*=',
      'List<Integer>\\s+values\\s*=\\s*new\\s+ArrayList',
    ],
  },
  'prep-design-logger-rate-limiter': {
    INIT: [
      'Logger\\{map\\[string\\]int\\{\\}\\}',
      'self\\.next_allowed:\\s*dict\\[str,\\s*int\\]\\s*=\\s*\\{\\}',
      'Map<String,\\s*Integer>\\s*nextAllowed\\s*=\\s*new HashMap',
    ],
    PRINT: [
      'l\\.logs\\[msg\\]\\s*=\\s*ts',
      'self\\.next_allowed\\[message\\]\\s*=\\s*timestamp\\s*\\+\\s*10',
      'nextAllowed\\.put\\(message,\\s*timestamp\\s*\\+\\s*10\\)',
    ],
    BLOCK: ['return\\s+false\\b', 'return\\s+False\\b', 'return\\s+false;'],
    DONE: [
      'type\\s+Logger\\s+struct\\{\\s*logs\\s+map\\[string\\]int\\s*\\}',
      '^class\\s+Logger:',
      'class\\s+Logger\\s*\\{',
    ],
  },
  'prep-hash-maps-sort-pairs': {
    INIT: ['dest\\s*:=\\s*make\\(map', 'dest\\s*=\\s*\\{\\}', 'dest\\s*=\\s*new\\s+HashMap'],
    DEST: ['dest\\[v\\]\\s*=\\s*true', 'dest\\[v\\]\\s*=\\s*True', 'dest\\.put\\(v,\\s*true\\)'],
    SCAN: [
      'if\\s*!dest\\[k\\]',
      'if\\s*not\\s+dest\\.get\\(k',
      'if\\s*\\(!dest\\.getOrDefault\\(k',
    ],
    HEAD: ['start\\s*=\\s*k\\b'],
    WALK: ['route\\s*=\\s*append\\(route', 'route\\.append\\(cur', 'route\\.add\\(cur'],
    TAIL: ['route\\s*=\\s*append\\(route', 'route\\.append\\(cur', 'route\\.add\\(cur'],
    DONE: ['return\\s+route\\b'],
  },
  'prep-linked-lists-flatten-doubly-linked-list': {
    INIT: ['\\bstack\\s*(:=|=)'],
    HEAD: ['\\.(Prev|prev)\\s*=\\s*(nil|None|null)'],
    LINK: ['\\.(Next|next)\\s*=\\s*node\\b'],
    DESCEND: ['(append|push)\\([^)]*[Cc]hild\\)'],
    ATTACH: ['\\.([Cc]hild)\\s*=\\s*(nil|None|null)'],
    DONE: ['return\\s+head\\b', 'return\\s+list\\[0\\]'],
  },
  'prep-math-add-two-big-string-numbers': {
    INIT: ['i\\s*,\\s*j\\s*:?=\\s*', 'int i\\s*='],
    ADD: ['\\bsum\\s*:?=\\s*carry\\b', '\\bs\\s*=\\s*carry\\b'],
    WRITE: ['out\\s*=\\s*append\\(', 'out\\.append\\(', 'out\\.write\\('],
    REVERSE: ['l\\s*<\\s*r', '\\.reverse\\(\\)'],
  },
  'prep-math-fizzbuzz': {
    INIT: ['out\\s*:=\\s*make\\(', 'out\\s*=\\s*\\[', 'new\\s+String\\[n\\]'],
    NUM: ['Itoa\\(', 'str\\(i\\)', 'Integer\\.toString\\('],
    FIZZ: ['\\"Fizz\\"'],
    BUZZ: ['\\"Buzz\\"'],
    FIZZBUZZ: ['\\"FizzBuzz\\"'],
    DONE: ['return\\s+out\\b'],
  },
  'prep-math-reverse-number': {
    INIT: ['rev\\s*:?=\\s*0\\b', 'reversed(?:_value)?\\s*:?=\\s*0\\b'],
    POP: [
      'rev\\s*=\\s*rev\\s*\\*\\s*10\\s*\\+\\s*n\\s*%\\s*10',
      'rev\\s*=\\s*_to_int64\\(rev\\s*\\*\\s*10\\s*\\+\\s*n\\s*%\\s*10\\)',
      'reversed(?:_value)?\\s*=\\s*reversed(?:_value)?\\s*\\*\\s*10\\s*\\+\\s*digit',
    ],
    DIV: ['n\\s*/=\\s*10\\b', 'n\\s*=\\s*_to_int64\\(n\\s*//\\s*10\\)', 'remaining\\s*//=\\s*10'],
    DONE: [
      {
        when: 'minus sign',
        then: [
          'return\\s+-rev\\b',
          'return\\s+_to_int64\\(-rev\\)',
          'return\\s+-reversed_value',
          'return\\s+reversed\\b',
        ],
      },
      'return\\s+rev\\b',
      'return\\s+reversed\\b',
      'return\\s+-reversed_value',
    ],
    SIGN: [
      'n\\s*=\\s*-n\\b',
      'n\\s*=\\s*_to_int64\\(-n\\)',
      'negative\\s*=\\s*n\\s*<\\s*0',
      'reversed\\s*<\\s*minInt',
      'reversed\\s*<\\s*Long\\.MIN_VALUE',
    ],
  },
  'prep-stacks-queues-decode-string': {
    INIT: [
      'var\\s+cntStack',
      'counts,\\s*parts,\\s*current,\\s*number\\s*=',
      'Deque<Integer>\\s*counts\\s*=',
    ],
    DIGIT: ['num\\s*=\\s*num\\*10', 'number\\s*=\\s*number\\s*\\*\\s*10'],
    '[': ['append\\(cntStack', 'counts\\.append\\(number\\)', 'counts\\.push\\(number\\)'],
    CHAR: [
      'cur\\s*\\+=\\s*string\\(c\\)',
      'current\\.append\\(char\\)',
      'current\\.append\\(ch\\)',
    ],
    ']': ['strings\\.Repeat\\(', '\\*\\s*counts\\.pop\\(\\)', '\\.repeat\\(counts\\.pop\\(\\)\\)'],
    DONE: ['return\\s+cur\\b', '\\.join\\(current\\)', 'return\\s+current\\.toString\\(\\)'],
  },
  'prep-strings-find-first-unique-character': {
    INIT: ['cnt\\s*:=\\s*map\\[byte\\]int\\{\\}', 'cnt\\s*=\\s*\\{\\}', 'cnt\\s*=\\s*new HashMap'],
    COUNT: [
      'cnt\\[s\\[i\\]\\]\\+\\+',
      'cnt\\[b\\[i\\]\\]\\s*=\\s*cnt\\.get\\(b\\[i\\],\\s*0\\)\\s*\\+\\s*1',
      'cnt\\.merge\\(b\\[i\\],\\s*1,\\s*Integer::sum\\)',
    ],
    COUNTED: [
      'cnt\\[s\\[i\\]\\]\\+\\+',
      'cnt\\[b\\[i\\]\\]\\s*=\\s*cnt\\.get\\(b\\[i\\],\\s*0\\)\\s*\\+\\s*1',
      'cnt\\.merge\\(b\\[i\\],\\s*1,\\s*Integer::sum\\)',
    ],
    FOUND: ['return\\s+i\\b'],
    SCAN: [
      'cnt\\[s\\[i\\]\\]\\s*==\\s*1',
      'cnt\\[b\\[i\\]\\]\\s*==\\s*1',
      'cnt\\.get\\(b\\[i\\]\\)\\s*==\\s*1',
    ],
    DONE: ['return\\s+-1'],
  },
  'prep-strings-run-length-encoding': {
    INIT: ['run,\\s*c\\s*:=\\s*1', '^ {4}run = 1\\b', 'long\\s+run\\s*=\\s*1'],
    EXTEND: ['run\\+\\+', 'run\\s*\\+=\\s*1'],
    FLUSH: [
      '^\\t\\t\\tb = append\\(b, c\\)',
      '^ {12}b\\.append\\(c\\)',
      '^ {16}b\\.write\\(\\(byte\\) c\\)',
    ],
    RESET: ['^\\t\\t\\trun = 1\\b', '^ {12}run = 1\\b', '^ {16}run = 1;'],
    FINAL: [
      '^\\tb = append\\(b, c\\)',
      '^ {4}b\\.append\\(c\\)',
      '^ {8}b\\.write\\(\\(byte\\) c\\)',
    ],
  },
  'prep-trees-is-subtree': {
    INIT: ['root\\s*==\\s*nil', 'root\\s+is\\s+None', 'root\\s*==\\s*null'],
    ANCHOR: ['sameTree\\(root,\\s*sub\\)'],
    MISMATCH: ['a\\.[Vv]al\\s*!=\\s*b\\.[Vv]al'],
    NEXT: ['isSubtree\\(root\\.[Ll]eft,\\s*sub\\)'],
    COMPARE: ['sameTree\\(a\\.[Ll]eft,\\s*b\\.[Ll]eft\\)'],
    MATCH_NULL: [
      'a\\s*==\\s*(nil|null)\\s*&&\\s*b\\s*==\\s*(nil|null)',
      'a\\s+is\\s+None\\s+and\\s+b\\s+is\\s+None',
    ],
    FOUND: ['return\\s+(true|True)\\b'],
    DONE: [
      { when: 'subtree of the big tree', then: ['return\\s+(true|True)\\b'] },
      { when: 'No root node produced', then: ['return\\s+isSubtree\\(root\\.[Ll]eft'] },
    ],
    EMPTY: [
      'return\\s+sub\\s*==\\s*nil',
      'return\\s+sub\\s+is\\s+None',
      'return\\s+sub\\s*==\\s*null',
    ],
  },
  'prep-trees-longest-path-with-different-adjacent-characters': {
    INIT: ['res\\s*(:=|=)\\s*0\\b'],
    ENTER: ['max1,\\s*max2\\s*(:=|=)\\s*0,\\s*0', 'max1\\s*=\\s*0,\\s*max2\\s*=\\s*0'],
    PATH: ['max1\\s*\\+\\s*max2\\s*\\+\\s*1\\s*>\\s*res'],
    RETURN: ['return\\s+max1\\s*\\+\\s*1'],
    KEEP1: ['max1\\s*=\\s*(childLen|child_len)\\b'],
    BLOCK: ['(s|b|bs)\\[child\\]\\s*!=\\s*(s|b|bs)\\[node\\]'],
    DONE: ['return\\s+res\\b'],
    KEEP2: ['max2\\s*=\\s*(childLen|child_len)\\b'],
  },
  'prep-trees-path-sum-to-k': {
    INIT: ['cnt\\s*:=.*0:\\s*1', 'prefix\\s*=\\s*\\{0:\\s*1\\}', 'prefix\\.put\\(0L,\\s*1\\)'],
    LOOKUP: [
      'ans\\s*\\+=\\s*cnt\\[sum-k\\]',
      'count\\s*=\\s*prefix\\.get\\(total\\s*-\\s*target,\\s*0\\)',
      'count\\s*=\\s*prefix\\.getOrDefault\\(total\\s*-\\s*target,\\s*0\\)',
    ],
    RECORD: [
      'cnt\\[sum\\]\\+\\+',
      'prefix\\[total\\]\\s*=\\s*prefix\\.get\\(total,\\s*0\\)\\s*\\+\\s*1',
      'prefix\\.merge\\(total,\\s*1,\\s*Integer::sum\\)',
    ],
    UNDO: [
      'cnt\\[sum\\]--',
      'prefix\\[total\\]\\s*-=\\s*1',
      'prefix\\.put\\(total,\\s*prefix\\.get\\(total\\)\\s*-\\s*1\\)',
    ],
    DONE: ['return\\s+ans\\b', 'return\\s+visit\\(root,\\s*0'],
  },
  'prep-trees-vertical-order-traversal-of-a-binary-tree': {
    INIT: [
      'q\\s*:=\\s*\\[\\]item\\{\\{root,\\s*0,\\s*0\\}\\}',
      'deque\\(\\[\\(root,\\s*0,\\s*0\\)\\]\\)',
      'new\\s+Item\\(root,\\s*0,\\s*0\\)',
    ],
    VISIT: [
      'cols\\[cur\\.c\\]\\s*=\\s*append\\(cols\\[cur\\.c\\],\\s*pt\\{cur\\.r,\\s*cur\\.node\\.Val\\}\\)',
      'cols\\.setdefault\\(c,\\s*\\[\\]\\)\\.append\\(\\(r,\\s*node\\.val\\)\\)',
      'cols\\.computeIfAbsent\\(cur\\.c,',
    ],
    ENQUEUE: [
      'q\\s*=\\s*append\\(q,\\s*item\\{cur\\.node\\.(Left|Right)',
      'q\\.append\\(\\(node\\.(left|right),',
      'q\\.add\\(new\\s+Item\\(cur\\.node\\.(left|right)',
    ],
    SORT: ['sort\\.Slice\\(pts,', 'pts\\.sort\\(key=lambda', 'pts\\.sort\\(\\(a,\\s*b\\)\\s*->'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-arrays-self-exclude-product--division-with-zero-count': {
    INIT: ['zero_?[cC]ount\\s*:?=\\s*0\\b'],
    ZERO: ['zero_?[cC]ount\\s*(?:\\+\\+|\\+=\\s*1)'],
    MULTIPLY: ['product\\s*\\*=\\s*value'],
    ALLOC: ['result\\s*:?=\\s*make\\(', 'result\\s*=\\s*\\[0\\]', 'long\\[\\]\\s+result\\s*='],
    ALL_ZERO: [['if\\s*\\(?\\s*zero_?[cC]ount\\s*>\\s*1', 'return\\s+result']],
    CHECK: ['if\\s*\\(?\\s*zero_?[cC]ount\\s*>\\s*1'],
    ZERO_SLOT: ['result\\[index\\]\\s*=\\s*product\\s*;?\\s*$'],
    SKIP: [['if\\s*\\(?\\s*zero_?[cC]ount\\s*==\\s*1', '^\\s*continue\\b']],
    DIVIDE: ['result\\[index\\]\\s*=\\s*product\\s*//?'],
    DONE: [['=\\s*product\\s*//?', 'return\\s+result']],
  },
  'imp-0-01-bfs-shortest-reach--bellman-ford-relaxation': {
    INIT: ['maxDistance\\s*:=', '^\\s*infinity\\s*=\\s*10', 'int\\s+infinity\\s*='],
    SEED: ['distance\\[start\\]\\s*=\\s*0'],
    PASS: ['^\\s*(?:boolean\\s+)?changed\\s*:?=\\s*(?:false|False)'],
    RELAX: ['^\\s*distance\\[(?:to|right)\\]\\s*=\\s*distance\\[(?:from|left)\\]\\s*\\+\\s*6'],
    RELAX_BACK: ['^\\s*distance\\[(?:from|left)\\]\\s*=\\s*distance\\[(?:to|right)\\]\\s*\\+\\s*6'],
    CHECK: ['if\\s*\\(?\\s*distance\\[(?:from|left)\\]\\s*!=\\s*(?:maxDistance|infinity)'],
    STOP: [['if\\s*\\(?\\s*(?:!changed|not\\s+changed)', '\\bbreak\\b']],
    SKIP_START: [
      ['if\\s*\\(?\\s*vertex\\s*==\\s*start', '\\bcontinue\\b'],
      '^\\s*if\\s+vertex\\s*!=\\s*start',
    ],
    UNREACHED: [
      'result\\s*=\\s*append\\(result,\\s*-1\\)',
      '^\\s*-1\\s+if\\s+distance\\[vertex\\]',
      'result\\[index\\+\\+\\]\\s*=',
    ],
    APPEND: [
      'result\\s*=\\s*append\\(result,\\s*distance\\[vertex\\]\\)',
      '^\\s*-1\\s+if\\s+distance\\[vertex\\]',
      'result\\[index\\+\\+\\]\\s*=',
    ],
    DONE: [
      ['for\\s*\\(?\\s*(?:vertex\\s*:=|int\\s+vertex)', '^\\s*return\\s+result\\b'],
      '^\\s*return\\s+\\[\\s*$',
    ],
  },
  'insertion-sort--binary-position-insertion': {
    INIT: ['for index := 1', 'for index in range\\(1', 'for \\(int index = 1'],
    KEY: ['value := nums\\[index\\]', 'value = nums\\[index\\]'],
    BOUNDS: ['left, right := 0, index', 'left, right = 0, index', 'int left = 0;'],
    PROBE: ['middle :?= left'],
    GO_RIGHT: ['left = middle \\+ 1'],
    GO_LEFT: ['^\\s*right = middle;?\\s*$'],
    SHIFT: ['copy\\(nums\\[left\\+1', 'nums\\[left \\+ 1 : index \\+ 1\\]', 'System\\.arraycopy'],
    PLACE: ['^\\s*nums\\[left\\] = value'],
    DONE: ['for index := 1', 'for index in range\\(1', 'for \\(int index = 1'],
  },
};
