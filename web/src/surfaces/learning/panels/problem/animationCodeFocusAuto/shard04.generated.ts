/**
 * Code-focus patterns for the prep-tier problem library, shard 04 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-18-number-of-good-paths': {
    INIT: ['\\bres\\s*:?=\\s*n\\b'],
    GROUP: ['vals\\[ids\\[j\\]\\]\\s*==\\s*vals\\[ids\\[i\\]\\]'],
    COUNT: ['\\bres\\s*\\+=\\s*c\\s*\\*\\s*\\(c\\s*-\\s*1\\)'],
    UNION: ['(?:goodPathsUnion|_union|\\bunion)\\(parent,\\s*vals,\\s*u,\\s*v\\)'],
    SAME: ['if\\s*\\(?\\s*rx\\s*!=\\s*ry\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-28-combination-of-subset-strings': {
    INIT: ['\\bres\\b.*?(?::=|=)\\s*(?:make\\(|\\[\\]|new\\b)'],
    CHOOSE: ['append\\(path,\\s*ch\\)', 'path\\s*\\+\\s*\\[ch\\]', 'path\\.append\\(ch\\)'],
    RECORD: ['\\*res\\s*=\\s*append\\(\\*res', 'res\\.append\\(', 'res\\.add\\(path'],
    BACKTRACK: [
      'path\\.deleteCharAt\\(',
      'for\\s+_,\\s*ch\\s*:=\\s*range\\s+chars',
      'for\\s+ch\\s+in\\s+chars\\s*:',
    ],
    DONE: ['return\\s+res\\b'],
  },
  'imp-32-generate-binary-strings': {
    INIT: ['^\\s*res\\s*:=\\s*make\\(', '^\\s*res\\s*=\\s*\\[\\]', '^\\s*List<String>\\s+res\\s*='],
    ZERO: ['path\\s*\\+\\s*"0"'],
    RECORD: [
      '^\\s*\\*res\\s*=\\s*append\\(\\*res,\\s*path\\)|^\\s*res\\.append\\(path\\)|^\\s*res\\.add\\(path\\)',
    ],
    ONE: ['path\\s*\\+\\s*"1"'],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-48-find-smallest-letter-greater-than-target': {
    INIT: ['\\blow,\\s*high\\s*:?=\\s*0\\b', '\\blow\\s*=\\s*0,\\s*high\\s*='],
    MID: ['\\bmid\\s*:?=\\s*low\\b'],
    LEFT: ['\\bres\\s*=\\s*mid\\b'],
    RIGHT: ['\\blow\\s*=\\s*mid\\s*\\+\\s*1'],
    DONE: ['return\\s+letters\\[res\\]'],
    WRAP: ['return\\s+letters\\[0\\]'],
  },
  'imp-52-missing-number': {
    TOTAL: ['^\\s*(?:long\\s+)?expected\\s*:?=\\s*'],
    SUBTRACT: ['^\\s*expected\\s*-=\\s*'],
    DONE: ['^\\s*return\\s+(?:int\\(expected\\)|expected\\b|\\(int\\)\\s*expected\\b)'],
  },
  'imp-55-leftmost-column-with-at-least-a-one': {
    INIT: ['\\br,\\s*c\\s*:?=\\s*0\\s*,', 'int\\s+r\\s*=\\s*0\\s*,\\s*c\\s*=\\s*n'],
    ONE: ['\\bres\\s*=\\s*c\\b'],
    ZERO: ['^\\s*r\\s*(?:\\+\\+|\\+=\\s*1)'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-56-squares-of-a-sorted-array': {
    INIT: ['\\bi,\\s*j\\s*:?=\\s*0\\b|\\bi\\s*=\\s*0,\\s*j\\s*='],
    'TAKE-R': ['res\\[k\\]\\s*=\\s*(?:_i64\\()?a\\[j\\]'],
    'TAKE-L': ['res\\[k\\]\\s*=\\s*(?:_i64\\()?a\\[i\\]'],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'imp-74-minimum-path-sum': {
    INIT: ['\\bm,\\s*n\\s*:?=\\s*len\\(grid\\)|\\bint m = grid\\.length'],
    BASE: ['^\\s*for\\s*\\(?\\s*(?:int\\s+)?r\\s*(?::=\\s*1|=\\s*1|in\\s+range\\(1)'],
    EDGE: [
      { when: '^Top row', then: ['grid\\[0\\]\\[c\\]\\s*\\+=\\s*grid\\[0\\]\\[c\\s*-\\s*1\\]'] },
      {
        when: '^Left column',
        then: ['grid\\[r\\]\\[0\\]\\s*\\+=\\s*grid\\[r\\s*-\\s*1\\]\\[0\\]'],
      },
    ],
    FILL: ['grid\\[r\\]\\[c\\]\\s*\\+=\\s*(?:Math\\.)?min\\('],
    DONE: ['return\\s+grid\\[m\\s*-\\s*1\\]\\[n\\s*-\\s*1\\]'],
  },
  'imp-81-range-sum-query-2d-immutable': {
    INIT: ['^\\s*prefix\\s*:?=\\s*(?:make\\(|\\[\\[)', '\\[\\]\\s*prefix\\s*=\\s*new\\b'],
    BASE: [
      '^\\s*prefix\\[i\\]\\s*=\\s*make\\(',
      '^\\s*prefix\\s*=\\s*\\[\\[0\\]',
      '\\[\\]\\s*prefix\\s*=\\s*new\\b',
    ],
    FILL: ['prefix\\[r\\s*\\+\\s*1\\]\\[c\\s*\\+\\s*1\\]\\s*='],
    FULL: ['^\\s*return\\s+prefix\\s*;?\\s*$'],
    QUERY: [
      {
        when: 'big rectangle',
        then: [
          '^\\s*prefix\\[row2 \\+ 1\\]\\[col2 \\+ 1\\]\\s*$',
          '^\\s*return\\s+prefix\\[row2\\s*\\+\\s*1\\]',
        ],
      },
      {
        when: 'band above',
        then: [
          '^\\s*-\\s*prefix\\[row1\\]\\[col2 \\+ 1\\]\\s*$',
          '^\\s*return\\s+prefix\\[row2\\s*\\+\\s*1\\]',
        ],
      },
      {
        when: 'band left',
        then: [
          '^\\s*-\\s*prefix\\[row2 \\+ 1\\]\\[col1\\]\\s*$',
          '^\\s*return\\s+prefix\\[row2\\s*\\+\\s*1\\]',
        ],
      },
      {
        when: 'add it back',
        then: [
          '^\\s*\\+\\s*prefix\\[row1\\]\\[col1\\]\\s*$',
          '^\\s*return\\s+prefix\\[row2\\s*\\+\\s*1\\]',
        ],
      },
    ],
    DONE: ['^\\s*return\\s+(?:\\(\\s*$|prefix\\[row2)'],
  },
  'prep-arrays-reverse-array': {
    INIT: ['i\\s*,\\s*j\\s*:?=\\s*0', 'int\\s+i\\s*=\\s*0'],
    COMPARE: ['i\\s*<\\s*j'],
    SWAP: [
      'nums\\[i\\],\\s*nums\\[j\\]\\s*=\\s*nums\\[j\\],\\s*nums\\[i\\]',
      'nums\\[i\\]\\s*=\\s*nums\\[j\\];',
    ],
    CENTER: ['i\\s*<\\s*j'],
    DONE: ['i\\s*<\\s*j'],
    CROSS: ['i\\s*<\\s*j'],
  },
  'prep-arrays-trap-rain-water': {
    INIT: ['leftMax\\s*,\\s*rightMax\\s*:?=\\s*height\\[l\\]', 'leftMax\\s*=\\s*height\\[l\\]'],
    'WALL-L': ['^\\s*leftMax\\s*=\\s*height\\[l\\];?\\s*$'],
    'FILL-L': ['ans\\s*\\+=\\s*leftMax\\s*-\\s*height\\[l\\]'],
    'WALL-R': ['^\\s*rightMax\\s*=\\s*height\\[r\\];?\\s*$'],
    'FILL-R': ['ans\\s*\\+=\\s*rightMax\\s*-\\s*height\\[r\\]'],
    DONE: [{ when: 'empty', then: ['return\\s+0\\b'] }, 'return\\s+ans\\b'],
  },
  'prep-design-phone-directory': {
    INIT: ['contacts\\s*[:=].*\\{\\}', 'contacts\\s*=\\s*new\\s+HashMap'],
    ADD: ['\\.contacts\\[.*\\]\\s*=', 'contacts\\.put\\('],
    LOOKUP: [':=\\s*pd\\.contacts\\[', 'contacts\\.get\\('],
    SUGGEST: [
      {
        when: 'no child',
        then: [
          [
            'suggest\\(',
            'if\\s*\\(?\\s*node(?:\\.children\\[ch\\])?\\s*(?:==\\s*nil|is\\s+None|==\\s*null)',
          ],
        ],
      },
      'return\\s+(?:append\\(\\[\\]string\\{\\},\\s*node\\.names|list\\(node\\.names\\)|new ArrayList<>\\(node\\.names\\))',
    ],
    DONE: [
      {
        when: 'returned .*[^\\].]\\.?$',
        then: [
          'return\\s+name,\\s*ok\\b',
          'return\\s+self\\.contacts\\.get\\(',
          'return\\s+contacts\\.get\\(',
        ],
      },
      'return\\s+(?:append\\(\\[\\]string\\{\\},\\s*node\\.names|list\\(node\\.names\\)|new ArrayList<>\\(node\\.names\\))',
    ],
    MISS: [
      'return\\s+name,\\s*ok\\b|return\\s+self\\.contacts\\.get\\(|return\\s+contacts\\.get\\(',
    ],
  },
  'prep-design-random-pick-index': {
    INIT: [
      'res,\\s*cnt\\s*:=',
      'selected,\\s*seen\\s*=\\s*-1,\\s*0',
      'selected\\s*=\\s*-1,\\s*seen\\s*=\\s*0',
    ],
    HIT: [
      'rand\\.Intn\\(cnt\\)',
      'random\\.randrange\\(seen\\)',
      'random\\.nextInt\\(\\+\\+seen\\)',
    ],
    DONE: ['return\\s+res\\b', 'return\\s+selected\\b'],
  },
  'prep-design-rle-iterator': {
    INIT: [
      'return\\s+RLEIterator\\{enc:\\s*encoding\\}',
      'self\\.encoding,\\s*self\\.index\\s*=\\s*encoding,\\s*0',
      'this\\.encoding\\s*=\\s*encoding;',
    ],
    SPEND: [
      '^\\s*(?:n|count)\\s*-=\\s*(?:it\\.enc\\[it\\.idx\\]|self\\.encoding\\[self\\.index\\]|encoding\\[index\\])',
    ],
    BITE: [
      '^\\s*(?:it\\.enc\\[it\\.idx\\]|self\\.encoding\\[self\\.index\\]|encoding\\[index\\])\\s*-=\\s*(?:n|count)\\b',
    ],
    DONE: [
      'return\\s+it\\.enc\\[it\\.idx\\+1\\]',
      'return\\s+self\\.encoding\\[self\\.index \\+ 1\\]',
      'return\\s+encoding\\[index \\+ 1\\]',
    ],
    EOF: ['return\\s+-1\\b'],
  },
  'prep-intervals-is-square': {
    INIT: ['d1\\s*:?=\\s*distPoint\\(p1,\\s*p2\\)', 'd1\\s*=\\s*dist_point\\(p1,\\s*p2\\)'],
    DIST: [
      {
        when: 'd1\\s*=\\s*dist',
        then: ['d1\\s*:?=\\s*distPoint\\(p1,\\s*p2\\)', 'd1\\s*=\\s*dist_point\\(p1,\\s*p2\\)'],
      },
      {
        when: 'd2\\s*=\\s*dist',
        then: ['d2\\s*:?=\\s*distPoint\\(p1,\\s*p3\\)', 'd2\\s*=\\s*dist_point\\(p1,\\s*p3\\)'],
      },
      {
        when: 'd3\\s*=\\s*dist',
        then: ['d3\\s*:?=\\s*distPoint\\(p1,\\s*p4\\)', 'd3\\s*=\\s*dist_point\\(p1,\\s*p4\\)'],
      },
      {
        when: 'd4\\s*=\\s*dist',
        then: ['d4\\s*:?=\\s*distPoint\\(p2,\\s*p3\\)', 'd4\\s*=\\s*dist_point\\(p2,\\s*p3\\)'],
      },
      {
        when: 'd5\\s*=\\s*dist',
        then: ['d5\\s*:?=\\s*distPoint\\(p2,\\s*p4\\)', 'd5\\s*=\\s*dist_point\\(p2,\\s*p4\\)'],
      },
      {
        when: 'd6\\s*=\\s*dist',
        then: ['d6\\s*:?=\\s*distPoint\\(p3,\\s*p4\\)', 'd6\\s*=\\s*dist_point\\(p3,\\s*p4\\)'],
      },
    ],
    PICK: ['\\bside\\s*:?=\\s*(?:min\\(|Math\\.min\\()'],
    COUNT: [
      'counts\\[d\\]\\+\\+',
      'counts\\[d\\]\\s*=\\s*counts\\.get\\(d,\\s*0\\)\\s*\\+\\s*1',
      'counts\\.merge\\(d,',
    ],
    CHECK: ['^\\s*return\\s+counts(?:\\[side\\]|\\.get\\(side\\))\\s*==\\s*4'],
    DONE: ['^\\s*return\\s+counts(?:\\[side\\]|\\.get\\(side\\))\\s*==\\s*4'],
  },
  'prep-math-is-binary': {
    INIT: ['n\\s*&\\s*\\(n\\s*-\\s*1\\)'],
    SIGN: ['n\\s*&\\s*\\(n\\s*-\\s*1\\)'],
    MINUS: ['n\\s*&\\s*\\(n\\s*-\\s*1\\)'],
    AND: ['n\\s*&\\s*\\(n\\s*-\\s*1\\)'],
    DONE: ['n\\s*&\\s*\\(n\\s*-\\s*1\\)'],
  },
  'prep-math-power-two': {
    INIT: ['return\\s+n\\s*>\\s*0'],
    SHOW_N: ['return\\s+n\\s*>\\s*0'],
    SHOW_M: ['return\\s+n\\s*>\\s*0'],
    AND: ['return\\s+n\\s*>\\s*0'],
    VERDICT: ['return\\s+n\\s*>\\s*0'],
    GUARD: ['return\\s+n\\s*>\\s*0'],
  },
  'prep-stacks-queues-prefix-to-postfix': {
    INIT: [
      'var\\s+stack\\s*\\[\\]string',
      '^\\s*stack\\s*=\\s*\\[\\]\\s*$',
      'Deque<String>\\s*stack\\s*=',
    ],
    OPERAND: [
      'append\\(stack,\\s*string\\(c\\)\\)',
      'stack\\.append\\(ch\\)',
      'stack\\.push\\(String\\.valueOf\\(ch\\)\\)',
    ],
    OP: [
      'append\\(stack,\\s*a\\+b\\+string\\(c\\)\\)',
      'stack\\.append\\(left \\+ right \\+ ch\\)',
      'stack\\.push\\(left \\+ right \\+ ch\\)',
    ],
    DONE: [
      'return\\s+stack\\[len\\(stack\\)-1\\]',
      'return\\s+stack\\[-1\\]',
      'return\\s+stack\\.pop\\(\\)',
    ],
  },
  'prep-streams-io-rate-limiter-iterator': {
    INIT: [
      'tokens:\\s*burst,',
      'rate_per_second,\\s*burst,\\s*burst',
      'capacity\\s*=\\s*tokens\\s*=\\s*burst',
    ],
    REFILL: ['it\\.tokens\\s*\\+=', 'self\\.tokens\\s*=\\s*min\\(', 'tokens\\s*=\\s*Math\\.min\\('],
    YIELD: [
      'it\\.source\\[it\\.index\\]',
      'self\\.source\\[self\\.index\\]',
      'source\\.get\\(index\\+\\+\\)',
    ],
    WAIT: ['time\\.Sleep\\(', 'return\\s+None', 'return\\s+null'],
    DONE: [
      'it\\.index\\s*<\\s*len\\(it\\.source\\)',
      'self\\.index\\s*<\\s*len\\(self\\.source\\)',
      'index\\s*<\\s*source\\.size\\(\\)',
    ],
  },
  'prep-strings-custom-sort-string': {
    INIT: ['cnt\\s*:=\\s*\\[26\\]int\\{\\}', 'cnt\\s*=\\s*\\[0\\]\\s*\\*\\s*26', 'new int\\[26\\]'],
    COUNT: [
      "cnt\\[c-'a'\\]\\+\\+",
      "cnt\\[ord\\(c\\)\\s*-\\s*ord\\('a'\\)\\]\\s*\\+=\\s*1",
      "cnt\\[s\\.charAt\\(i\\)\\s*-\\s*'a'\\]\\+\\+",
    ],
    TAKE: ['append\\(res,\\s*byte\\(c\\)\\)', 'res\\.append\\(c\\)'],
    SKIP: [
      "for\\s+cnt\\[c-'a'\\]\\s*>\\s*0\\s*\\{",
      "while\\s+cnt\\[ord\\(c\\)\\s*-\\s*ord\\('a'\\)\\]\\s*>\\s*0",
      "while\\s*\\(cnt\\[c\\s*-\\s*'a'\\]\\s*>\\s*0\\)",
    ],
    TAIL: ["append\\(res,\\s*byte\\('a'\\+i\\)\\)", 'res\\.append\\(chr\\(', 'append\\(\\(char\\)'],
    DONE: [
      'return\\s+string\\(res\\)',
      "return\\s+''\\.join\\(res\\)",
      'return\\s+res\\.toString\\(\\)',
    ],
  },
  'prep-strings-group-shifted-strings': {
    INIT: [
      'groups\\s*:=\\s*map\\[',
      'groups:\\s*dict.*=\\s*\\{\\}',
      'Map<String,\\s*List<String>>\\s*groups\\s*=\\s*new HashMap',
    ],
    WORD: [
      'for\\s+_,\\s*s\\s*:=\\s*range\\s+strings\\b',
      'for\\s+text\\s+in\\s+strings\\b',
      'for\\s*\\(\\s*String\\s+text\\s*:\\s*strings\\s*\\)',
    ],
    DIFF: ['key\\[i-1\\]\\s*=\\s*byte\\(', 'key\\s*=\\s*tuple\\(', 'key\\.append\\('],
    NEW: [
      'groups\\[key\\]\\s*=\\s*append\\(groups\\[key\\]',
      'groups\\.setdefault\\(key',
      'groups\\.computeIfAbsent\\(key',
    ],
    MATCH: [
      'groups\\[key\\]\\s*=\\s*append\\(groups\\[key\\]',
      'groups\\.setdefault\\(key',
      'groups\\.computeIfAbsent\\(key',
    ],
    DONE: [
      'return\\s+res\\b',
      'return\\s+list\\(groups\\.values\\(\\)\\)',
      'return\\s+new ArrayList<>\\(groups\\.values\\(\\)\\)',
    ],
  },
  'prep-strings-is-anagram': {
    INIT: [
      'cnt\\s*:=\\s*map\\[',
      'cnt\\s*=\\s*\\{\\}',
      'Map<Byte,\\s*Long>\\s*cnt\\s*=\\s*new HashMap',
    ],
    LEN: [
      'len\\(s\\)\\s*!=\\s*len\\(t\\)',
      'len\\(sb\\)\\s*!=\\s*len\\(tb\\)',
      'sb\\.length\\s*!=\\s*tb\\.length',
    ],
    TALLY: [
      'cnt\\[s\\[i\\]\\]\\+\\+',
      'cnt\\[sb\\[i\\]\\]\\s*=\\s*cnt\\.get\\(sb\\[i\\]',
      'cnt\\.merge\\(sb\\[i\\]',
    ],
    CHECK: ['if\\s+v\\s*!=\\s*0', 'if\\s*\\(v\\s*!=\\s*0\\)'],
    DONE: ['return\\s+true\\b', 'return\\s+True\\b'],
  },
  'prep-strings-number-of-steps-to-reduce-a-number-in-binary-representation': {
    INIT: ['steps,\\s*carry\\s*:?=\\s*0,\\s*0', 'steps\\s*=\\s*0,\\s*carry\\s*=\\s*0'],
    ODD: ['steps\\s*\\+=\\s*2'],
    EVEN: ['steps\\+\\+', 'steps\\s*\\+=\\s*1'],
    DONE: ['return\\s+steps\\s*\\+\\s*carry'],
  },
  'prep-strings-valid-number': {
    INIT: [
      'seenDigit,\\s*seenDot,\\s*seenExp\\s*:=',
      'seen_digit\\s*=\\s*seen_dot\\s*=\\s*seen_exp\\s*=\\s*False',
      'boolean\\s+seenDigit\\s*=\\s*false,\\s*seenDot\\s*=\\s*false,\\s*seenExp\\s*=\\s*false',
    ],
    DIGIT: ['seenDigit = true\\b', 'seen_digit = True\\b'],
    EXP: ['seenExp = true\\b', 'seen_exp = True\\b'],
    SIGN: [
      "c\\s*==\\s*'\\+'\\s*\\|\\|\\s*c\\s*==\\s*'-'",
      'c\\s*==\\s*0x2B\\s*or\\s*c\\s*==\\s*0x2D',
    ],
    DONE: ['return seenDigit\\b', 'return seen_digit\\b'],
    REJECT: [
      {
        when: 'is a sign but',
        then: [["\\bc\\s*==\\s*(?:'\\+'|0x2B)", 'return\\s+(?:false|False)\\b']],
      },
      {
        when: 'starts an exponent, but',
        then: [["\\bc\\s*==\\s*(?:'e'|0x65)", 'return\\s+(?:false|False)\\b']],
      },
      {
        when: 'is a decimal point, but',
        then: [["\\bc\\s*==\\s*(?:'\\.'|0x2E)", 'return\\s+(?:false|False)\\b']],
      },
      ['^\\s*(?:\\}\\s*)?else\\s*[{:]\\s*$', 'return\\s+(?:false|False)\\b'],
      '^\\t\\t\\treturn false$',
      '^ {12}return False$',
      '^ {16}return false;$',
    ],
    DOT: ['\\bseen_?[dD]ot\\s*=\\s*(?:true|True)\\b'],
  },
  'prep-trees-convert-sorted-array-to-bst': {
    INIT: ['func\\s*\\(l,\\s*r', 'def\\s+build\\(l,\\s*r\\)', 'TreeNode\\s+build\\('],
    MID: ['\\bm\\s*(:=|=)\\s*\\(l\\s*\\+\\s*r\\)'],
    PLACE: ['TreeNode\\{Val:\\s*nums\\[m\\]\\}', 'TreeNode\\(nums\\[m\\]\\)'],
    EMPTY: ['return\\s+nil\\b', 'return\\s+None\\b', 'return\\s+null\\b'],
    DONE: ['return\\s+build\\(0', 'return\\s+build\\(nums,\\s*0'],
  },
  'prep-arrays-max-profit-selling-stocks--brute-force-pairs': {
    INIT: ['\\bbest\\s*:?=\\s*0\\b'],
    BUY: ['for\\s*\\(?\\s*(?:int\\s+)?buy\\b'],
    CHECK: [
      'if\\s+prices\\[sell\\]\\s*-\\s*prices\\[buy\\]\\s*>\\s*best',
      'best\\s*=\\s*(?:Math\\.)?max\\(best',
    ],
    BEST: ['^\\s*best\\s*=\\s*prices\\[sell\\]', 'best\\s*=\\s*(?:Math\\.)?max\\(best'],
    DONE: ['return\\s+best\\b'],
  },
  'prep-arrays-trap-rain-water--prefix-suffix-maxima': {
    INIT: [
      'leftMax\\s*:=\\s*make\\(',
      'left_max\\s*=\\s*\\[0\\]\\s*\\*\\s*n',
      'int\\[\\]\\s+leftMax\\s*=\\s*new',
    ],
    'SEED-L': ['left_?[mM]ax\\[0\\]\\s*=\\s*height\\[0\\]'],
    LEFT: [
      { when: 'is taller than', then: ['^\\s*leftMax\\[index\\]\\s*=\\s*height\\[index\\]'] },
      '^\\s*leftMax\\[index\\]\\s*=\\s*leftMax\\[index-1\\]\\s*$',
      'left_max\\[index\\]\\s*=\\s*max\\(',
      'leftMax\\[index\\]\\s*=\\s*Math\\.max\\(',
    ],
    'SEED-R': ['right_?[mM]ax\\[n\\s*-\\s*1\\]\\s*=\\s*height\\[n\\s*-\\s*1\\]'],
    RIGHT: [
      { when: 'is taller than', then: ['^\\s*rightMax\\[index\\]\\s*=\\s*height\\[index\\]'] },
      '^\\s*rightMax\\[index\\]\\s*=\\s*rightMax\\[index\\+1\\]\\s*$',
      'right_max\\[index\\]\\s*=\\s*max\\(',
      'rightMax\\[index\\]\\s*=\\s*Math\\.max\\(',
    ],
    SUM: ['water\\s*\\+=\\s*'],
    DONE: [{ when: 'empty', then: ['return\\s+0\\b'] }, 'return\\s+water\\b'],
  },
  'imp-0-07-shortest-distance-from-all-buildings--progressive-grid-marking': {
    INIT: [
      'distances\\s*:?=\\s*(?:make\\(|\\[\\[0\\]|new int)',
      'int\\[\\]\\[\\]\\s*distances\\s*=',
    ],
    BUILDING: [
      'queue\\s*:=\\s*\\[\\]\\[2\\]int\\{\\{row,\\s*column\\}\\}',
      'queue\\s*=\\s*deque\\(\\[\\(row,\\s*column\\)\\]\\)',
      'queue\\.add\\(new int\\[\\]\\{row,\\s*column\\}\\)',
    ],
    SKIP: [
      'grid\\[nextRow\\]\\[nextColumn\\]\\s*!=\\s*mark',
      'grid\\[next_row\\]\\[next_column\\]\\s*==\\s*mark',
    ],
    REACH: ['grid\\[next_?[rR]ow\\]\\[next_?[cC]olumn\\]\\s*=\\s*mark\\s*-\\s*1'],
    MARK: ['^\\s*mark--', '^\\s*mark\\s*-=\\s*1'],
    BEST: ['^\\s*best\\s*=\\s*distances\\[row\\]\\[column\\]'],
    DONE: [
      {
        when: 'return -1',
        then: [
          '^\\s*return\\s+-1\\b',
          'return\\s+-1\\s+if',
          'return\\s+best\\s*==\\s*1\\s*<<\\s*30',
        ],
      },
      '^\\s*return\\s+best\\s*$',
      'return\\s+-1\\s+if',
      'return\\s+best\\s*==\\s*1\\s*<<\\s*30',
    ],
  },
  'imp-20-course-schedule--dfs-topological-sort': {
    INIT: [
      '^\\s*adj\\s*:=\\s*make',
      '^\\s*adjacency\\s*:\\s*List',
      'List<List<Integer>>\\s+adjacency\\s*=',
    ],
    SEED: ['if\\s*\\(?\\s*state\\[(?:i|course)\\]\\s*==\\s*0\\s*(?:&&|and)'],
    ENTER: ['state\\[(?:v|course)\\]\\s*=\\s*1\\b'],
    CALL: ['(?:btCoursesTopo\\(adj,\\s*nb|not\\s+visit\\(next_course\\)|!visit\\(nextCourse)'],
    CYCLE: [
      ['if\\s*\\(?\\s*state\\[(?:v|course)\\]\\s*==\\s*1\\b', 'return\\s+(?:false|False)\\b'],
    ],
    SKIP: [['if\\s*\\(?\\s*state\\[(?:v|course)\\]\\s*==\\s*2\\b', 'return\\s+(?:true|True)\\b']],
    UNWIND: [
      [
        '(?:btCoursesTopo\\(adj,\\s*nb|not\\s+visit\\(next_course\\)|!visit\\(nextCourse)',
        'return\\s+(?:false|False)\\b',
      ],
    ],
    FINISH: [
      '\\*order\\s*=\\s*append\\(\\*order,\\s*v\\)',
      'order\\.append\\(course\\)',
      'order\\.add\\(course\\)',
    ],
    REVERSE: [
      'for\\s+i,\\s*j\\s*:=\\s*0,\\s*len\\(order\\)',
      'order\\.reverse\\(\\)',
      'Collections\\.reverse\\(order\\)',
    ],
    DONE: [
      {
        when: 'cycle',
        then: [
          [
            'if\\s*\\(?\\s*state\\[(?:i|course)\\]\\s*==\\s*0\\s*(?:&&|and)',
            'return\\s+(?:nil|None|null)\\b',
          ],
        ],
      },
      '^\\s*return\\s+order\\s*$',
      '^\\s*return\\s+result;',
    ],
  },
  'imp-7-is-graph-bipartite--dfs-two-coloring': {
    INIT: ['\\bcolors\\s*:?=\\s*(?:make|\\[0\\])', 'int\\[\\]\\s+colors\\s*='],
    SEED: ['colors\\[vertex\\]\\s*==\\s*0\\s*(?:&&|and)'],
    PAINT: ['colors\\[vertex\\]\\s*=\\s*color\\b'],
    CALL: ['(?:colorComponent|color_component)\\((?:adj,\\s*)?neighbor'],
    UNWIND: [
      [
        '(?:colorComponent|color_component)\\((?:adj,\\s*)?neighbor',
        'return\\s+(?:false|False)\\b',
      ],
    ],
    CLASH: [
      [
        '(?:else\\s+if|elif)\\s*\\(?\\s*colors\\[neighbor\\]\\s*==\\s*color\\b',
        'return\\s+(?:false|False)\\b',
      ],
    ],
    OK: ['(?:else\\s+if|elif)\\s*\\(?\\s*colors\\[neighbor\\]\\s*==\\s*color\\b'],
    RETURN: [
      [
        'colorComponent\\s*=\\s*func|def\\s+color_component|private\\s+boolean\\s+colorComponent',
        'return\\s+(?:true|True)\\b',
      ],
    ],
    DONE: [
      {
        when: 'NOT bipartite',
        then: [['colors\\[vertex\\]\\s*==\\s*0\\s*(?:&&|and)', 'return\\s+(?:false|False)\\b']],
      },
      ['colors\\[vertex\\]\\s*==\\s*0\\s*(?:&&|and)', 'return\\s+(?:true|True)\\b'],
    ],
  },
  'imp-75-minimum-deletions-to-make-string-balanced--split-point-prefix-suffix-counts': {
    INIT: [
      '^\\s*remainingA\\s*:=\\s*0\\b',
      '^\\s*remaining_a\\s*=\\s*sum\\(',
      '^\\s*int\\s+remainingA\\s*=\\s*0\\b',
    ],
    COUNT: ['^\\s*remainingA\\+\\+', '^\\s*remaining_a\\s*=\\s*sum\\('],
    START: [
      '^\\s*best\\s*:=\\s*remainingA\\b',
      '^\\s*best\\s*=\\s*remaining_a\\b',
      '^\\s*int\\s+best\\s*=\\s*remainingA\\b',
    ],
    MOVE_B: ['^\\s*leftB\\+\\+', '^\\s*left_b\\s*\\+=\\s*1\\b'],
    MOVE_A: ['^\\s*remainingA--', '^\\s*remaining_a\\s*-=\\s*1\\b'],
    BEST: [
      '^\\s*best\\s*=\\s*leftB\\s*\\+\\s*remainingA\\b',
      '^\\s*best\\s*=\\s*(?:min|Math\\.min)\\(',
    ],
    KEEP: [
      '^\\s*if\\s+leftB\\s*\\+\\s*remainingA\\s*<\\s*best\\b',
      '^\\s*best\\s*=\\s*(?:min|Math\\.min)\\(',
    ],
    DONE: ['^\\s*return\\s+best\\b'],
  },
  'imp-76-distinct-subsequences--top-down-memoization': {
    INIT: [
      '^\\s*memo\\s*:=\\s*map',
      '^\\s*memo\\s*=\\s*\\{\\}',
      'return\\s+count\\(s,\\s*t,\\s*0,\\s*0,\\s*new',
    ],
    BASE_T: ['^\\s*return\\s+1\\s*;?\\s*$'],
    BASE_S: ['^\\s*return\\s+0\\s*;?\\s*$'],
    HIT: [
      '^\\s*return\\s+v\\s*$',
      '^\\s*return\\s+memo\\[key\\]\\s*$',
      '^\\s*return\\s+memo\\[sourceIndex\\]\\[targetIndex\\];',
    ],
    CALL: ['^\\s*memo\\[key\\]\\s*=\\s*btNumDistinct\\(', 'result\\s*=\\s*count\\('],
    TAKE: ['^\\s*memo\\[key\\]\\s*\\+=\\s*btNumDistinct\\(', '^\\s*result\\s*\\+=\\s*count\\('],
    STORE: [
      '^\\s*memo\\[key\\]\\s*=\\s*result\\s*$',
      '^\\s*return\\s+memo\\[key\\]',
      '^\\s*return\\s+result\\s*$',
      '^\\s*memo\\[sourceIndex\\]\\[targetIndex\\]\\s*=\\s*result',
    ],
    DONE: [
      'return\\s+btNumDistinct\\(s,\\s*t,\\s*0,\\s*0',
      '^\\s*return\\s+count\\(0,\\s*0\\)',
      'return\\s+count\\(s,\\s*t,\\s*0,\\s*0,',
    ],
  },
  'imp-77-unique-paths--top-down-memoization': {
    INIT: [
      '^\\s*memo\\s*:=\\s*map',
      '^\\s*memo\\s*=\\s*\\{\\}',
      'return\\s+paths\\(m,\\s*n,\\s*new\\s+HashMap',
    ],
    BASE: ['^\\s*return\\s+1\\s*;?\\s*$'],
    HIT: ['^\\s*return\\s+v\\s*$', '^\\s*return\\s+cached\\s*;', '^\\s*return\\s+memo\\[key\\]'],
    CALL: [
      '^\\s*memo\\[key\\]\\s*=\\s*btUniquePaths\\(',
      '^\\s*memo\\[key\\]\\s*=\\s*paths\\(',
      '^\\s*long\\s+result\\s*=\\s*paths\\(',
    ],
    STORE: [
      '^\\s*memo\\[key\\]\\s*=\\s*btUniquePaths\\(',
      '^\\s*memo\\[key\\]\\s*=\\s*paths\\(',
      '^\\s*memo\\.put\\(key',
    ],
    DONE: [
      'return\\s+btUniquePaths\\(m\\s*-\\s*1,\\s*n\\s*-\\s*1',
      '^\\s*return\\s+paths\\(m,\\s*n\\)',
      'return\\s+paths\\(m,\\s*n,\\s*new',
    ],
  },
};
