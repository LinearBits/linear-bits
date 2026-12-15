/**
 * Code-focus patterns for the prep-tier problem library, shard 02 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-0-06-print-all-paths-from-source-to-destination': {
    INIT: [
      '^\\s*path\\s*:=\\s*\\[\\]int\\{src\\}',
      '^\\s*path\\s*(?::[^=]*)?=\\s*\\[src\\]',
      '^\\s*List<Integer>\\s+path\\s*=\\s*new\\b',
    ],
    ENTER: ['^\\s*(?:btPrintPaths|_bt_print_paths)\\(adj,\\s*nb\\b'],
    FOUND: [
      '^\\s*\\*res\\s*=\\s*append\\(\\*res,\\s*cp\\)|^\\s*res\\.append\\(path\\[:\\]\\)|^\\s*res\\.add\\(new ArrayList<>\\(path\\)\\)',
    ],
    BACKTRACK: [
      '^\\s*\\*path\\s*=\\s*\\(\\*path\\)\\[:len\\(\\*path\\)\\s*-\\s*1\\]|^\\s*path\\.pop\\(\\)|^\\s*path\\.remove\\(path\\.size\\(\\)\\s*-\\s*1\\)',
    ],
    DONE: ['^\\s*return\\s+res\\b'],
    SKIP: ['^\\s*if\\s*\\(?\\s*(?:!|not\\s+)visited\\[nb\\]'],
  },
  'imp-0-07-shortest-distance-from-all-buildings': {
    INIT: ['total_?[dD]ist\\s*:?=\\s*(?:make\\(|\\[\\[0\\]|new int)'],
    BUILDING: ['if\\s*\\(?grid\\[r\\]\\[c\\]\\s*==\\s*1\\b'],
    REACH: ['total_?[dD]ist\\[nr\\]\\[nc\\]\\s*\\+=\\s*dist\\b'],
    DONE: [{ when: '=\\s*-1\\b', then: ['return\\s+-1\\b'] }, 'return\\s+res\\b'],
  },
  'imp-9-similar-string-groups': {
    INIT: ['^\\s*parent\\[i\\]\\s*=\\s*i\\b|\\bparent\\s*=\\s*list\\(range\\(n\\)\\)'],
    UNION: ['^\\s*(?:similarGroupsUnion|_similar_groups_union)\\(parent,'],
    SKIP: [
      {
        when: 'scan stops at the third',
        then: [['if\\s*\\(?\\s*diffs\\s*>\\s*2', '^\\s*break;?$']],
      },
      'if\\s*\\(?\\s*diffs\\s*==\\s*0\\s*(?:\\|\\||or)\\s*diffs\\s*==\\s*2',
    ],
    COMPARE: [['if\\s*\\(?\\s*rx\\s*==\\s*ry\\b', '^\\s*return;?$']],
    DONE: ['return\\s+groups\\b'],
  },
  'prep-design-dot-product-of-two-sparse-vectors': {
    INIT: [
      'var\\s+pairs\\s+\\[\\]\\[2\\]int',
      'self\\.pairs\\s*=',
      'List<int\\[\\]>\\s+pairs\\s*=\\s*new\\s+ArrayList',
    ],
    SKIP: [
      {
        when: 'advance i\\b',
        then: [
          'else if sv\\.pairs\\[i\\]\\[0\\] < vec\\.pairs\\[j\\]\\[0\\]|elif\\s+left_index\\s*<\\s*right_index|else if\\s*\\(\\s*left\\[0\\]\\s*<\\s*right\\[0\\]\\s*\\)',
        ],
      },
      {
        when: 'advance j\\b',
        then: [
          [
            'else if sv\\.pairs\\[i\\]\\[0\\] < vec\\.pairs\\[j\\]\\[0\\]|elif\\s+left_index\\s*<\\s*right_index|else if\\s*\\(\\s*left\\[0\\]\\s*<\\s*right\\[0\\]\\s*\\)',
            '^\\s*j\\s*(?:\\+\\+|\\+=\\s*1)',
          ],
        ],
      },
    ],
    MATCH: [
      'res\\s*\\+=\\s*sv\\.pairs\\[i\\]\\[1\\]\\s*\\*\\s*vec\\.pairs\\[j\\]\\[1\\]',
      'total\\s*\\+=\\s*left',
    ],
    DONE: ['return\\s+res\\b', 'return\\s+total\\b'],
  },
  'prep-hash-maps-object-as-key': {
    INIT: ['\\bgrade_?[oO]f\\s*(?::[^=]*)?=\\s*(?:make\\(|\\{\\}|new\\s+HashMap)'],
    FILE: ['\\bgrade_?[oO]f\\[(?:row\\.Student|key)\\]\\s*=|\\bgradeOf\\.put\\('],
    PROBE: [
      'if\\s+grade,\\s*ok\\s*:=\\s*gradeOf\\[s\\]|if\\s+key\\s+in\\s+grade_of\\b|\\bgrade\\s*=\\s*gradeOf\\.get\\(s\\)',
    ],
    COPY: ['\\bresult\\s*=\\s*append\\(result\\b|\\bresult\\.(?:append|add)\\('],
    MISS: [
      'if\\s+grade,\\s*ok\\s*:=\\s*gradeOf\\[s\\]|if\\s+key\\s+in\\s+grade_of\\b|if\\s*\\(\\s*grade\\s*!=\\s*null\\s*\\)',
    ],
    DONE: ['return\\s+result\\b'],
  },
  'prep-math-convert-string-to-integer': {
    INIT: ['i\\s*,\\s*n\\s*:?=\\s*', 'int i\\s*=\\s*0'],
    SKIP: ['s\\[i\\]\\s*==\\s*[\\"\'] [\\"\']', "b\\[i\\]\\s*==\\s*' '"],
    SIGN: [
      { when: 'No explicit sign', then: ['\\bsign\\s*:?=\\s*1\\b'] },
      {
        when: "is '\\+'",
        then: ['s\\[i\\]\\s*==\\s*[\\"\']\\+[\\"\']', "b\\[i\\]\\s*==\\s*'\\+'"],
      },
      's\\[i\\]\\s*==\\s*[\\"\']-[\\"\']',
      "b\\[i\\]\\s*==\\s*'-'",
    ],
    DIGIT: ['result\\s*=.*result\\s*\\*\\s*10\\s*\\+\\s*digit'],
    DONE: ['sign\\s*\\*\\s*result'],
    CLAMP: [
      {
        when: 'INT_MAX',
        then: ['return\\s+maxInt\\b', 'return\\s+max_int\\b', 'return\\s+sign\\s*==\\s*1\\s*\\?'],
      },
      {
        when: 'INT_MIN',
        then: [
          'return\\s+minInt\\b',
          'return\\s+max_int\\s+if\\b',
          'return\\s+sign\\s*==\\s*1\\s*\\?',
        ],
      },
    ],
  },
  'prep-math-find-missing-number': {
    INIT: ['xorAll\\s*:?=\\s*n\\b', 'xor_all\\s*=\\s*n\\b'],
    FOLD: ['\\^='],
    DONE: ['return\\s+xor'],
  },
  'prep-math-maximum-split-of-positive-even-integers': {
    INIT: ['var\\s+res\\s+\\[\\]int64', 'res:\\s*List', 'List<Long>\\s+res\\s*='],
    PARITY: [
      { when: '\\bodd\\b', then: ['return\\s+nil\\b', 'return\\s+None\\b', 'return\\s+null\\b'] },
      {
        when: '\\beven\\b',
        then: ['cur,\\s*sum\\s*:=', 'cur,\\s*s\\s*=\\s*2', 'long\\s+cur\\s*=\\s*2'],
      },
    ],
    TAKE: ['res\\s*=\\s*append\\(res,\\s*cur\\)', 'res\\.(append|add)\\(cur\\)'],
    ADVANCE: ['cur\\s*\\+=\\s*2\\b'],
    STOP: ['sum\\s*\\+\\s*cur\\s*<=\\s*finalSum', 's\\s*\\+\\s*cur\\s*<=\\s*finalSum'],
    PATCH: ['res\\[len\\(res\\)-1\\]', 'res\\[-1\\]', 'res\\.set\\('],
    CHECK: ['finalSum\\s*%\\s*2'],
  },
  'prep-math-power-x-of-y': {
    INIT: ['result\\s*:?=\\s*1\\b'],
    SKIP: ['exp\\s*&\\s*1\\s*==\\s*1', '\\(exp\\s*&\\s*1\\)\\s*==\\s*1'],
    SQUARE: ['base\\s*\\*=\\s*base', 'base\\s*=\\s*_to_int64\\(base\\s*\\*\\s*base\\)'],
    MULT: ['result\\s*\\*=\\s*base', 'result\\s*=\\s*_to_int64\\(result\\s*\\*\\s*base\\)'],
    DONE: ['return\\s+result\\b'],
    GUARD: ['return\\s+0\\b'],
  },
  'prep-matrices-longest-increasing-path-in-a-matrix': {
    INIT: ['memo\\s*:=\\s*make\\(', 'memo\\s*=\\s*\\[\\[0\\]', 'memo\\s*=\\s*new\\s+int'],
    START: ['dfs\\(.*i,\\s*j\\)'],
    VISIT: ['mx\\s*:?=\\s*1\\b'],
    BLOCK: ['matrix\\[nr\\]\\[nc\\]\\s*>\\s*matrix\\[r\\]\\[c\\]'],
    SET: ['memo\\[r\\]\\[c\\]\\s*=\\s*mx'],
    BEST: ['res\\s*=\\s*v\\b'],
    EXPLORE: ['dfs\\(.*nr,\\s*nc\\)'],
    MEMO_HIT: ['return\\s+memo\\[r\\]\\[c\\]'],
    UPDATE: ['mx\\s*=\\s*v\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-sorting-3sum': {
    INIT: [
      '^\\s*res\\s*:=\\s*\\[\\]\\[\\]int\\{\\}',
      '^\\s*result\\s*=\\s*\\[\\]',
      '^\\s*List<List<Integer>>\\s+result\\s*=',
    ],
    SORTED: ['sort\\.Ints\\(', '\\.sort\\(\\)', 'Arrays\\.sort\\('],
    FIX_I: ['l,\\s*r\\s*:=\\s*i\\+1', 'low,\\s*high\\s*=\\s*index', 'int low = i \\+ 1'],
    SUM: [
      'sum\\s*:=\\s*nums\\[i\\]',
      'total\\s*=\\s*value\\s*\\+\\s*nums\\[low\\]',
      'int sum = nums\\[i\\]',
    ],
    MOVE_L: ['sum\\s*<\\s*0', 'total\\s*<\\s*0'],
    FOUND: ['append\\(res,\\s*\\[\\]int\\{', 'result\\.append\\(', 'result\\.add\\('],
    SKIP_I: [
      'nums\\[i\\]\\s*==\\s*nums\\[i\\s*-\\s*1\\]',
      'value\\s*==\\s*nums\\[index\\s*-\\s*1\\]',
    ],
    MOVE_R: ['sum\\s*>\\s*0', 'total\\s*>\\s*0', ['else\\s+if\\s+sum\\s*<\\s*0', '^\\s*r--']],
    DONE: ['return\\s+res\\b', 'return\\s+result\\b'],
    SKIP_L: [
      'nums\\[l\\]\\s*==\\s*nums\\[l\\s*-\\s*1\\]|nums\\[low\\]\\s*==\\s*nums\\[low\\s*-\\s*1\\]',
    ],
    SKIP_R: [
      'nums\\[r\\]\\s*==\\s*nums\\[r\\s*\\+\\s*1\\]',
      'nums\\[low\\]\\s*==\\s*nums\\[low\\s*-\\s*1\\]',
    ],
  },
  'prep-sorting-minimum-deletions-to-make-character-frequencies-unique': {
    INIT: [
      'var freq \\[26\\]int',
      'freq\\s*=\\s*\\[0\\]\\s*\\*\\s*26',
      'int\\[\\] freq = new int\\[26\\]',
    ],
    VISIT: [
      'for i := 25; i >= 0; i--',
      'for i in range\\(25, -1, -1\\):',
      'for \\(int i = 25; i >= 0; i--\\)',
    ],
    CLAIM: ['used\\[freq\\[i\\]\\]\\s*=\\s*true', 'used\\.add\\(freq\\[i\\]\\)'],
    DONE: ['return\\s+dels\\b'],
    DELETE: ['freq\\[i\\]--', 'freq\\[i\\]\\s*-=\\s*1'],
    ZERO: ['^\\s*if\\s*\\(?\\s*freq\\[i\\]\\s*>\\s*0\\s*\\)?\\s*(?:\\{|:)'],
  },
  'prep-stacks-queues-infix-to-postfix': {
    INIT: ['var\\s+out\\s*\\[\\]byte', '^\\s*out\\s*=\\s*\\[\\]', 'StringBuilder\\s+out\\s*='],
    OPERAND: ['append\\(out,\\s*byte\\(c\\)\\)', '\\bout\\.append\\(c\\)'],
    PUSH: ['append\\(ops,\\s*c\\)', 'ops\\.append\\(c\\)', 'ops\\.push\\(c\\)'],
    FLUSH: [
      'for\\s+len\\(ops\\)\\s*>\\s*0\\s*\\{',
      'while\\s+ops:',
      'while\\s*\\(\\s*!ops\\.isEmpty\\(\\)\\s*\\)\\s*\\{',
    ],
    DONE: [
      'return\\s+string\\(out\\)',
      "return\\s+''\\.join\\(out\\)",
      'return\\s+out\\.toString\\(\\)',
    ],
    POP: [
      'len\\(ops\\)\\s*>\\s*0\\s*&&\\s*prec\\(ops\\[len\\(ops\\)-1\\]\\)\\s*>=\\s*prec\\(c\\)',
      'ops\\s+and\\s+prec\\(ops\\[-1\\]\\)\\s*>=\\s*prec\\(c\\)',
      '!ops\\.isEmpty\\(\\)\\s*&&\\s*prec\\(ops\\.(?:get|peek)',
    ],
  },
  'prep-strings-count-words-obtained-after-adding-a-letter': {
    INIT: ['set\\s*:=\\s*map\\[int\\]bool\\{\\}', 'masks\\s*=\\s*set\\(\\)', 'new HashSet<>\\(\\)'],
    TARGET: ['range\\s+targetWords', 'for\\s+word\\s+in\\s+target_words', ':\\s*targetWords\\)'],
    PROBE: ['set\\[mask\\^', 'masks\\.contains\\(', 'any\\(mask\\s*\\^'],
    MATCH: ['cnt\\+\\+', 'total\\+\\+', 'any\\(mask\\s*\\^'],
    NONE: ['set\\[mask\\^', 'any\\(mask\\s*\\^', 'masks\\.contains\\('],
    DONE: ['return\\s+cnt\\b', 'return\\s+total\\b'],
  },
  'prep-strings-number-of-matching-subsequences': {
    INIT: [
      'buckets\\[w\\[0\\]\\]\\s*=\\s*append\\(buckets\\[w\\[0\\]\\]',
      'buckets\\[wb\\[0\\]\\]\\.append\\(\\(wb,\\s*0\\)\\)',
      'buckets\\.computeIfAbsent\\(key,',
    ],
    PULL: [
      'nodes\\s*:=\\s*buckets\\[s\\[i\\]\\]',
      'nodes\\s*=\\s*buckets\\.get\\(sb\\[i\\]',
      'nodes\\s*=\\s*buckets\\.get\\(key\\)',
    ],
    MATCH: ['cnt\\+\\+', 'cnt\\s*\\+=\\s*1'],
    REBUCKET: [
      'buckets\\[nd\\.word\\[nd\\.idx\\]\\]\\s*=\\s*append',
      'buckets\\[wb\\[idx\\]\\]\\.append\\(\\(wb,\\s*idx\\)\\)',
      'buckets\\.computeIfAbsent\\(nkey,',
    ],
    SKIP: [
      'nodes\\s*:=\\s*buckets\\[s\\[i\\]\\]',
      'nodes\\s*=\\s*buckets\\.get\\(sb\\[i\\]',
      'nodes\\s*=\\s*buckets\\.get\\(key\\)',
    ],
    DONE: ['return\\s+cnt\\b'],
  },
  'prep-strings-shortest-subarray-contains-all': {
    INIT: [
      'sum,\\s*l,\\s*best\\s*:=',
      'total,\\s*l,\\s*best\\s*=',
      'long\\s+sum\\s*=\\s*0,\\s*best\\s*=',
    ],
    GROW: ['sum\\s*\\+=\\s*nums\\[r\\]', 'total\\s*\\+=\\s*nums\\[r\\]'],
    RECORD: ['best\\s*=\\s*r\\s*-\\s*l\\s*\\+\\s*1'],
    SHRINK: ['sum\\s*-=\\s*nums\\[l\\]', 'total\\s*-=\\s*nums\\[l\\]'],
    DONE: [
      { when: 'has length', then: ['return\\s+best\\b'] },
      { when: 'no window ever reached', then: ['return\\s+0\\b'] },
    ],
  },
  'prep-trees-binary-tree-maximum-path-sum': {
    INIT: ['res\\s*:?=\\s*-1L?\\s*<<\\s*31'],
    VISIT: ['left\\s*:?=\\s*dfs\\(node\\.[Ll]eft\\)'],
    BEST: ['res\\s*=\\s*node\\.[Vv]al\\s*\\+\\s*left\\s*\\+\\s*right'],
    RETURN: ['return\\s+node\\.[Vv]al\\s*\\+\\s*(left|right)\\b'],
    THROUGH: [
      'if\\s+node\\.[Vv]al\\s*\\+\\s*left\\s*\\+\\s*right\\s*>\\s*res',
      'if\\s*\\(node\\.val\\s*\\+\\s*left\\s*\\+\\s*right\\s*>\\s*res\\)',
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-trees-nary-tree-monarchy-succession': {
    INIT: ['stack\\s*:=.*\\{root\\}', 'stack.*=\\s*\\[root\\]', 'stack\\.addLast\\(root\\)'],
    VISIT: [
      'res\\s*=\\s*append\\(res,\\s*curr\\.[Nn]ame\\)',
      'res\\.append\\(curr\\.name\\)',
      'res\\.add\\(curr\\.name\\)',
    ],
    PUSH: [
      'stack\\s*=\\s*append\\(stack,\\s*curr\\.[Ss]uccessors\\[i\\]\\)',
      'stack\\.append\\(curr\\.successors\\[i\\]\\)',
      'stack\\.addLast\\(curr\\.successors\\.get\\(i\\)\\)',
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-trees-nary-tree-traversal-iteratively': {
    INIT: ['stack\\s*:=.*\\{root\\}', '\\[root\\]', 'stack\\.push\\(root\\)'],
    POP: ['curr\\s*:=\\s*stack\\[len\\(stack\\)-1\\]', '\\.pop\\(\\)'],
    EMIT: [
      'res\\s*=\\s*append\\(res,\\s*curr\\.[Vv]al\\)',
      'result\\.append\\(node\\.val\\)',
      'result\\.add\\(node\\.value\\)',
    ],
    PUSH: [
      'stack\\s*=\\s*append\\(stack,\\s*curr\\.[Cc]hildren\\[i\\]\\)',
      'stack\\.extend\\(reversed\\(node\\.children\\)\\)',
      'stack\\.push\\(node\\.children\\.get\\(i\\)\\)',
    ],
    LEAF: [
      'stack\\s*=\\s*append\\(stack,\\s*curr\\.[Cc]hildren\\[i\\]\\)',
      'stack\\.extend\\(reversed\\(node\\.children\\)\\)',
      'stack\\.push\\(node\\.children\\.get\\(i\\)\\)',
    ],
    DONE: ['return\\s+res\\b', 'return\\s+result\\b'],
  },
  'prep-trees-sum-of-nodes': {
    INIT: ['root\\s*==\\s*nil', 'root is None', 'root\\s*==\\s*null'],
    VISIT: [
      'return\\s+root\\.Val\\s*\\+\\s*sumOfNodes\\(root\\.Left\\)\\s*\\+\\s*sumOfNodes\\(root\\.Right\\)',
      'sum_of_nodes\\(root\\.left\\)\\s*\\+\\s*sum_of_nodes\\(root\\.right\\)',
      'return\\s+root\\.val\\s*\\+\\s*sumOfNodes\\(root\\.left\\)\\s*\\+\\s*sumOfNodes\\(root\\.right\\)',
    ],
    NIL: ['return\\s+0\\b'],
    LEFT: [
      'return\\s+root\\.Val\\s*\\+\\s*sumOfNodes\\(root\\.Left\\)\\s*\\+\\s*sumOfNodes\\(root\\.Right\\)',
      'sum_of_nodes\\(root\\.left\\)\\s*\\+\\s*sum_of_nodes\\(root\\.right\\)',
      'return\\s+root\\.val\\s*\\+\\s*sumOfNodes\\(root\\.left\\)\\s*\\+\\s*sumOfNodes\\(root\\.right\\)',
    ],
    RIGHT: [
      'return\\s+root\\.Val\\s*\\+\\s*sumOfNodes\\(root\\.Left\\)\\s*\\+\\s*sumOfNodes\\(root\\.Right\\)',
      'sum_of_nodes\\(root\\.left\\)\\s*\\+\\s*sum_of_nodes\\(root\\.right\\)',
      'return\\s+root\\.val\\s*\\+\\s*sumOfNodes\\(root\\.left\\)\\s*\\+\\s*sumOfNodes\\(root\\.right\\)',
    ],
    RETURN: [
      'return\\s+root\\.Val\\s*\\+\\s*sumOfNodes\\(root\\.Left\\)\\s*\\+\\s*sumOfNodes\\(root\\.Right\\)',
      'sum_of_nodes\\(root\\.left\\)\\s*\\+\\s*sum_of_nodes\\(root\\.right\\)',
      'return\\s+root\\.val\\s*\\+\\s*sumOfNodes\\(root\\.left\\)\\s*\\+\\s*sumOfNodes\\(root\\.right\\)',
    ],
    DONE: [
      'return\\s+root\\.Val\\s*\\+\\s*sumOfNodes\\(root\\.Left\\)\\s*\\+\\s*sumOfNodes\\(root\\.Right\\)',
      'sum_of_nodes\\(root\\.left\\)\\s*\\+\\s*sum_of_nodes\\(root\\.right\\)',
      'return\\s+root\\.val\\s*\\+\\s*sumOfNodes\\(root\\.left\\)\\s*\\+\\s*sumOfNodes\\(root\\.right\\)',
    ],
  },
  'prep-arrays-two-sum--brute-force-pairs': {
    INIT: [
      'for\\s+left\\s*:=\\s*0',
      'for\\s+left\\s+in\\s+range',
      'for\\s*\\(\\s*int\\s+left\\s*=\\s*0',
    ],
    OUTER: [
      'for\\s+left\\s*:=\\s*0',
      'for\\s+left\\s+in\\s+range',
      'for\\s*\\(\\s*int\\s+left\\s*=\\s*0',
    ],
    CHECK: ['if\\s*\\(?\\s*nums\\[left\\]\\s*\\+\\s*nums\\[right\\]'],
    FOUND: ['return\\s+(?:\\[\\]int\\{|\\[|new\\s+long\\[\\]\\s*\\{)\\s*left'],
    MISS: ['return\\s+(?:nil|None|null)\\b'],
  },
  'prep-arrays-trap-most-water--all-pairs-area-scan': {
    INIT: ['best\\s*:=\\s*0\\b', '^\\s*best\\s*=\\s*0\\s*$', 'long\\s+best\\s*=\\s*0\\s*;'],
    OUTER: [
      'for\\s+left\\s*:=\\s*0',
      'for\\s+left\\s+in\\s+range',
      'for\\s*\\(\\s*int\\s+left\\s*=\\s*0',
    ],
    AREA: ['\\barea\\s*:?=\\s*\\(right\\s*-\\s*left\\)', 'long\\s+area\\s*='],
    BEST: ['^\\s*best\\s*=\\s*area\\s*$', 'best\\s*=\\s*Math\\.max\\(best,\\s*area\\)'],
    DONE: ['return\\s+best\\b'],
  },
  'imp-12-shortest-path-in-binary-matrix--a-star-grid-search': {
    INIT: ['^\\s*(?:int\\s+)?n\\s*:?=\\s*(?:len\\(grid\\)|grid\\.length)'],
    BLOCKED: ['if\\s*\\(?\\s*n\\s*==\\s*0\\s*(?:\\|\\||or)\\s*grid\\[0\\]\\[0\\]\\s*!=\\s*0'],
    DIST: ['^\\s*distance\\[0\\]\\[0\\]\\s*=\\s*0'],
    SEED: [
      '^\\s*queue\\s*:=\\s*&binaryMatrixPriorityQueue',
      '^\\s*queue\\s*=\\s*\\[\\(heuristic\\(0,\\s*0\\)',
      'queue\\.offer\\(new int\\[\\]\\{heuristic\\(0,\\s*0',
    ],
    POP: ['heap\\.Pop\\(queue\\)', 'heapq\\.heappop\\(queue\\)', 'queue\\.poll\\(\\)'],
    STALE: ['if\\s*\\(?\\s*(?:current\\.g|cost)\\s*!=\\s*distance\\['],
    GOAL: [
      'if\\s*\\(?\\s*(?:current\\.)?row\\s*==\\s*n\\s*-\\s*1\\s*(?:&&|and)\\s*(?:current\\.)?col\\s*==\\s*n\\s*-\\s*1',
    ],
    RELAX: [
      '^\\s*distance\\[nextRow\\]\\[nextCol\\]\\s*=',
      '^\\s*distance\\[next_row\\]\\[next_col\\]\\s*=',
    ],
    NOGAIN: [
      {
        when: 'no open neighbour',
        then: [
          'grid\\[nextRow\\]\\[nextCol\\]\\s*!=\\s*0',
          'grid\\[next_row\\]\\[next_col\\]\\s*!=\\s*0',
        ],
      },
      'if\\s*\\(?\\s*(?:nextDistance|next_cost|nextCost)\\s*>=\\s*distance\\[',
    ],
    DONE: [
      {
        when: 'heap is empty',
        then: [
          [
            'for queue\\.Len\\(\\) > 0|while queue:|while \\(!queue\\.isEmpty\\(\\)\\)',
            'return\\s+-1\\b',
          ],
        ],
      },
      { when: 'No clear path', then: ['return\\s+-1\\b'] },
      'return\\s+(?:current\\.g|cost)\\s*\\+\\s*1',
    ],
  },
  'imp-4-floyd-city-of-blinding-lights--all-sources-dijkstra': {
    INIT: [
      'direct\\s*:=\\s*make\\(',
      '^\\s*direct\\s*=\\s*\\[\\[INF\\]',
      'int\\[\\]\\[\\]\\s+direct\\s*=\\s*new',
    ],
    SOURCE: ['^\\s*distances\\[source\\]\\s*=\\s*0'],
    PICK: ['^\\s*used\\[vertex\\]\\s*=\\s*(?:true|True)'],
    RELAX: ['^\\s*distances\\[neighbor\\]\\s*=\\s*distances\\[vertex\\]\\s*\\+\\s*weight'],
    STOP: ['^\\s*break;?\\s*$'],
    ROW: ['all_?[dD]istances\\[source\\]\\s*=\\s*shortest_?[dD]istances\\('],
    QUERY: [
      { when: 'gets -1', then: ['results\\[index\\]\\s*=\\s*-1', 'results\\.append\\(-1\\)'] },
      'results\\[index\\]\\s*=\\s*allDistances\\[',
      'results\\.append\\(all_distances\\[',
    ],
    DONE: ['^\\s*return\\s+results;?\\s*$'],
  },
  'imp-63-0-1-knapsack--top-down-memoization': {
    INIT: [
      'memo\\s*:=\\s*map',
      'memo\\s*=\\s*\\{\\}',
      'return\\s+best\\(weights,\\s*values,\\s*0,\\s*capacity,\\s*new\\s+HashMap',
    ],
    BASE: ['^\\s*return\\s+0;?\\s*$'],
    HIT: ['^\\s*return\\s+v\\s*$', '^\\s*return\\s+memo\\[key\\]\\s*$', 'return\\s+cached;'],
    SKIP: [
      'best\\s*:=\\s*btKnapsack\\(weights,\\s*values,\\s*idx\\+1,\\s*cap,',
      'result\\s*=\\s*best\\(index\\s*\\+\\s*1,\\s*remaining\\)',
      'int\\s+result\\s*=\\s*best\\(',
    ],
    TAKE: [
      'best\\s*=\\s*max\\(best,\\s*val\\+btKnapsack',
      'result\\s*=\\s*max\\(result,\\s*values\\[index\\]\\s*\\+\\s*best\\(',
      'values\\[index\\]\\s*\\+\\s*best\\(weights',
    ],
    STORE: [
      'memo\\[key\\]\\s*=\\s*best\\s*$',
      'memo\\[key\\]\\s*=\\s*result\\s*$',
      'memo\\.put\\(key,\\s*result\\)',
    ],
    DONE: [
      'return\\s+btKnapsack\\(weights,\\s*values,\\s*0,\\s*capacity',
      'return\\s+best\\(0,\\s*capacity\\)',
      'return\\s+best\\(weights,\\s*values,\\s*0,\\s*capacity',
    ],
  },
  'imp-69-longest-valid-parentheses--bidirectional-counter-scan': {
    INIT: [
      'best,\\s*openings,\\s*closings\\s*:=\\s*0',
      '^    closings\\s*=\\s*0\\s*$',
      'int\\s+closings\\s*=\\s*0;',
    ],
    OPEN: ['openings(?:\\+\\+|\\s*\\+=\\s*1)'],
    CLOSE: ['closings(?:\\+\\+|\\s*\\+=\\s*1)'],
    BEST: [
      'best\\s*=\\s*(?:2\\s*\\*\\s*closings|(?:Math\\.)?max\\(best,\\s*2\\s*\\*\\s*closings\\))',
    ],
    EVEN: [
      '(?:Math\\.)?max\\(best,\\s*2\\s*\\*\\s*closings\\)',
      'openings\\s*==\\s*closings\\s*&&\\s*2\\s*\\*\\s*closings\\s*>\\s*best',
    ],
    RESET: [['closings\\s*>\\s*openings', 'openings(?:,\\s*closings)?\\s*=\\s*0']],
    TURN: [
      ['closings\\s*>\\s*openings', '^(?:\\t|    |        )openings(?:,\\s*closings)?\\s*=\\s*0'],
    ],
    ROPEN: [
      [
        'index\\s*:=\\s*len\\(s\\)\\s*-\\s*1|reversed\\(s\\)|index\\s*=\\s*s\\.length\\(\\)\\s*-\\s*1',
        'openings(?:\\+\\+|\\s*\\+=\\s*1)',
      ],
    ],
    RCLOSE: [
      [
        'index\\s*:=\\s*len\\(s\\)\\s*-\\s*1|reversed\\(s\\)|index\\s*=\\s*s\\.length\\(\\)\\s*-\\s*1',
        'closings(?:\\+\\+|\\s*\\+=\\s*1)',
      ],
    ],
    RBEST: [
      'best\\s*=\\s*(?:2\\s*\\*\\s*openings|(?:Math\\.)?max\\(best,\\s*2\\s*\\*\\s*openings\\))',
    ],
    REVEN: [
      '(?:Math\\.)?max\\(best,\\s*2\\s*\\*\\s*openings\\)',
      'openings\\s*==\\s*closings\\s*&&\\s*2\\s*\\*\\s*openings\\s*>\\s*best',
    ],
    RRESET: [['openings\\s*>\\s*closings', 'openings(?:,\\s*closings)?\\s*=\\s*0']],
    DONE: ['^\\s*return\\s+best\\b'],
  },
  'imp-8-merging-communities--iterative-rank-union-find': {
    INIT: [
      'dsu := NewDSU\\(n\\)',
      'groups = DisjointSet\\(members\\)',
      'DisjointSet groups = new DisjointSet\\(members\\)',
    ],
    COMPRESS: [
      'd\\.parent\\[x\\] = root',
      'self\\.parent\\[member\\] = root',
      '^\\s*parent\\[member\\] = root;',
    ],
    ROOTS: [
      'left, right := d\\.Find\\(x\\), d\\.Find\\(y\\)',
      'left, right = self\\.find\\(left\\), self\\.find\\(right\\)',
      '^\\s*left = find\\(left\\);',
    ],
    SAME: [['if left == right|if \\(left == right\\)', '^\\s*return;?$']],
    LINK: [
      'd\\.parent\\[right\\] = left',
      'self\\.parent\\[right\\] = left',
      '^\\s*parent\\[right\\] = left;',
    ],
    RANK: [
      'd\\.rank\\[left\\]\\+\\+',
      'self\\.rank\\[left\\] \\+= 1',
      '^\\s*rank\\[left\\]\\+\\+;',
    ],
    QUERY: [
      'fmt\\.Fprintln\\(writer, dsu\\.Size\\(member\\)\\)',
      'w\\.write\\(str\\(groups\\.component_size',
      'output\\.append\\(Integer\\.toString\\(groups\\.componentSize',
    ],
    DONE: ['defer writer\\.Flush\\(\\)', 'for _ in range\\(queries\\):', 'output\\.flush\\(\\);'],
  },
  'imp-84-student-attendance-record-ii--split-around-single-absence': {
    INIT: [
      '^\\s*withoutAbsence\\s*:=\\s*make\\(',
      '^\\s*without_absence\\s*=\\s*\\[0\\]',
      'long\\[\\]\\s+withoutAbsence\\s*=\\s*new\\b',
    ],
    BASE: [
      { when: '^W\\[0\\]', then: ['^\\s*without_?[aA]bsence\\[0\\]\\s*=\\s*1\\b'] },
      { when: '^W\\[1\\]', then: ['^\\s*without_?[aA]bsence\\[1\\]\\s*=\\s*2\\b'] },
      { when: '^W\\[2\\]', then: ['^\\s*without_?[aA]bsence\\[2\\]\\s*=\\s*4\\b'] },
    ],
    FILL: ['^\\s*without_?[aA]bsence\\[length\\]\\s*='],
    SKIP: [
      {
        when: '^Lengths',
        then: [
          '^\\s*for\\s*\\(?\\s*(?:length\\s*:=\\s*3|length\\s+in\\s+range\\(3|int\\s+length\\s*=\\s*3)',
        ],
      },
      {
        when: '^Positions',
        then: [
          '^\\s*for\\s*\\(?\\s*(?:before\\s*:=\\s*0|before\\s+in\\s+range\\(n\\)|int\\s+before\\s*=\\s*0)',
        ],
      },
    ],
    TOTAL: ['^\\s*(?:long\\s+)?total\\s*:?=\\s*without_?[aA]bsence\\[n\\]'],
    SPLIT: ['^\\s*total\\s*=\\s*\\(total\\s*\\+'],
    DONE: ['^\\s*return\\s+(?:int\\(total\\)|total|\\(int\\)\\s*total)\\s*;?\\s*$'],
  },
};
