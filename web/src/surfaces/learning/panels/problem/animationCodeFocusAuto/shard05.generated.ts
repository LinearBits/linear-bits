/**
 * Code-focus patterns for the prep-tier problem library, shard 05 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-0-04-graph-traversal': {
    INIT: [['graphTraversalBFS|graph_traversal_bfs', '\\bvisited\\s*:?=\\s*']],
    SEED: [
      '\\bq\\s*:?=\\s*(?:\\[\\]\\*GraphNode\\{src\\}|deque\\(\\[src\\]\\))|\\bq\\.add\\(src\\)',
    ],
    VISIT: ['\\bv\\s*:?=\\s*q(?:\\[0\\]|\\.popleft\\(\\)|\\.poll\\(\\))'],
    ENQUEUE: [
      '^\\s*visited\\[nb\\]\\s*=\\s*true',
      '^\\s*visited\\.add\\(id\\(nb\\)\\)',
      '^\\s*visited\\.add\\(nb\\)',
    ],
    DONE: [['graphTraversalBFS|graph_traversal_bfs', '^\\s*return\\s+order\\b']],
  },
  'imp-24-number-of-islands': {
    INIT: ['\\b(?:cnt|count)\\s*:?=\\s*0\\b'],
    ISLAND: ['\\b(?:cnt|count)\\s*(?:\\+\\+|\\+=\\s*1)'],
    FILL: ["grid\\[r\\]\\[c\\]\\s*=\\s*'0'"],
    WATER: ["if\\s*\\(?\\s*grid\\[r\\]\\[c\\]\\s*(?:==|!=)\\s*'1'"],
    DONE: ['return\\s+(?:cnt|count)\\b'],
  },
  'imp-4-floyd-city-of-blinding-lights': {
    INIT: ['\\bdist\\s*:?=\\s*(?:make\\(|\\[\\[INF\\]|new\\s+int)'],
    PHASE: ['for\\s*\\(?\\s*(?:int\\s+)?k\\b\\s*(?::=|=|in\\b)'],
    RELAX: ['\\bdist\\[i\\]\\[j\\]\\s*=\\s*(?:dist\\[i\\]\\[k\\]|\\(int\\)\\s*through)'],
    DONE: [
      {
        when: 'still \u221e|answers -1|no route',
        then: [['func query\\(|def query\\(|int query\\(', 'return\\s+-1\\b']],
      },
      'return\\s+results\\b',
    ],
  },
  'imp-47-maximum-length-of-ribbon-cut': {
    INIT: ['low,\\s*high\\s*:?=\\s*1,\\s*0|int\\s+low\\s*=\\s*1'],
    LEFT: ['high\\s*=\\s*mid\\s*-\\s*1'],
    RIGHT: ['low\\s*=\\s*mid\\s*\\+\\s*1'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-6-find-shortest-path-with-dijkstra-s': {
    INIT: ['dist\\[src\\]\\s*=\\s*0\\b'],
    SETTLE: ['heap\\.Pop\\(h\\)', 'heapq\\.heappop\\(heap\\)', 'heap\\.poll\\(\\)'],
    RELAX: ['dist\\[e\\.[nN]ext\\]\\s*=\\s*nd\\b'],
    SKIP: ['if\\s*\\(?(?:nd\\s*:=.*;\\s*)?nd\\s*<\\s*dist\\[e\\.[nN]ext\\]'],
    KEEP: ['if\\s*\\(?(?:nd\\s*:=.*;\\s*)?nd\\s*<\\s*dist\\[e\\.[nN]ext\\]'],
    STALE: ['if\\s*\\(?(?:cur\\.dist|d)\\s*>\\s*dist\\[(?:cur\\.node|u)\\]'],
    REBUILD: ['return\\s+dist\\b'],
    DONE: ['return\\s+dist\\b'],
  },
  'imp-62-filling-bookcase-shelves': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make\\(|\\[0\\]\\s*\\*|new\\s+int\\[)'],
    BASE: ['dp\\[i\\]\\s*=\\s*1\\s*<<\\s*30'],
    FILL: ['dp\\[i\\]\\s*=\\s*dp\\[j\\s*-\\s*1\\]\\s*\\+\\s*h\\b'],
    DONE: ['return\\s+dp\\[n\\]'],
  },
  'prep-design-log-analyzer': {
    INIT: [
      'logSummary\\{ByLevel:\\s*map\\[string\\]int\\{\\}\\}',
      'self\\.by_level\\s*=\\s*Counter\\(\\)',
      'Map<String,\\s*Integer>\\s*byLevel\\s*=\\s*new HashMap',
    ],
    INGEST: [
      'la\\.ByLevel\\[level\\]\\+\\+',
      'self\\.by_level\\[level\\]\\s*\\+=\\s*1',
      'byLevel\\.merge\\(level,\\s*1,\\s*Integer::sum\\)',
    ],
    REPORT: ['return\\s+out\\b', 'return\\s*\\{"TOTAL":\\s*self\\.total', 'return\\s+result;'],
  },
  'prep-linked-lists-last-men-standing': {
    INIT: [
      'head\\s*:=\\s*&ListNode',
      'head\\s*=\\s*ListNode\\(1\\)',
      'head\\s*=\\s*new ListNode\\(1\\)',
    ],
    START: ['\\bcur\\s*(:=|=)\\s*head\\b'],
    WALK: ['^\\t\\t\\tcur = cur\\.Next\\b', '^ {12}cur = cur\\.next\\b', '^ {16}cur = cur\\.next;'],
    MARK: ['cur\\.(Next|next)\\s*=\\s*cur\\.(Next|next)\\.(Next|next)\\b'],
    REMOVE: ['cur\\.(Next|next)\\s*=\\s*cur\\.(Next|next)\\.(Next|next)\\b'],
    DONE: ['return\\s+cur\\.(Val|val)\\b'],
  },
  'prep-linked-lists-print-from-end': {
    INIT: ['head\\s*(==\\s*nil|is\\s+None|==\\s*null)'],
    DESCEND: ['printFromEnd\\(head\\.(Next|next)\\)'],
    BASE: ['return\\s+nil\\b', 'return\\s*\\[\\]', 'return\\s+new\\s+ArrayList<>\\(\\)'],
    UNWIND: [
      'out\\s*=\\s*append\\(out,\\s*head\\.Val\\)',
      'out\\.(append|add)\\(head\\.(val|Val)\\)',
    ],
    DONE: ['return\\s+out\\b'],
  },
  'prep-math-add-binary': {
    INIT: ['i,\\s*j\\s*(:=|=)\\s*len\\(', 'i\\s*=\\s*ab\\.length\\s*-\\s*1'],
    ADD: ['\\bsum\\s*(:=|=)\\s*carry\\b', '\\bs\\s*=\\s*carry\\b'],
    EMIT: [
      'out\\s*=\\s*append\\(out,\\s*byte\\(',
      "out\\.append\\(ord\\('0'\\)",
      "out\\.write\\('0'\\s*\\+\\s*sum",
    ],
    DONE: [
      'return\\s+string\\(out\\)',
      'return\\s+out\\.decode\\(',
      'return\\s+new\\s+String\\(arr',
    ],
  },
  'prep-strings-longest-happy-string': {
    INIT: [
      'counts\\s*:=\\s*\\[\\]pair\\{',
      'counts\\s*=\\s*\\[\\[a,',
      'int\\[\\]\\[\\]\\s*counts\\s*=\\s*\\{\\{a,',
    ],
    PICK: [
      'res\\s*=\\s*append\\(res,\\s*counts\\[pick\\]',
      'res\\.append\\(counts\\[pick\\]',
      'res\\.append\\(\\(char\\)\\s*counts\\[pick\\]',
    ],
    SKIP: [
      'res\\[n-1\\]\\s*==\\s*counts\\[i\\]\\.ch\\s*&&\\s*res\\[n-2\\]',
      'res\\[n\\s*-\\s*1\\]\\s*==\\s*counts\\[i\\]\\[1\\]\\s*and\\s*res\\[n\\s*-\\s*2\\]',
      'res\\.charAt\\(n\\s*-\\s*1\\)\\s*==\\s*counts\\[i\\]\\[1\\]\\s*&&\\s*res\\.charAt\\(n\\s*-\\s*2\\)',
    ],
    DONE: [
      'return\\s+string\\(res\\)',
      "return\\s+res\\.decode\\('latin-1'\\)",
      'return\\s+res\\.toString\\(\\)',
    ],
  },
  'prep-strings-minimum-time-to-make-rope-colorful': {
    INIT: ['cost\\s*:?=\\s*0\\b'],
    GROUP: [
      {
        when: 'Start the first group',
        then: [
          'mx,\\s*sum\\s*:=\\s*neededTime\\[0\\]',
          'mx\\s*=\\s*sum_\\s*=\\s*neededTime\\[0\\]',
          'mx\\s*=\\s*neededTime\\[0\\],\\s*sum\\s*=\\s*neededTime\\[0\\]',
        ],
      },
      { when: 'Open a new group', then: ['sum_?\\s*=\\s*neededTime\\[i\\]'] },
    ],
    EXTEND: ['sum_?\\s*\\+=\\s*neededTime\\[i\\]'],
    CLOSE: [
      {
        when: 'array ends',
        then: [
          '^\\tcost\\s*\\+=\\s*sum\\s*-\\s*mx',
          '^ {4}cost\\s*\\+=\\s*sum_\\s*-\\s*mx',
          '^ {8}cost\\s*\\+=\\s*sum\\s*-\\s*mx',
        ],
      },
      'cost\\s*\\+=\\s*sum_?\\s*-\\s*mx',
    ],
  },
  'prep-trees-convert-binary-tree-to-doubly': {
    INIT: [
      'var\\s+head,\\s*prev\\s*\\*DoublyNode',
      'state\\s*=\\s*\\{"head":\\s*None,\\s*"prev":\\s*None\\}',
      'head\\s*=\\s*null;',
    ],
    GO_LEFT: ['dfs\\(node\\.[Ll]eft\\)'],
    HEAD: ['head\\s*=\\s*cur\\b', 'state\\["head"\\]\\s*=\\s*cur'],
    ADVANCE: ['prev\\s*=\\s*cur\\b', 'state\\["prev"\\]\\s*=\\s*cur'],
    LINK: ['prev\\.[Nn]ext\\s*=\\s*cur\\b', 'state\\["prev"\\]\\.next\\s*=\\s*cur'],
    DONE: ['return\\s+head\\b', 'return\\s+state\\["head"\\]'],
  },
  'prep-trees-find-kth-largest-in-bst': {
    INIT: ['\\bans\\s*(:=|=)\\s*0\\b'],
    DESCEND: ['dfs\\(node\\.[Rr]ight\\)'],
    VISIT: [
      { when: '[Tt]he answer is', then: ['ans\\s*=\\s*node\\.[Vv]al\\b'] },
      { when: '.*', then: ['k--', 'state\\["k"\\]\\s*-=\\s*1'] },
    ],
  },
  'prep-trees-get-diameter': {
    INIT: ['\\bbest\\s*(:=|=)\\s*0\\b', 'best\\s*=\\s*new\\s+int\\[\\]\\{0\\}'],
    ENTER: ['\\bl\\s*(:=|=)\\s*height\\(node\\.[Ll]eft'],
    COMBINE: ['l\\s*\\+\\s*r\\s*>\\s*best(\\[0\\])?\\b'],
    RETURN: ['return\\s+l\\s*\\+\\s*1\\b'],
    BEST: ['best(\\[0\\])?\\s*=\\s*l\\s*\\+\\s*r\\b'],
    DONE: ['return\\s+best(\\[0\\])?\\b'],
  },
  'prep-trees-get-height': {
    INIT: [
      'func\\s+getHeight\\(',
      'def\\s+get_height\\(',
      'int\\s+getHeight\\(TreeNode\\s+root\\)',
    ],
    ENTER: ['\\bl\\s*(:=|=)\\s*(getHeight|get_height)\\(root\\.[Ll]eft\\)'],
    NIL: ['root\\s*(==\\s*nil|is\\s+None|==\\s*null)'],
    LEFT: ['\\br\\s*(:=|=)\\s*(getHeight|get_height)\\(root\\.[Rr]ight\\)'],
    RIGHT: ['if\\s*\\(?\\s*l\\s*>\\s*r\\b'],
    HEIGHT: ['return\\s+l\\s*\\+\\s*1\\b'],
    DONE: ['return\\s+r\\s*\\+\\s*1\\b'],
  },
  'prep-trees-print-all-root-to-leaf-paths': {
    INIT: [
      'path\\s*:=\\s*\\[\\]int\\{\\}',
      'result,\\s*path\\s*=\\s*\\[\\],\\s*\\[\\]',
      'visit\\(root,\\s*new ArrayList<>\\(\\),\\s*result\\)',
    ],
    PUSH: [
      'path\\s*=\\s*append\\(path,\\s*node\\.[Vv]al\\)',
      'path\\.append\\(node\\.val\\)',
      'path\\.add\\(node\\.value\\)',
    ],
    GO_LEFT: ['dfs\\(node\\.Left\\)', 'visit\\(node\\.left\\b'],
    GO_RIGHT: ['dfs\\(node\\.Right\\)', 'visit\\(node\\.right\\b'],
    LEAF: [
      'out\\s*=\\s*append\\(out,\\s*cp\\)',
      'result\\.append\\(path\\.copy\\(\\)\\)',
      'result\\.add\\(new ArrayList<>\\(path\\)\\)',
    ],
    POP: [
      'path\\s*=\\s*path\\[:len\\(path\\)-1\\]',
      'path\\.pop\\(\\)',
      'path\\.remove\\(path\\.size\\(\\)\\s*-\\s*1\\)',
    ],
    DONE: ['return\\s+out\\b', 'return\\s+result\\b'],
  },
  'prep-arrays-max-rectangle-in-histogram--expand-around-each-bar': {
    INIT: ['best\\s*:=\\s*0\\b', '^\\s*best\\s*=\\s*0\\s*$', 'long\\s+best\\s*=\\s*0\\s*;'],
    CENTER: [
      'left\\s*,\\s*right\\s*:=\\s*center',
      'left\\s*=\\s*right\\s*=\\s*center',
      'int\\s+left\\s*=\\s*center',
    ],
    LEFT: ['^\\s*left\\s*(?:--|-=\\s*1);?\\s*$'],
    RIGHT: ['^\\s*right\\s*(?:\\+\\+|\\+=\\s*1);?\\s*$'],
    AREA: [
      'area\\s*:=\\s*heights\\[center\\]',
      'best\\s*=\\s*max\\(best,',
      'best\\s*=\\s*Math\\.max\\(best,',
    ],
    BEST: [
      '^\\s*best\\s*=\\s*area\\s*$',
      'best\\s*=\\s*max\\(best,',
      'best\\s*=\\s*Math\\.max\\(best,',
    ],
    DONE: ['return\\s+best\\b'],
  },
  'imp-0-06-print-all-paths-from-source-to-destination--explicit-path-state-stack': {
    INIT: [
      '^\\s*visited\\s*:=\\s*make',
      '^\\s*visited\\s*=\\s*\\[False\\]',
      'boolean\\[\\]\\s+visited\\s*=\\s*new',
    ],
    SEED: [
      'stack\\s*:=\\s*\\[\\]state',
      '^\\s*stack\\s*=\\s*\\[\\(src',
      'stack\\.push\\(new\\s+State\\(src',
    ],
    POP: [
      'current\\s*:=\\s*stack\\[index\\]',
      'State\\s+current\\s*=\\s*stack\\.pop',
      'stack\\.pop\\(\\)',
    ],
    FOUND: ['paths\\s*=\\s*append\\(paths', 'paths\\.(?:append|add)\\('],
    SKIP: ['if\\s*\\(?\\s*(?:current\\.visited|seen)\\[neighbor\\]'],
    PUSH: [
      'stack\\s*=\\s*append\\(stack,\\s*state',
      'stack\\.append\\(\\(neighbor',
      'stack\\.push\\(new\\s+State\\(neighbor',
    ],
    DONE: ['^\\s*return\\s+paths\\b'],
  },
  'imp-65-longest-common-subsequence--top-down-memoization': {
    INIT: [
      'memo\\s*:=\\s*map',
      '^\\s*memo\\s*=\\s*\\{\\}',
      'return\\s+longest\\(a,\\s*b,\\s*0,\\s*0,\\s*new\\s+Integer',
    ],
    BASE: ['^\\s*return\\s+0;?\\s*$'],
    HIT: [
      '^\\s*return\\s+v\\s*$',
      '^\\s*return\\s+memo\\[key\\]\\s*$',
      'return\\s+memo\\[i\\]\\[j\\];',
    ],
    MATCH: [
      'memo\\[key\\]\\s*=\\s*1\\s*\\+\\s*btLCS',
      'memo\\[key\\]\\s*=\\s*1\\s*\\+\\s*longest\\(',
      'result\\s*=\\s*1\\s*\\+\\s*longest\\(',
    ],
    SPLIT: [
      'memo\\[key\\]\\s*=\\s*max\\(btLCS',
      'memo\\[key\\]\\s*=\\s*max\\(longest\\(',
      'result\\s*=\\s*Math\\.max\\(longest\\(',
    ],
    STORE: [
      'memo\\[i\\]\\[j\\]\\s*=\\s*result;',
      {
        when: 'after a match',
        then: [
          'memo\\[key\\]\\s*=\\s*1\\s*\\+\\s*btLCS',
          'memo\\[key\\]\\s*=\\s*1\\s*\\+\\s*longest\\(',
        ],
      },
      {
        when: 'after a mismatch',
        then: ['memo\\[key\\]\\s*=\\s*max\\(btLCS', 'memo\\[key\\]\\s*=\\s*max\\(longest\\('],
      },
    ],
    DONE: [
      'return\\s+btLCS\\(text1,\\s*text2,\\s*0,\\s*0',
      'return\\s+longest\\(0,\\s*0\\)',
      'return\\s+longest\\(a,\\s*b,\\s*0,\\s*0',
    ],
  },
  'imp-72-maximum-and-sum-of-array--iterative-slot-mask-dynamic-programming': {
    INIT: [
      '^\\s*current\\s*:=\\s*map\\[int\\]int\\{0:\\s*0\\}',
      '^\\s*current\\s*:\\s*Dict\\[int,\\s*int\\]\\s*=\\s*\\{0:\\s*0\\}',
      '^\\s*current\\.put\\(0,\\s*0\\)',
    ],
    EXPAND: ['\\bcandidate\\s*:?=\\s*score\\s*\\+\\s*\\(value\\s*&\\s*slot\\)'],
    SWAP: ['^\\s*current\\s*=\\s*next(?:_scores)?\\s*;?\\s*$'],
    DONE: ['^\\s*return\\s+best\\b', '^\\s*return\\s+max\\(current\\.values\\(\\)'],
  },
  'imp-80-race-car--distance-decomposition-dp': {
    INIT: [
      { when: 'already sits on target 0', then: ['^\\s*return\\s+0\\s*;?\\s*$'] },
      '^\\s*moves\\s*:=\\s*make\\(',
      '^\\s*moves\\s*=\\s*\\[0\\]',
      '^\\s*int\\[\\]\\s+moves\\s*=',
    ],
    SPAN: ['\\b(?:fullDistance|full_distance)\\s*:?=\\s*\\(1\\s*<<\\s*accelerations\\)'],
    EXACT: ['^\\s*moves\\[distance\\]\\s*=\\s*accelerations\\b'],
    OVER: ['\\bbest\\s*:?=\\s*accelerations\\s*\\+\\s*1\\s*\\+'],
    BACK: [
      { when: 'new best', then: ['^\\s*best\\s*=\\s*candidate\\b'] },
      '^\\s*best\\s*=\\s*(?:min|Math\\.min)\\(',
      '^\\s*if\\s+candidate\\s*<\\s*best\\b',
    ],
    STORE: ['^\\s*moves\\[distance\\]\\s*=\\s*best\\b'],
    DONE: [
      { when: '^Return 0\\.$', then: ['^\\s*return\\s+0\\s*;?\\s*$'] },
      '^\\s*return\\s+moves\\[target\\]',
    ],
  },
  'merge-sort--top-down-shared-buffer': {
    INIT: ['buffer := make', 'buffer = \\[0\\] \\* len', 'int\\[\\] buffer = new int'],
    BASE: ['^\\s*return;?\\s*$'],
    SPLIT: ['middle :?= start \\+'],
    MERGE: ['left, right, write := start', '^\\s*left = start', 'int left = start;'],
    TAKE_L: [
      ['(?:for|while) \\(?left < middle (?:&&|and)', 'buffer\\[write(?:\\+\\+)?\\] = nums\\[left'],
    ],
    TAKE_R: [
      ['(?:for|while) \\(?left < middle (?:&&|and)', 'buffer\\[write(?:\\+\\+)?\\] = nums\\[right'],
    ],
    DRAIN_L: [
      [
        '(?:for|while) \\(?left < middle\\)?(?: \\{|:)\\s*$',
        'buffer\\[write(?:\\+\\+)?\\] = nums\\[left',
      ],
    ],
    DRAIN_R: [
      [
        '(?:for|while) \\(?right < end\\)?(?: \\{|:)\\s*$',
        'buffer\\[write(?:\\+\\+)?\\] = nums\\[right',
      ],
    ],
    COPY: ['copy\\(nums\\[start:end\\]', 'nums\\[start:end\\] = buffer', 'System\\.arraycopy'],
    DONE: ['^\\s*sortRange\\(0, len', '^\\s*sort_range\\(0, len', 'sortRange\\(nums, buffer, 0,'],
  },
};
