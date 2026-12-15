/**
 * Code-focus patterns for the prep-tier problem library, shard 08 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-12-shortest-path-in-binary-matrix': {
    INIT: ['^\\s*(?:int\\s+)?n\\s*:?=\\s*(?:len\\(grid\\)|grid\\.length)'],
    START: ['^\\s*(?:q\\s*:?=.*\\b0,\\s*0\\b|q\\.add\\(new int\\[\\]\\{0,\\s*0\\}\\))'],
    EXPAND: ['\\bcur\\s*:?=\\s*q(?:\\[0\\]|\\.poll\\(\\))|=\\s*q\\.popleft\\(\\)'],
    GOAL: ['if\\s*\\(?\\s*r\\s*==\\s*n\\s*-\\s*1\\s*(?:&&|and)\\s*c\\s*==\\s*n\\s*-\\s*1'],
    DONE: [
      {
        when: 'never reached|queue is empty',
        then: [['^\\s*steps\\s*(?:\\+\\+|\\+=\\s*1)', 'return\\s+-1\\b']],
      },
      { when: 'No clear path', then: ['return\\s+-1\\b'] },
      '^\\s*return\\s+steps\\b',
    ],
    BLOCKED: ['if\\s*\\(?\\s*grid\\[0\\]\\[0\\]\\s*!=\\s*0'],
  },
  'imp-34-generate-parentheses': {
    INIT: ['\\bres\\b.*?(?::=|=)\\s*(?:make\\(|\\[\\]|new\\b)'],
    OPEN: ['path\\s*\\+\\s*\\"\\(\\"'],
    CLOSE: ['path\\s*\\+\\s*\\"\\)\\"'],
    RECORD: ['\\*res\\s*=\\s*append\\(\\*res,\\s*path\\)', 'res\\.(?:append|add)\\(path\\)'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-39-different-ways-to-add-parentheses': {
    INIT: [
      '^\\s*memo\\s*:?=\\s*make\\(',
      '^\\s*memo\\s*:\\s*Dict\\b.*=\\s*\\{\\}',
      '\\bmemo\\s*=\\s*new\\s+HashMap\\b',
    ],
    SPLIT: ['\\bleft\\s*:?=\\s*_?bt_?[wW]ays\\('],
    LEAF: ['strconv\\.Atoi\\(expr\\)|res\\.append\\(int\\(expr\\)\\)|Integer\\.parseInt\\(expr\\)'],
    EVAL: ['^\\s*return\\s+res\\b'],
    COMBINE: [
      {
        when: '[-\u2212]?\\d+ \\+ [-\u2212]?\\d+ =',
        then: [
          'res\\.(?:append|add)\\(a \\+ b\\)',
          'res\\s*=\\s*append\\(res,\\s*btApply\\(a,\\s*op,\\s*b\\)\\)',
        ],
      },
      {
        when: '[-\u2212]?\\d+ [-\u2212] [-\u2212]?\\d+ =',
        then: [
          'res\\.(?:append|add)\\(a - b\\)',
          'res\\s*=\\s*append\\(res,\\s*btApply\\(a,\\s*op,\\s*b\\)\\)',
        ],
      },
      {
        when: '[-\u2212]?\\d+ [*\u00d7] [-\u2212]?\\d+ =',
        then: [
          'res\\.(?:append|add)\\(a \\* b\\)',
          'res\\s*=\\s*append\\(res,\\s*btApply\\(a,\\s*op,\\s*b\\)\\)',
        ],
      },
    ],
    DONE: ['^\\s*return\\s+_?bt_?[wW]ays\\(expr,\\s*memo\\)'],
  },
  'imp-69-longest-valid-parentheses': {
    INIT: ['^\\s*stack\\s*:?=\\s*(?:\\[\\]int\\{-1\\}|\\[-1\\])', 'stack\\.push\\(-1\\)'],
    PUSH: ['stack\\s*=\\s*append\\(stack,\\s*i\\)|stack\\.append\\(i\\)|stack\\.push\\(i\\)'],
    MEASURE: ['\\bl\\s*:?=\\s*i\\s*-\\s*stack'],
    DONE: ['^\\s*return\\s+res\\b'],
    BOUNDARY: [
      [
        'len\\(stack\\)\\s*==\\s*0|if\\s+not\\s+stack\\b|stack\\.isEmpty\\(\\)',
        'stack\\s*=\\s*append\\(stack,\\s*i\\)|stack\\.append\\(i\\)|stack\\.push\\(i\\)',
      ],
    ],
  },
  'imp-7-is-graph-bipartite': {
    INIT: ['\\bcolor\\s*:?=\\s*(?:make|\\[0\\]|new)'],
    SEED: ['\\bq\\s*:?=\\s*(?:\\[\\]int\\{i\\}|deque\\(\\[i\\]\\))|\\bq\\.add\\(i\\)'],
    VISIT: ['\\bv\\s*:?=\\s*q(?:\\[0\\]|\\.popleft\\(\\)|\\.poll\\(\\))'],
    PAINT: ['\\bcolor\\[nb\\]\\s*=\\s*3\\s*-\\s*color\\[v\\]'],
    OK: ['(?:else\\s+if|elif)\\s*\\(?\\s*color\\[nb\\]\\s*==\\s*color\\[v\\]'],
    DONE: [
      { when: 'NOT bipartite|\\(false\\)', then: ['return\\s+(?:false|False)\\b'] },
      'return\\s+(?:true|True)\\b',
    ],
    CLASH: ['return\\s+(?:false|False)\\b'],
  },
  'imp-73-maximum-number-of-points-with-cost': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make|\\[|new)'],
    BASE: ['\\bdp(?:\\[j\\])?\\s*=\\s*(?:int64\\()?\\[?points\\[0\\]\\[j\\]'],
    SWEEP: [
      {
        when: '^Right to left',
        then: ['\\bright\\[j\\]\\s*=\\s*right\\[j\\s*\\+\\s*1\\]\\s*-\\s*1'],
      },
      '\\bleft\\[j\\]\\s*=\\s*left\\[j\\s*-\\s*1\\]\\s*-\\s*1',
    ],
    FILL: ['\\bdp\\[j\\]\\s*=\\s*(?:int64\\()?points\\[i\\]\\[j\\]\\)?\\s*\\+\\s*best'],
    DONE: ['^\\s*return\\s+res\\b'],
  },
  'prep-arrays-find-intersection-of-two-sorted': {
    INIT: ['i,\\s*j\\s*:?=\\s*0,\\s*0', 'int\\s+i\\s*=\\s*0,\\s*j\\s*=\\s*0'],
    ADV_A: [['a\\[i\\]\\s*<\\s*b\\[j\\]', 'i\\+\\+|i\\s*\\+=\\s*1']],
    MATCH: ['out\\s*=\\s*append\\(out,\\s*a\\[i\\]\\)', 'out\\.(append|add)\\(a\\[i\\]\\)'],
    ADV_B: [['\\}\\s*else\\s*\\{|^\\s*else\\s*:', 'j\\+\\+|j\\s*\\+=\\s*1']],
    DONE: ['return\\s+out\\b', 'return\\s+res\\b'],
  },
  'prep-design-design-an-expression-tree-with-evaluate-function': {
    INIT: [
      'var\\s+stack\\s+\\[\\]\\*ExprNode',
      'stack\\s*=\\s*\\[\\]',
      'Deque<ExprNode>\\s*stack\\s*=\\s*new ArrayDeque',
    ],
    PUSH: ['ExprNode\\{val:\\s*tok\\}', 'ExprNode\\(token\\)\\)', 'new ExprNode\\(token\\)\\)'],
    OP: [
      'ExprNode\\{tok,\\s*l,\\s*r\\}',
      'ExprNode\\(token,\\s*left,\\s*right\\)',
      'new ExprNode\\(token,\\s*left,\\s*right\\)',
    ],
    EVAL: [
      'func \\(n \\*ExprNode\\) Evaluate\\(\\) int \\{',
      'def evaluate\\(self\\) -> int:',
      'int evaluate\\(\\) \\{',
    ],
  },
  'prep-design-detect-squares': {
    INIT: [
      'cnt:\\s*map\\[\\[2\\]int\\]int\\{\\}',
      'self\\.counts\\s*=\\s*Counter\\(\\)',
      'Map<Integer, Map<Integer, Integer>>\\s*counts\\s*=\\s*new HashMap',
    ],
    ADD: [
      '\\bd\\.cnt\\[\\[2\\]int\\{point\\[0\\],\\s*point\\[1\\]\\}\\]\\+\\+',
      'self\\.counts\\[tuple\\(point\\)\\]\\s*\\+=\\s*1',
      'counts\\.computeIfAbsent\\(point\\[0\\]',
    ],
    CORNER: [
      '\\bres\\s*\\+=\\s*freq\\s*\\*\\s*d\\.cnt\\[',
      'total\\s*\\+=\\s*frequency\\s*\\*\\s*self\\.counts',
      'total\\s*\\+=\\s*cell\\.getValue\\(\\)\\s*\\*\\s*at\\(',
    ],
    COUNT: ['^\\s*return\\s+(?:res|total)\\b'],
    DONE: ['^\\s*return\\s+(?:res|total)\\b'],
  },
  'prep-design-tiny-url': {
    INIT: [
      'toShort:\\s*map\\[string\\]string\\{\\}',
      'self\\.to_short, self\\.to_long = \\{\\}, \\{\\}',
      'toShort\\s*=\\s*new HashMap',
    ],
    ENCODE: [
      {
        when: 'already holds',
        then: ['return\\s+(?:short\\s*$|self\\.to_short\\[long_url\\]|toShort\\.get\\(longUrl\\))'],
      },
      'tinyUrlEncodeID\\(t\\.nextID\\)',
      'join\\(reversed\\(code\\)\\)',
      'code\\.reverse\\(\\)',
    ],
    DECODE: [
      'longURL,\\s*ok\\s*:=\\s*t\\.toLong\\[shortURL\\]',
      'self\\.to_long\\.get\\(short_url\\)',
      'toLong\\.get\\(shortUrl\\)',
    ],
    DONE: [
      'return\\s+longURL,\\s*ok\\b',
      'self\\.to_long\\.get\\(short_url\\)',
      'toLong\\.get\\(shortUrl\\)',
    ],
  },
  'prep-hash-maps-find-kth-largest': {
    INIT: ['target\\s*:?=\\s*len\\(a\\)\\s*-\\s*k', 'target\\s*=\\s*a\\.length\\s*-\\s*k'],
    PIVOT: ['pivot\\s*:?=\\s*a\\[hi\\]'],
    KEEP: ['a\\[i\\],\\s*a\\[store\\]\\s*=\\s*a\\[store\\],\\s*a\\[i\\]', 'long t = a\\[i\\];'],
    PASS: ['if\\s*\\(?a\\[i\\]\\s*<=\\s*pivot\\)?'],
    PLACE: [
      'a\\[store\\],\\s*a\\[hi\\]\\s*=\\s*a\\[hi\\],\\s*a\\[store\\]',
      'long t = a\\[store\\];',
    ],
    RIGHT: ['lo\\s*=\\s*p\\s*\\+\\s*1'],
    FOUND: ['return\\s+a\\[p\\]'],
    LEFT: ['hi\\s*=\\s*p\\s*-\\s*1'],
    SWAP: ['a\\[i\\],\\s*a\\[store\\]\\s*=\\s*a\\[store\\],\\s*a\\[i\\]', 'long t = a\\[i\\];'],
  },
  'prep-hash-maps-find-most-popular-cost-books': {
    INIT: [
      'costCount\\s*:=\\s*make\\(',
      'costCount\\s*=\\s*\\{\\}',
      'Map<Long,\\s*Long>\\s*costCount\\s*=\\s*new\\s+HashMap',
    ],
    COUNT: [
      'costCount\\[b\\.Cost\\]\\+\\+',
      'costCount\\[b\\.Cost\\]\\s*=\\s*costCount\\.get\\(b\\.Cost,\\s*0\\)\\s*\\+\\s*1',
      'costCount\\.merge\\(b\\.Cost,\\s*1L,',
    ],
    BEST: ['cnt\\s*>\\s*bestCnt'],
    PICK: [
      'var ids \\[\\]string',
      'ids\\s*=\\s*\\[\\]',
      'List<String> ids = new ArrayList<>\\(\\);',
    ],
    COLLECT: ['b\\.Cost\\s*==\\s*bestCost'],
    DONE: ['return\\s+ids\\b'],
  },
  'prep-hash-maps-find-top-k-tweet-words-in-last': {
    INIT: [
      'counts\\s*:=\\s*make\\(map\\[string\\]int\\)',
      'counts\\s*=\\s*Counter\\(',
      'Map<String,\\s*Integer>\\s*counts\\s*=\\s*new\\s+HashMap',
    ],
    SKIP: [
      'tw\\.Time > now \\|\\| now-tw\\.Time > window',
      'counts\\s*=\\s*Counter\\(',
      'if\\s*\\(\\s*tweet\\.time\\s*>=\\s*now\\s*-\\s*window\\s*&&\\s*tweet\\.time\\s*<=\\s*now',
    ],
    COUNT: [
      'counts\\[tw\\.Word\\]\\+\\+',
      'counts\\s*=\\s*Counter\\(',
      'counts\\.merge\\(tweet\\.word,\\s*1,\\s*Integer::sum\\)',
    ],
    SORT: ['sort\\.Slice\\(items,', 'sorted\\(counts\\.items\\(\\)', '\\.sorted\\(Comparator'],
    DONE: [
      'return\\s+res\\b',
      'return \\[word for word, _ in sorted\\(',
      '\\.limit\\(k\\)\\.map\\(Map\\.Entry::getKey\\)',
    ],
  },
  'prep-hash-maps-get-all-element-counts': {
    INIT: [
      'counts\\s*:=\\s*make\\(map\\[int\\]int\\)',
      'counts:\\s*Dict\\[int,\\s*int\\]\\s*=\\s*\\{\\}',
      'Map<Long,\\s*Long>\\s*counts\\s*=\\s*new\\s+HashMap',
    ],
    SCAN: [
      'counts\\[x\\]\\+\\+',
      'counts\\[x\\]\\s*=\\s*counts\\.get\\(x,\\s*0\\)\\s*\\+\\s*1',
      'counts\\.merge\\(x,\\s*1L,\\s*Long::sum\\)',
    ],
    BUMP: [
      'counts\\[x\\]\\+\\+',
      'counts\\[x\\]\\s*=\\s*counts\\.get\\(x,\\s*0\\)\\s*\\+\\s*1',
      'counts\\.merge\\(x,\\s*1L,\\s*Long::sum\\)',
    ],
    DONE: ['return\\s+counts\\b'],
  },
  'prep-linked-lists-merge-two-sorted-lists': {
    INIT: ['\\bdummy\\s*(:=|=)\\s*(&ListNode\\{\\}|ListNode\\(\\)|new ListNode\\(\\))'],
    COMPARE: ['l1\\s*(!=\\s*nil|is\\s+not\\s+None|!=\\s*null)\\s*(&&|and)\\s*l2'],
    ATTACH_L2: ['cur\\.(Next|next)\\s*=\\s*l2\\b'],
    ATTACH_L1: ['cur\\.(Next|next)\\s*=\\s*l1\\b'],
    APPEND_REST: ['^\\t\\tcur\\.Next = l1\\b', '^ {8}cur\\.next = l1\\b', '^ {12}cur\\.next = l1;'],
    DONE: ['return\\s+dummy\\.(Next|next)\\b'],
  },
  'prep-math-basic-calculator-ii': {
    INIT: ['var\\s+stack\\s*\\[\\]int', 'stack\\s*=\\s*\\[\\]', 'stack\\s*=\\s*new\\s+ArrayList'],
    DIGIT: ['num\\s*=\\s*num\\s*\\*\\s*10'],
    OP: [
      {
        when: "Pending operator is '\\+'",
        then: [
          'append\\(stack,\\s*num\\)',
          'stack\\.append\\(\\s*num\\)',
          'stack\\.add\\(\\s*num\\)',
        ],
      },
      {
        when: "Pending operator is '[\u2212-]'",
        then: [
          'append\\(stack,\\s*-num\\)',
          'stack\\.append\\(\\s*-num\\)',
          'stack\\.add\\(\\s*-num\\)',
        ],
      },
      {
        when: "Pending operator is '\u00d7'",
        then: [
          'stack\\[len\\(stack\\)-1\\]\\s*\\*=',
          'stack\\[-1\\]\\s*=\\s*stack\\[-1\\]\\s*\\*\\s*num',
          'stack\\.get\\(stack\\.size\\(\\) - 1\\)\\s*\\*\\s*num',
        ],
      },
      {
        when: "Pending operator is '\u00f7'",
        then: [
          'stack\\[len\\(stack\\)-1\\]\\s*/=',
          '_trunc_div\\(stack\\[-1\\],\\s*num\\)',
          'stack\\.get\\(stack\\.size\\(\\) - 1\\)\\s*/\\s*num',
        ],
      },
    ],
    FLUSH: [
      {
        when: "Pending operator is '\\+'",
        then: [
          'append\\(stack,\\s*num\\)',
          'stack\\.append\\(\\s*num\\)',
          'stack\\.add\\(\\s*num\\)',
        ],
      },
      {
        when: "Pending operator is '[\u2212-]'",
        then: [
          'append\\(stack,\\s*-num\\)',
          'stack\\.append\\(\\s*-num\\)',
          'stack\\.add\\(\\s*-num\\)',
        ],
      },
      {
        when: "Pending operator is '\u00d7'",
        then: [
          'stack\\[len\\(stack\\)-1\\]\\s*\\*=',
          'stack\\[-1\\]\\s*=\\s*stack\\[-1\\]\\s*\\*\\s*num',
          'stack\\.get\\(stack\\.size\\(\\) - 1\\)\\s*\\*\\s*num',
        ],
      },
      {
        when: "Pending operator is '\u00f7'",
        then: [
          'stack\\[len\\(stack\\)-1\\]\\s*/=',
          '_trunc_div\\(stack\\[-1\\],\\s*num\\)',
          'stack\\.get\\(stack\\.size\\(\\) - 1\\)\\s*/\\s*num',
        ],
      },
    ],
    DONE: ['return\\s+res\\b', 'return\\s+sum\\(stack\\)'],
    SKIP: ['s\\[i\\]\\s*==\\s*[\\"\'] [\\"\']', "s\\.charAt\\(i\\)\\s*==\\s*' '"],
  },
  'prep-math-maximum-swap': {
    INIT: ['s\\s*:=\\s*\\[\\]byte', 's\\s*=\\s*list\\(', 'char\\[\\]\\s*s\\s*='],
    LAST: ['last\\[.*\\]\\s*=\\s*i\\b'],
    SCAN: [
      'for\\s+d\\s*:=\\s*9',
      'for\\s+d\\s+in\\s+range\\(9,',
      'for\\s*\\(\\s*int\\s+d\\s*=\\s*9',
    ],
    TRY: ['last\\[d\\]\\s*>\\s*i\\b'],
    SWAP: [
      's\\[i\\],\\s*s\\[last\\[d\\]\\]\\s*=\\s*s\\[last\\[d\\]\\],\\s*s\\[i\\]',
      's\\[i\\]\\s*=\\s*s\\[last\\[d\\]\\];',
    ],
    DONE: ['return\\s+num\\b'],
  },
  'prep-math-square-root': {
    INIT: ['x\\s*<\\s*2'],
    RANGE: ['lo\\s*,\\s*hi\\s*:?=\\s*1', 'lo\\s*=\\s*1\\s*,\\s*hi\\s*='],
    MID: ['mid\\s*:?=\\s*lo\\s*\\+\\s*\\(hi\\s*-\\s*lo\\)'],
    FIT: ['ans\\s*=\\s*mid\\b'],
    SHRINK: ['hi\\s*=\\s*mid\\s*-\\s*1\\b'],
    DONE: ['return\\s+ans\\b'],
    BASE: ['^\\s*return\\s+x\\b'],
  },
  'prep-matrices-battleships-in-a-board': {
    INIT: ['cnt\\s*:?=\\s*0\\b'],
    CORNER: ['cnt\\+\\+', 'cnt\\s*\\+=\\s*1'],
    WATER: ["board\\[i\\]\\[j\\]\\s*==\\s*'X'"],
    BODY: ["board\\[i\\]\\[j\\]\\s*==\\s*'X'"],
    DONE: ['return\\s+cnt\\b'],
  },
  'prep-matrices-diagonal-traverse': {
    INIT: ['r,\\s*c,\\s*d\\s*:?=\\s*0,\\s*0,\\s*1', 'r\\s*=\\s*0,\\s*c\\s*=\\s*0,\\s*d\\s*=\\s*1'],
    VISIT: ['res\\[i\\]\\s*=\\s*mat\\[r\\]\\[c\\]'],
    TURN: [
      { when: 'top row', then: ['r\\s*==\\s*0'] },
      { when: 'first column', then: ['c\\s*==\\s*0'] },
      { when: 'last column', then: ['c\\s*==\\s*n\\s*-\\s*1'] },
      { when: 'last row', then: ['r\\s*==\\s*m\\s*-\\s*1'] },
    ],
    STEP: [
      { when: 'down-left', then: ['c--', 'c\\s*-=\\s*1'] },
      { when: 'up-right', then: ['r--', 'r\\s*-=\\s*1'] },
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-matrices-find-path-between-cells': {
    INIT: [
      'visited\\s*:=\\s*make\\(',
      'visited\\s*=\\s*\\[\\[False',
      'visited\\s*=\\s*new\\s+boolean',
    ],
    PUSH: ['path\\s*=\\s*append\\(path', 'path\\.append\\(', 'path\\.add\\('],
    VISIT: ['visited\\[i\\]\\[j\\]\\s*=\\s*[Tt]rue'],
    TRY: ['dfs\\(.*i\\s*\\+\\s*d'],
    BLOCKED: ['return\\s+[Ff]alse\\b'],
    FOUND: ['return\\s+[Tt]rue\\b'],
    POP: ['path\\s*=\\s*path\\[:len\\(path\\)', 'path\\.pop\\(\\)', 'path\\.remove\\('],
    NONE: ['return\\s+(nil|None|null)\\b'],
  },
  'prep-stacks-queues-find-max-in-sliding-window': {
    INIT: ['var\\s+dq\\s*\\[\\]int', '\\bdq\\b.*=\\s*deque\\(\\)', 'Deque<Integer>\\s*dq\\s*='],
    SCAN: [
      'for\\s+i,\\s*x\\s*:=\\s*range\\s+nums',
      'for\\s+i,\\s*x\\s+in\\s+enumerate\\(nums\\)',
      'for\\s*\\(int\\s+i\\s*=\\s*0;\\s*i\\s*<\\s*nums\\.length',
    ],
    PUSH: ['append\\(dq,\\s*i\\)', 'dq\\.append\\(i\\)', 'dq\\.addLast\\(i\\)'],
    POP_TAIL: ['dq\\s*=\\s*dq\\[:len\\(dq\\)-1\\]', 'dq\\.pop\\(\\)', 'dq\\.pollLast\\(\\)'],
    RECORD: [
      'append\\(res,\\s*nums\\[dq\\[0\\]\\]\\)',
      'res\\.append\\(nums\\[dq\\[0\\]\\]\\)',
      'res\\.add\\(nums\\[dq\\.peekFirst\\(\\)\\]\\)',
    ],
    DONE: ['return\\s+res\\b', 'return\\s+out\\b'],
    DROP_FRONT: ['dq\\s*=\\s*dq\\[1:\\]', 'dq\\.popleft\\(\\)', 'dq\\.pollFirst\\(\\)'],
  },
  'prep-stacks-queues-implement-stack-with-min': {
    INIT: ['top\\s*\\*minStackNode', 'self\\.top\\s*=\\s*None', 'Node\\s+top;'],
    PUSH: [
      's\\.top\\s*=\\s*&minStackNode\\{',
      'self\\.top\\s*=\\s*MinStack\\._Node\\(',
      'top\\s*=\\s*new\\s+Node\\(val',
    ],
    MIN: ['return\\s+s\\.top\\.min', 'return\\s+self\\.top\\.min', 'return\\s+top\\.min'],
    POP: [
      's\\.top\\s*=\\s*s\\.top\\.next',
      'self\\.top\\s*=\\s*self\\.top\\.next',
      'top\\s*=\\s*top\\.next',
    ],
    DONE: ['return\\s+s\\.top\\.min', 'return\\s+self\\.top\\.min', 'return\\s+top\\.min'],
  },
  'prep-strings-text-justification': {
    INIT: ['^\\ti := 0$', '^ {4}i = 0$', 'int i = 0;'],
    START: [
      'lineLen\\s*:=\\s*len\\(words\\[i\\]\\)',
      'line_len\\s*=\\s*len\\(bwords\\[i\\]\\)',
      'int\\s+lineLen\\s*=\\s*bwords\\[i\\]\\.length',
    ],
    PACK: [
      'lineLen\\s*\\+=\\s*1\\s*\\+\\s*len\\(words\\[j\\]\\)',
      'line_len\\s*\\+=\\s*1\\s*\\+\\s*len\\(bwords\\[j\\]\\)',
      'lineLen\\s*\\+=\\s*1\\s*\\+\\s*bwords\\[j\\]\\.length',
    ],
    STOP: [
      'j\\s*==\\s*len\\(words\\)\\s*\\|\\|\\s*numWords\\s*==\\s*1',
      'j\\s*==\\s*n\\s+or\\s+num_words\\s*==\\s*1',
      'j\\s*==\\s*n\\s*\\|\\|\\s*numWords\\s*==\\s*1',
    ],
    EMIT: [
      'res\\s*=\\s*append\\(res,\\s*sb\\.String\\(\\)\\)',
      'res\\.append\\(bytes\\(sb\\)\\)',
      'res\\.add\\(sb\\.toByteArray\\(\\)\\)',
    ],
    DONE: ['return res\\b', 'return\\s*\\[line\\.decode', 'return out;'],
  },
  'prep-trees-is-balanced': {
    INIT: ['check\\s*=\\s*func\\(', 'def\\s+check\\(', 'private\\s+int\\s+check\\('],
    ENTER: ['check\\(node\\.Left\\)', 'check\\(node\\.left\\)'],
    LEFT: ['check\\(node\\.Right\\)', 'check\\(node\\.right\\)'],
    RIGHT: [
      'l\\s*-\\s*r\\s*>\\s*1\\s*\\|\\|\\s*r\\s*-\\s*l\\s*>\\s*1',
      'l\\s*-\\s*r\\s*>\\s*1\\s*or\\s*r\\s*-\\s*l\\s*>\\s*1',
    ],
    HEIGHT: ['l\\s*>\\s*r'],
    DONE: ['check\\(root\\)\\s*!=\\s*-1'],
    IMBALANCE: [
      'l\\s*-\\s*r\\s*>\\s*1\\s*\\|\\|\\s*r\\s*-\\s*l\\s*>\\s*1',
      'l\\s*-\\s*r\\s*>\\s*1\\s*or\\s*r\\s*-\\s*l\\s*>\\s*1',
    ],
  },
  'prep-trees-level-order': {
    INIT: [
      'q\\s*:=\\s*\\[\\]\\*TreeNode\\{root\\}',
      'q\\s*=\\s*deque\\(\\[root\\]\\)',
      'q\\.addLast\\(root\\)',
    ],
    LEVEL: ['sz\\s*:?=\\s*(len\\(q\\)|q\\.size\\(\\))'],
    POP: ['level\\[i\\]\\s*=\\s*node\\.[Vv]al', 'level\\.set\\(i,\\s*node\\.val\\)'],
    PUSH: [
      {
        when: 'left child',
        then: [
          'q\\s*=\\s*append\\(q,\\s*node\\.Left\\)',
          'q\\.append\\(node\\.left\\)',
          'q\\.addLast\\(node\\.left\\)',
        ],
      },
      {
        when: 'right child',
        then: [
          'q\\s*=\\s*append\\(q,\\s*node\\.Right\\)',
          'q\\.append\\(node\\.right\\)',
          'q\\.addLast\\(node\\.right\\)',
        ],
      },
    ],
    FLUSH: [
      'out\\s*=\\s*append\\(out,\\s*level\\)',
      'out\\.append\\(level\\)',
      'out\\.add\\(level\\)',
    ],
    DONE: ['return\\s+out\\b'],
  },
  'prep-tries-longest-repeated-substring': {
    INIT: ['\\bsuffixes\\s*(:=|=)'],
    SUFFIXES: ['suffixes\\[i\\]\\s*=', 'text\\[index:\\]'],
    SORT: ['sort\\.Strings\\(suffixes\\)', '\\bsorted\\(', 'Arrays\\.sort\\(suffixes\\)'],
    BEST: [
      'longest\\s*=\\s*common',
      'best\\s*=\\s*first\\[:length\\]',
      'best\\s*=\\s*suffixes\\[i\\]\\.substring\\(0,\\s*length\\)',
    ],
    COMPARE: [
      'len\\(common\\)\\s*>\\s*len\\(longest\\)',
      'length\\s*>\\s*len\\(best\\)',
      'length\\s*>\\s*best\\.length\\(\\)',
    ],
    DONE: ['return\\s+longest\\b', 'return\\s+best\\b'],
  },
  'prep-arrays-next-permutation--sort-suffix-after-pivot': {
    INIT: ['pivot\\s*:?=\\s*(?:len\\(nums\\)|nums\\.length)\\s*-\\s*2'],
    SCAN_PIVOT: ['nums\\[pivot\\]\\s*>=\\s*nums\\[pivot\\s*\\+\\s*1\\]'],
    PIVOT: ['nums\\[pivot\\]\\s*>=\\s*nums\\[pivot\\s*\\+\\s*1\\]'],
    NO_PIVOT: ['if\\s*\\(?\\s*pivot\\s*>=\\s*0'],
    SUCC_START: ['successor\\s*:?=\\s*(?:len\\(nums\\)|nums\\.length)\\s*-\\s*1'],
    SCAN_SUCC: ['nums\\[successor\\]\\s*<=\\s*nums\\[pivot\\]'],
    SUCC_FOUND: ['nums\\[successor\\]\\s*<=\\s*nums\\[pivot\\]'],
    SWAP: [
      'nums\\[pivot\\],\\s*nums\\[successor\\]\\s*=',
      'int\\s+temporary\\s*=\\s*nums\\[pivot\\]',
    ],
    DONE: ['sort\\.Ints\\(', '=\\s*sorted\\(', 'Arrays\\.sort\\('],
  },
  'prep-arrays-trap-rain-water--monotonic-stack-basins': {
    INIT: [
      'stack\\s*:=\\s*\\[\\]int\\{\\}',
      'stack:\\s*List\\[int\\]\\s*=\\s*\\[\\]',
      'Deque<Integer>\\s+stack\\s*=',
    ],
    VISIT: [
      'for\\s+len\\(stack\\)\\s*>\\s*0\\s*&&',
      'while\\s+stack\\s+and\\s+',
      'while\\s*\\(\\s*!stack\\.isEmpty\\(\\)',
    ],
    POP: ['\\bbasin\\s*:?=\\s*stack'],
    NOWALL: ['^\\s*break;?\\s*$'],
    FILL: ['water\\s*\\+=\\s*'],
    PUSH: [
      'stack\\s*=\\s*append\\(stack,\\s*index\\)',
      'stack\\.append\\(index\\)',
      'stack\\.addLast\\(index\\)',
    ],
    DONE: ['return\\s+water\\b'],
  },
  'heap-sort--auxiliary-min-heap-extraction': {
    INIT: [
      'heap := append\\(\\[\\]int\\(nil\\), nums',
      'heap = list\\(nums\\)',
      'PriorityQueue<Integer> heap = new',
    ],
    HEAPIFY: [
      'siftMinDown\\(heap, parent\\)',
      'heapq\\.heapify\\(heap\\)',
      'heap\\.add\\(value\\)',
    ],
    B_CMP: [
      { when: 'left child', then: ['if left < len\\(heap\\)'] },
      { when: 'right child', then: ['if right < len\\(heap\\)'] },
      'heapq\\.heapify\\(heap\\)',
      'heap\\.add\\(value\\)',
    ],
    B_SWAP: [
      'heap\\[root\\], heap\\[smallest\\] =',
      'heapq\\.heapify\\(heap\\)',
      'heap\\.add\\(value\\)',
    ],
    READY: [
      'for index := range nums',
      'for index in range\\(len\\(nums\\)\\)',
      'for \\(int index = 0; index < nums\\.length',
    ],
    TAKE: [
      'nums\\[index\\] = heap\\[0\\]',
      'nums\\[index\\] = heapq\\.heappop',
      'nums\\[index\\] = heap\\.remove',
    ],
    REFILL: [
      'heap\\[0\\] = heap\\[last\\]',
      'nums\\[index\\] = heapq\\.heappop',
      'nums\\[index\\] = heap\\.remove',
    ],
    E_CMP: [
      { when: 'left child', then: ['if left < len\\(heap\\)'] },
      { when: 'right child', then: ['if right < len\\(heap\\)'] },
      'nums\\[index\\] = heapq\\.heappop',
      'nums\\[index\\] = heap\\.remove',
    ],
    E_SWAP: [
      'heap\\[root\\], heap\\[smallest\\] =',
      'nums\\[index\\] = heapq\\.heappop',
      'nums\\[index\\] = heap\\.remove',
    ],
    DONE: [
      'for index := range nums',
      'for index in range\\(len\\(nums\\)\\)',
      'for \\(int index = 0; index < nums\\.length',
    ],
  },
  'imp-73-maximum-number-of-points-with-cost--quadratic-transition-dynamic-programming': {
    INIT: [
      '^\\s*dp\\s*:=\\s*make\\(',
      '^\\s*dp\\s*=\\s*list\\(points\\[0\\]\\)',
      '^\\s*long\\[\\]\\s+dp\\s*=\\s*new',
    ],
    BASE: [
      '^\\s*dp\\[column\\]\\s*=\\s*(?:int64\\()?points\\[0\\]\\[column\\]',
      '^\\s*dp\\s*=\\s*list\\(points\\[0\\]\\)',
    ],
    START: [
      '^\\s*(?:long\\s+)?best\\s*:?=\\s*dp\\[0\\]\\s*-',
      '^\\s*best\\s*=\\s*max\\(score\\s*-\\s*abs',
    ],
    TRY: [
      {
        when: 'the new best',
        then: [
          '^\\s*best\\s*=\\s*candidate\\b',
          'best\\s*=\\s*Math\\.max\\(best,\\s*candidate\\)',
          '^\\s*best\\s*=\\s*max\\(score\\s*-\\s*abs',
        ],
      },
      '\\bcandidate\\s*:?=\\s*dp\\[previous\\]',
      '^\\s*best\\s*=\\s*max\\(score\\s*-\\s*abs',
    ],
    STORE: ['^\\s*next(?:_scores)?\\[column\\]\\s*='],
    SWAP: ['^\\s*dp\\s*=\\s*next(?:_scores)?\\s*;?\\s*$'],
    DONE: ['^\\s*return\\s+best\\b', '^\\s*return\\s+max\\(dp\\)'],
  },
  'imp-81-range-sum-query-2d-immutable--row-prefix-sums': {
    INIT: [
      '^\\s*prefix\\s*:=\\s*make\\(',
      '^\\s*prefix\\s*=\\s*\\[\\]\\s*$',
      'int\\[\\]\\[\\]\\s+prefix\\s*=\\s*new\\s+int\\[matrix\\.length\\]',
    ],
    ROW: ['^\\s*prefix\\[row\\]\\s*=\\s*(?:make|new)\\b', '^\\s*row\\s*=\\s*\\[0\\]'],
    FILL: ['^\\s*prefix\\[row\\]\\[column\\s*\\+\\s*1\\]\\s*=', '^\\s*row\\.append\\(row\\[-1\\]'],
    BUILT: ['^\\s*return\\s+prefix\\s*;?\\s*$'],
    QSTART: ['^\\s*(?:int\\s+)?sum\\s*:?=\\s*0\\b', '^\\s*return\\s+sum\\(prefix\\[row\\]'],
    QROW: ['^\\s*sum\\s*\\+=\\s*prefix\\[row\\]', '^\\s*return\\s+sum\\(prefix\\[row\\]'],
    DONE: ['^\\s*return\\s+sum\\s*;?\\s*$', '^\\s*return\\s+range_sum_query_in_matrix\\(prefix'],
  },
};
