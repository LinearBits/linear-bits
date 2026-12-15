/**
 * Code-focus patterns for the prep-tier problem library, shard 03 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-2-alien-dictionary': {
    INIT: ['^\\s*for\\b.*(?:len\\(words\\)\\s*-\\s*1|words\\.length\\s*-\\s*1)'],
    SEED: [
      {
        when: 'No letter has in-degree 0',
        then: ['\\bin_?[dD]eg\\[ch\\]\\s*==\\s*0\\b', '\\be\\.getValue\\(\\)\\s*==\\s*0\\b'],
      },
      '\\bq\\s*=\\s*append\\(q,\\s*ch\\)|\\bq\\s*=\\s*deque\\(|\\bq\\.add\\(e\\.getKey\\(\\)\\)',
    ],
    PLACE: ['\\bres\\s*=\\s*append\\(res,\\s*ch\\)|\\bres\\.append\\(ch\\)'],
    RELAX: ['\\bq\\s*=\\s*append\\(q,\\s*nb\\)|\\bq\\.(?:append|add)\\(nb\\)'],
    DONE: [
      {
        when: 'proper prefix',
        then: [
          [
            'len\\(w1\\)\\s*>\\s*len\\(w2\\)|w1\\.length\\(\\)\\s*>\\s*w2\\.length\\(\\)',
            'return\\s+\\"\\"',
          ],
        ],
      },
      {
        when: 'cycle',
        then: [['len\\(res\\)\\s*!=|res\\.length\\(\\)\\s*!=', 'return\\s+\\"\\"']],
      },
      'return\\s+(?:string\\(res\\)|\\"\\"\\.join\\(res\\)|res\\.toString\\(\\))',
    ],
  },
  'imp-3-remove-invalid-parentheses': {
    INIT: ['\\bq\\s*:?=\\s*(?:\\[\\]string\\{s\\}|deque\\(\\[s\\]\\))', '\\bq\\.add\\(s\\)'],
    LEVEL: ['\\bsz\\s*:?=\\s*(?:len\\(q\\)|q\\.size\\(\\))'],
    EXPAND: ['\\b(?:next|nxt)\\s*:?=\\s*cur\\b'],
    FOUND: ['\\bfound\\s*=\\s*(?:true|True)\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-31-expression-add-operators': {
    INIT: ['(?:btAddOperators|_bt_add_operators|\\bbt)\\(num,\\s*target,\\s*0,\\s*""'],
    START: ['\\(num,\\s*target,\\s*i\\s*\\+\\s*1,\\s*sub,\\s*val,\\s*val,'],
    PLUS: ['path\\s*\\+\\s*"\\+"\\s*\\+\\s*sub'],
    MINUS: ['path\\s*\\+\\s*"-"\\s*\\+\\s*sub'],
    TIMES: ['path\\s*\\+\\s*"\\*"\\s*\\+\\s*sub'],
    RECORD: [
      '\\*res\\s*=\\s*append\\(\\*res,\\s*path\\)|res\\.append\\(path\\)|res\\.add\\(path\\)',
    ],
    REJECT: ['if\\s*\\(?\\s*eval_?\\s*==\\s*target'],
    DONE: ['return\\s+res\\b'],
    STOP: ['if\\s*\\(?\\s*i\\s*>\\s*idx\\s*(?:&&|and)\\s*num'],
  },
  'imp-42-cartesian-product-of-multiple-arrays': {
    INIT: [
      '^\\s*res\\s*:?=\\s*make\\(',
      '^\\s*res\\s*:\\s*List\\b.*=\\s*\\[\\]',
      '\\bres\\s*=\\s*new\\s+ArrayList\\b',
    ],
    CHOOSE: ['^\\s*next\\.add\\(s\\)', '(?:btPermLists|_bt_perm_lists)\\(lists\\[1:\\]'],
    RECORD: ['\\*res\\s*=\\s*append\\(\\*res|\\bres\\.append\\(|\\bres\\.add\\('],
    BACKTRACK: ['^\\s*for\\b.*\\blists(?:\\[0\\]|\\.get\\(0\\))'],
    DONE: ['^\\s*return\\s+res\\b'],
    SKIP: [
      '^\\s*if\\s+seen\\[key\\]|^\\s*if\\s+key\\s+in\\s+seen\\b|^\\s*if\\s*\\(\\s*!seen\\.add\\(',
    ],
  },
  'imp-59-coin-change': {
    INIT: ['^\\s*dp\\s*:=\\s*make\\(', '^\\s*dp\\s*=\\s*\\[0\\]', '^\\s*int\\[\\]\\s+dp\\s*='],
    BASE: ['^\\s*dp\\[i\\]\\s*=\\s*(?:inf|INF)\\b'],
    FILL: ['^\\s*dp\\[a\\]\\s*=\\s*dp\\[a\\s*-\\s*c\\]\\s*\\+\\s*1\\b'],
    UNREACHABLE: ['^\\s*if\\s*\\(?\\s*c\\s*<=\\s*a\\b'],
    DONE: [{ when: 'return -1', then: ['^\\s*return\\s+-1\\b'] }, '^\\s*return\\s+dp\\[amount\\]'],
  },
  'imp-66-longest-increasing-subsequence': {
    INIT: ['^\\s*(?:long\\[\\]\\s+)?tails\\s*:?=\\s*(?:\\[\\]|new\\b)'],
    PROBE: [
      { when: 'low = mid \\+ 1', then: ['^\\s*low\\s*=\\s*mid\\s*\\+\\s*1'] },
      '^\\s*high\\s*=\\s*mid;?\\s*$',
    ],
    APPEND: [
      'tails\\s*=\\s*append\\(tails,\\s*x\\)',
      'tails\\.append\\(x\\)',
      'tails\\[size\\]\\s*=\\s*x',
    ],
    REPLACE: ['^\\s*tails\\[low\\]\\s*=\\s*x'],
    DONE: ['^\\s*return\\s+(?:len\\(tails\\)|size\\b)'],
  },
  'prep-design-my-calendar-i': {
    INIT: [
      'return\\s+MyCalendar\\{\\}',
      'self\\.events:\\s*list\\[tuple\\[int,\\s*int\\]\\]\\s*=\\s*\\[\\]',
      'List<int\\[\\]>\\s*events\\s*=\\s*new ArrayList',
    ],
    BOOK: [
      'c\\.events\\s*=\\s*append\\(c\\.events,\\s*\\[2\\]int\\{start,\\s*end\\}\\)',
      'self\\.events\\.append\\(\\(start,\\s*end\\)\\)',
      'events\\.add\\(new int\\[\\]\\{start,\\s*end\\}\\)',
    ],
    REJECT: ['return\\s+false\\b', 'return\\s+False\\b', 'return\\s+false;'],
    DONE: [
      'type\\s+MyCalendar\\s+struct\\{\\s*events\\s+\\[\\]\\[2\\]int\\s*\\}',
      '^class\\s+MyCalendar:',
      'class\\s+MyCalendar\\s*\\{',
    ],
  },
  'prep-design-random-pick-with-weight': {
    INIT: [
      'p\\s*:=\\s*make\\(\\[\\]int',
      'self\\.prefix\\s*=\\s*\\[\\]',
      'prefix\\s*=\\s*weights\\.clone\\(\\)',
    ],
    PICK: ['return\\s+sort\\.SearchInts', 'return\\s+bisect\\.bisect_left', 'return\\s+low\\b'],
    DONE: [
      'type\\s+Solution\\s+struct\\{\\s*prefix\\s+\\[\\]int\\s*\\}',
      '^class\\s+Solution:',
      'class\\s+Solution\\s*\\{',
    ],
  },
  'prep-math-convert-integer-to-roman-numeral': {
    INIT: ['var\\s+out\\s+strings\\.Builder', 'out\\s*=\\s*\\[\\]', 'StringBuilder\\s+out'],
    CONSIDER: ['num\\s*>=\\s*v\\b', 'num\\s*>=\\s*values\\[i\\]'],
    EMIT: ['out\\.WriteString\\(', 'out\\.append\\('],
    SKIP: ['range\\s+values\\b', 'enumerate\\(values\\)', 'i\\s*<\\s*values\\.length'],
    DRAINED: ['out\\.String\\(\\)', 'join\\(out\\)', 'out\\.toString\\(\\)'],
  },
  'prep-math-hamming-distance': {
    INIT: ['x\\s*\\^\\s*y\\b'],
    XOR: ['x\\s*\\^\\s*y\\b'],
    SAME: ['x\\s*\\^\\s*y\\b'],
    DIFF: ['x\\s*\\^\\s*y\\b'],
    POP: ['xor\\s*&=\\s*xor\\s*-\\s*1'],
    DONE: ['return\\s+count'],
  },
  'prep-math-is-palindromic-number': {
    INIT: ['rev\\s*:?=\\s*0\\b'],
    PEEL: ['rev\\s*=\\s*rev\\s*\\*\\s*10\\s*\\+\\s*n\\s*%\\s*10'],
    COMPARE: ['n\\s*==\\s*rev'],
    GUARD: ['if\\s*\\(?\\s*n\\s*<\\s*0\\b'],
  },
  'prep-math-log-two': {
    INIT: ['bits\\s*:?=\\s*0\\b'],
    SHIFT: ['n\\s*>>=\\s*1'],
    DONE: ['return\\s+bits\\b'],
    INVALID: ['^\\s*return\\s+-1\\b'],
  },
  'prep-math-multiply-string-numbers': {
    INIT: [
      'result\\s*:=\\s*make\\(',
      'result\\s*=\\s*\\[0\\]\\s*\\*',
      'result\\s*=\\s*new\\s+long\\[',
    ],
    MUL: ['mul\\s*:=\\s*int\\(', 'mul\\s*=\\s*\\(b1\\[i\\]', 'long\\s+mul\\s*=\\s*\\(long\\)'],
    CARRY: ['result\\[i\\s*\\+\\s*j\\]\\s*\\+='],
    STRIP: ['start\\s*\\+\\+', 'start\\s*\\+=\\s*1'],
    DONE: ['return\\s+out\\.', 'join\\(out\\)'],
    ZERO: ['return\\s+\\"0\\"'],
  },
  'prep-math-random-number-not-in-array': {
    INIT: [
      'blockedSet\\s*:=\\s*make\\(map\\[int\\]bool',
      'blocked_set\\s*=\\s*\\{',
      'blockedSet\\s*=\\s*new\\s+HashSet',
    ],
    COUNT: ['available\\s*:?=\\s*max(?:Val|_val)\\s*\\+\\s*1\\s*-'],
    DRAW: ['k\\s*:?=\\s*rng\\.[Ii]ntn\\(available\\)'],
    STEP: [['randomNumberNotInArray\\(|random_number_not_in_array\\(', '\\bk\\s*(?:--|-=\\s*1)']],
    SKIP: [
      'if\\s+blockedSet\\[v\\]',
      'if\\s+v\\s+in\\s+blocked_set:',
      'if\\s*\\(blockedSet\\.contains\\(v\\)\\)',
    ],
    HIT: [['randomNumberNotInArray\\(|random_number_not_in_array\\(', 'return\\s+v\\s*;?\\s*$']],
    EMPTY: ['if\\s*\\(?\\s*available\\s*<=\\s*0\\b'],
  },
  'prep-matrices-longest-line-of-consecutive-one-in-matrix': {
    INIT: [
      'dp\\s*:=\\s*make\\(',
      'dp\\s*=\\s*\\[\\[0,\\s*0,\\s*0,\\s*0\\]',
      'dp\\s*=\\s*new\\s+int',
    ],
    ZERO: ['mat\\[i\\]\\[j\\]\\s*==\\s*1'],
    GROW: ['res\\s*=\\s*nd\\[j\\]\\[d\\]'],
    CELL: ['nd\\[j\\]\\[d\\]\\s*>\\s*res'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-prefix-sum-subarray-sum-equals-k': {
    INIT: [
      'prefixMap\\s*:=\\s*map\\[int\\]int\\{0:\\s*1\\}',
      'prefix_map\\s*=\\s*\\{0:\\s*1\\}',
      'prefixMap\\.put\\(0L,\\s*1L\\)',
    ],
    SCAN: ['sum\\s*\\+=\\s*num\\b', 'total\\s*\\+=\\s*num\\b'],
    MISS: [
      'prefixMap\\[sum\\s*-\\s*k\\]',
      '\\(total\\s*-\\s*k\\)\\s*in\\s*prefix_map',
      'prefixMap\\.get\\(sum\\s*-\\s*k\\)',
    ],
    STORE: [
      'prefixMap\\[sum\\]\\+\\+',
      'prefix_map\\.get\\(total,\\s*0\\)',
      'prefixMap\\.merge\\(sum,\\s*1L,\\s*Long::sum\\)',
    ],
    MATCH: ['cnt\\s*\\+=\\s*c\\b', 'cnt\\s*\\+=\\s*prefix_map\\[total\\s*-\\s*k\\]'],
    DONE: ['return\\s+cnt\\b'],
  },
  'prep-stacks-queues-find-moving-average-in-sliding': {
    INIT: [
      'dq\\s+\\[\\]int',
      'self\\.dq\\s*=\\s*deque\\(\\)',
      'this\\.dq\\s*=\\s*new\\s+ArrayDeque',
    ],
    ADD: ['append\\(m\\.dq,\\s*val\\)', 'self\\.dq\\.append\\(val\\)', 'dq\\.addLast\\(val\\)'],
    AVG: ['return\\s+m\\.sum\\s*/', 'return\\s+self\\.sum\\s*/', 'return\\s+sum\\s*/'],
    EVICT: ['m\\.sum\\s*-=', 'self\\.sum\\s*-=', '\\bsum\\s*-='],
    DONE: ['return\\s+m\\.sum\\s*/', 'return\\s+self\\.sum\\s*/', 'return\\s+sum\\s*/'],
  },
  'prep-trees-binary-search-tree-iterator': {
    INIT: [
      'BSTIterator\\{\\}',
      'self\\.stack.*=\\s*\\[\\]',
      'Deque<TreeNode>\\s*stack\\s*=\\s*new\\s*ArrayDeque',
    ],
    PUSH: [
      'it\\.stack\\s*=\\s*append\\(it\\.stack,\\s*node\\)',
      'self\\.stack\\.append\\(node\\)',
      'stack\\.push\\(node\\)',
    ],
    SPINE_DONE: [
      'for\\s+node\\s*!=\\s*nil',
      'while\\s+node\\s+is\\s+not\\s+None',
      'while\\s*\\(node\\s*!=\\s*null\\)',
    ],
    HASNEXT: ['return\\s+len\\(.*stack\\)\\s*>\\s*0', 'return\\s*!\\s*stack\\.isEmpty\\(\\)'],
    NEXT: [
      'top\\s*:=\\s*it\\.stack\\[len\\(it\\.stack\\)-1\\]',
      'top\\s*=\\s*self\\.stack\\.pop\\(\\)',
      'TreeNode\\s*top\\s*=\\s*stack\\.pop\\(\\)',
    ],
    PUSH_NONE: [
      'for\\s+node\\s*!=\\s*nil',
      'while\\s+node\\s+is\\s+not\\s+None',
      'while\\s*\\(node\\s*!=\\s*null\\)',
    ],
    FINISHED: ['return\\s+len\\(.*stack\\)\\s*>\\s*0', 'return\\s*!\\s*stack\\.isEmpty\\(\\)'],
  },
  'prep-trees-binary-tree-zigzag-level-order-traversal': {
    INIT: [
      'q\\s*:=\\s*\\[\\]\\*TreeNode\\{root\\}',
      'q\\s*=\\s*deque\\(\\[root\\]\\)',
      'q\\.add\\(root\\)',
    ],
    LEVEL: ['sz\\s*:?=\\s*len\\(q\\)', 'sz\\s*=\\s*q\\.size\\(\\)'],
    PLACE: ['level\\[idx\\]\\s*=\\s*node\\.[Vv]al'],
    COMMIT: [
      'res\\s*=\\s*append\\(res,\\s*level\\)',
      'res\\.append\\(level\\)',
      'res\\.add\\(Arrays\\.asList\\(level\\)\\)',
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-trees-convert-sorted-linked-list-to-bst': {
    INIT: ['\\bn\\s*(:=|=)\\s*0\\b'],
    RANGE: ['\\bm\\s*(:=|=)\\s*\\(l\\s*\\+\\s*r\\)'],
    GO_LEFT: ['\\bleft\\s*(:=|=)\\s*build\\(l\\b'],
    TAKE: [
      'TreeNode\\{Val:\\s*cur\\.Val\\}',
      'TreeNode\\(state\\[',
      'new\\s+TreeNode\\(cur\\.val\\)',
    ],
    ADVANCE: [
      'cur\\s*=\\s*cur\\.Next\\b',
      'state\\["cur"\\]\\s*=\\s*state\\["cur"\\]\\.next',
      'cur\\s*=\\s*cur\\.next\\b',
    ],
    RETURN: ['return\\s+node\\b'],
    GO_RIGHT: ['node\\.[Rr]ight\\s*=\\s*build\\(m'],
    DONE: ['return\\s+build\\(0'],
  },
  'prep-trees-count-good-nodes-in-binary-tree': {
    INIT: ['dfs\\s*=\\s*func\\(node', 'def\\s+dfs\\(', 'int\\s+dfs\\(TreeNode'],
    GOOD: ['cnt\\s*=\\s*1\\b'],
    SKIP: ['if\\s*\\(?\\s*node\\.[Vv]al\\s*>=\\s*maxVal\\b'],
    RETURN: ['return\\s+cnt\\s*\\+\\s*dfs\\('],
    DONE: ['dfs\\(root,\\s*root\\.[Vv]al\\)'],
  },
  'prep-trees-find-distance-of-two-nodes': {
    INIT: ['lca\\s*(:=|=)\\s*findLCA\\('],
    LCA: [
      { when: 'reports itself upward', then: ['return\\s+root\\b'] },
      {
        when: 'Only one side found',
        then: ['l\\s*!=\\s*nil\\s*\\{', 'l\\s+is\\s+not\\s+None\\s*:', 'l\\s*!=\\s*null\\)'],
      },
      {
        when: 'is where they split',
        then: [
          'l\\s*!=\\s*nil\\s*&&\\s*r\\s*!=\\s*nil',
          'l\\s+is\\s+not\\s+None\\s+and\\s+r\\s+is\\s+not\\s+None',
          'l\\s*!=\\s*null\\s*&&\\s*r\\s*!=\\s*null',
        ],
      },
      {
        when: 'If it equals a target',
        then: [
          'root\\s*==\\s*nil\\s*\\|\\|\\s*root\\s*==\\s*p',
          'root\\s+is\\s+None\\s+or\\s+root\\s+is\\s+p',
          'root\\s*==\\s*null\\s*\\|\\|\\s*root\\s*==\\s*p',
        ],
      },
    ],
    DEPTH_P: [
      { when: 'counting one hop per edge', then: ['depth\\(lca,\\s*p\\)'] },
      { when: 'currently standing on', then: ['root\\s*(==|is)\\s*target'] },
      { when: 'edges? below the LCA', then: ['return\\s+d\\s*\\+\\s*1\\b'] },
    ],
    DEPTH_Q: [
      { when: 'the other node', then: ['depth\\(lca,\\s*q\\)'] },
      { when: 'currently standing on', then: ['root\\s*(==|is)\\s*target'] },
      { when: 'edges? below the LCA', then: ['return\\s+d\\s*\\+\\s*1\\b'] },
    ],
    DONE: ['return\\s+depth\\(lca,\\s*p\\)\\s*\\+\\s*depth\\(lca,\\s*q\\)'],
  },
  'prep-trees-is-symmetric': {
    INIT: ['mirror\\(root,\\s*root\\)'],
    MATCH: ['mirror\\(a\\.[Ll]eft,\\s*b\\.[Rr]ight\\)'],
    BOTH_NIL: [
      'a\\s*==\\s*(nil|null)\\s*&&\\s*b\\s*==\\s*(nil|null)',
      'a\\s+is\\s+None\\s+and\\s+b\\s+is\\s+None',
    ],
    DONE: ['mirror\\(root,\\s*root\\)'],
    SHAPE: [
      'a\\s*==\\s*(nil|null)\\s*\\|\\|\\s*b\\s*==\\s*(nil|null)\\s*\\|\\|\\s*a\\.[Vv]al\\s*!=\\s*b\\.[Vv]al',
      'a\\s+is\\s+None\\s+or\\s+b\\s+is\\s+None\\s+or\\s+a\\.val\\s*!=\\s*b\\.val',
    ],
    FAIL: ['mirror\\(root,\\s*root\\)'],
  },
  'prep-arrays-find-duplicate-number--hash-set-lookup': {
    INIT: ['seen\\s*:=\\s*make', 'seen\\s*=\\s*set\\(\\)', 'Set<Integer>\\s+seen'],
    ADD: [
      'seen\\[value\\]\\s*=\\s*struct',
      'seen\\.add\\(value\\)\\s*$',
      'if\\s*\\(!seen\\.add\\(value\\)\\)',
    ],
    FOUND: ['return\\s+value\\b'],
    MISS: ['return\\s+0\\b'],
  },
  'prep-arrays-find-intersection-of-two-sorted--frequency-counted-intersection': {
    INIT: [
      'counts\\s*:=\\s*make',
      'counts\\s*=\\s*Counter\\(b\\)',
      'Map<Long,\\s*Integer>\\s+counts',
    ],
    COUNT: [
      'counts\\[value\\]\\+\\+',
      'counts\\s*=\\s*Counter\\(b\\)',
      'counts\\.put\\(value,\\s*counts\\.getOrDefault',
    ],
    OUT: ['intersection\\s*:=\\s*make', 'intersection:\\s*List', 'List<Long>\\s+intersection'],
    SKIP: ['^\\s*continue\\b'],
    TAKE: ['intersection\\s*=\\s*append', 'intersection\\.(?:append|add)\\(value\\)'],
    SPEND: [
      'counts\\[value\\]--',
      'counts\\[value\\]\\s*-=\\s*1',
      'counts\\.put\\(value,\\s*count\\s*-\\s*1\\)',
    ],
    DONE: ['return\\s+intersection\\b', 'return\\s+result\\b'],
  },
  'imp-61-edit-distance--top-down-memoization': {
    INIT: [
      'memo\\s*:=\\s*map\\[',
      '^\\s*memo\\s*=\\s*\\{\\}',
      'return\\s+distance\\(a,\\s*b,\\s*0,\\s*0,\\s*new',
    ],
    BASE: [
      {
        when: 'word1 is used up',
        then: ['^\\s*return\\s+(?:len\\(word2\\)|len\\(b\\)|b\\.length)\\s*-\\s*j\\b'],
      },
      {
        when: 'word2 is used up',
        then: ['^\\s*return\\s+(?:len\\(word1\\)|len\\(a\\)|a\\.length)\\s*-\\s*i\\b'],
      },
    ],
    HIT: [
      '^\\s*return\\s+v\\s*$',
      '^\\s*return\\s+memo\\[key\\]\\s*$',
      '^\\s*return\\s+memo\\[i\\]\\[j\\];',
    ],
    CALL: [
      {
        when: "' == '",
        then: [
          'memo\\[key\\]\\s*=\\s*btEditDistance\\(',
          '^\\s*memo\\[key\\]\\s*=\\s*distance\\(i\\s*\\+\\s*1,\\s*j\\s*\\+\\s*1\\)',
          '^\\s*result\\s*=\\s*distance\\(',
        ],
      },
      {
        when: "' != '",
        then: [
          'memo\\[key\\]\\s*=\\s*1\\s*\\+\\s*min\\(',
          '^\\s*return\\s+1\\s*\\+\\s*min\\(',
          '^\\s*result\\s*=\\s*1\\s*\\+\\s*Math\\.min\\(',
        ],
      },
    ],
    STORE: [
      {
        when: 'letters matched',
        then: [
          'memo\\[key\\]\\s*=\\s*btEditDistance\\(',
          '^\\s*memo\\[key\\]\\s*=\\s*distance\\(i\\s*\\+\\s*1,\\s*j\\s*\\+\\s*1\\)',
          'memo\\[i\\]\\[j\\]\\s*=\\s*result;',
        ],
      },
      {
        when: '1 \\+ min\\(',
        then: [
          'memo\\[key\\]\\s*=\\s*1\\s*\\+\\s*min\\(',
          '^\\s*return\\s+1\\s*\\+\\s*min\\(',
          'memo\\[i\\]\\[j\\]\\s*=\\s*result;',
        ],
      },
    ],
    DONE: [
      'return\\s+btEditDistance\\(word1,\\s*word2,\\s*0,\\s*0',
      '^\\s*return\\s+distance\\(0,\\s*0\\)',
      'return\\s+distance\\(a,\\s*b,\\s*0,\\s*0',
    ],
  },
  'prep-sorting-3sum--pair-complement-hash-set': {
    INIT: ['result\\s*:=\\s*make', 'result\\s*=\\s*\\[\\]', 'List<List<Integer>>\\s+result\\s*='],
    SORTED: ['sort\\.Ints\\(', 'nums\\.sort\\(\\)', 'Arrays\\.sort\\('],
    SKIP_FIRST: [
      'nums\\[first\\]\\s*==\\s*nums\\[first\\s*-\\s*1\\]',
      'value\\s*==\\s*nums\\[first\\s*-\\s*1\\]',
    ],
    FIX_FIRST: [
      'previous\\s*:=\\s*make',
      'previous\\s*=\\s*set\\(\\)',
      'Set<Integer>\\s+previous\\s*=',
    ],
    PROBE: [
      'second\\s*:=\\s*-nums\\[first\\]',
      'second\\s*=\\s*-value\\s*-\\s*nums\\[third\\]',
      'int\\s+second\\s*=\\s*-nums\\[first\\]',
    ],
    FOUND_TRIPLE: [
      'result\\s*=\\s*append\\(result,',
      'result\\.append\\(list\\(triple\\)\\)',
      'result\\.add\\(triple\\)',
    ],
    DUP_TRIPLE: [
      'if\\s+!found\\[triple\\]',
      'if\\s+triple\\s+not\\s+in\\s+found',
      'if\\s*\\(found\\.add\\(triple\\)\\)',
    ],
    STORE_PREV: [
      'previous\\[nums\\[third\\]\\]\\s*=\\s*true',
      'previous\\.add\\(nums\\[third\\]\\)',
    ],
    SORT_RESULT: ['sort\\.Slice\\(result,', 'result\\.sort\\('],
    DONE: ['return\\s+result\\b'],
  },
};
