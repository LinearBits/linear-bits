/**
 * Code-focus patterns for the prep-tier problem library, shard 07 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-0-01-bfs-shortest-reach': {
    INIT: [
      '^\\s*adj\\s*:=\\s*make\\(',
      '^\\s*adj\\s*=\\s*\\[\\[\\]',
      'List<List<Integer>>\\s+adj\\s*=\\s*new\\b',
    ],
    SEED: ['dist\\[start\\]\\s*=\\s*0'],
    VISIT: ['\\bcur\\s*:?=\\s*q\\b'],
    RELAX: ['dist\\[nb\\]\\s*=\\s*dist\\[cur\\]\\s*\\+\\s*6'],
    DONE: [['dist\\[start\\]\\s*=\\s*0', '^\\s*return\\b']],
  },
  'imp-16-detonate-the-maximum-bombs': {
    INIT: [
      '^\\s*adj\\s*:=\\s*make\\(',
      '^\\s*adj\\s*:\\s*List\\[List\\[int\\]\\]\\s*=',
      '^\\s*List<List<Integer>>\\s+adj\\s*=',
    ],
    IGNITE: ['\\bcnt\\s*:?=\\s*_?bt_?[dD]etonate\\(adj,\\s*vis,\\s*i\\)'],
    DETONATE: ['\\bcnt\\s*\\+=\\s*_?bt_?[dD]etonate\\(adj,\\s*vis,\\s*v\\)'],
    FLOOD: [
      { when: 'res stays', then: ['^\\s*if\\s*\\(?\\s*cnt\\s*>\\s*res\\b'] },
      '\\bcnt\\s*:?=\\s*_?bt_?[dD]etonate\\(adj,\\s*vis,\\s*i\\)',
    ],
    BEST: ['^\\s*res\\s*=\\s*cnt\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-46-search-in-rotated-sorted-array': {
    INIT: ['\\blow,\\s*high\\s*:?=\\s*0\\b', '\\blow\\s*=\\s*0,\\s*high\\s*='],
    MID: ['\\bmid\\s*:?=\\s*low\\b'],
    RIGHT: [
      {
        when: 'is sorted and',
        then: [['a\\[mid\\]\\s*<\\s*key', '\\blow\\s*=\\s*mid\\s*\\+\\s*1']],
      },
      '\\blow\\s*=\\s*mid\\s*\\+\\s*1',
    ],
    LEFT: [
      {
        when: 'is sorted but',
        then: [['a\\[mid\\]\\s*<\\s*key', '\\bhigh\\s*=\\s*mid\\s*-\\s*1']],
      },
      '\\bhigh\\s*=\\s*mid\\s*-\\s*1',
    ],
    FOUND: ['return\\s+mid\\b'],
    MISS: ['return\\s+-1\\b'],
  },
  'imp-64-perfect-squares': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make\\(\\[\\]int|\\[0\\]\\s*\\*)', '\\bint\\[\\] dp = new int\\['],
    BASE: ['\\bdp\\s*:?=\\s*(?:make\\(\\[\\]int|\\[0\\]\\s*\\*)', '\\bint\\[\\] dp = new int\\['],
    FILL: [
      { when: 'stays', then: ['^\\s*dp\\[i\\]\\s*=\\s*i;?\\s*$'] },
      '^\\s*dp\\[i\\]\\s*=\\s*dp\\[i\\s*-\\s*j\\s*\\*\\s*j\\]\\s*\\+\\s*1',
    ],
    DONE: ['^\\s*return dp\\[n\\];?$'],
  },
  'prep-arrays-max-rectangle-in-histogram': {
    INIT: [
      'stack\\s*:=\\s*\\[\\]int\\{\\}',
      'stack:\\s*List\\[int\\]\\s*=\\s*\\[\\]',
      'int\\[\\]\\s*stack\\s*=\\s*new\\s+int\\[',
    ],
    VISIT: ['h\\s*<\\s*heights\\[stack'],
    PUSH: [
      'stack\\s*=\\s*append\\(stack,\\s*i\\)',
      'stack\\.append\\(i\\)',
      'stack\\[sp\\+\\+\\]\\s*=\\s*i',
    ],
    POP: [
      'stack\\s*=\\s*stack\\[:len\\(stack\\)-1\\]',
      'top\\s*=\\s*stack\\.pop\\(\\)',
      'stack\\[--sp\\]',
    ],
    BEST: ['best\\s*=\\s*heights\\[top\\]\\s*\\*\\s*width'],
    FLUSH: ['h\\s*:=\\s*0\\b', 'h\\s*=\\s*0\\s*;', 'else\\s+0\\b'],
    DONE: ['return\\s+best\\b'],
  },
  'prep-arrays-move-all-zeros-to-end': {
    INIT: ['\\bw\\s*:?=\\s*0\\b'],
    SKIP: ['if\\s*\\(?\\s*v\\s*!=\\s*0'],
    KEEP: ['nums\\[w\\]\\s*=\\s*v\\b'],
    RAKED: ['for\\s+i\\s*:=\\s*w', 'range\\(w', 'int\\s+i\\s*=\\s*w'],
    FILL: ['nums\\[i\\]\\s*=\\s*0\\b'],
    DONE: ['nums\\[i\\]\\s*=\\s*0\\b'],
  },
  'prep-arrays-remove-duplicates-in-place': {
    INIT: ['len\\(nums\\)\\s*==\\s*0', 'nums\\.length\\s*==\\s*0'],
    BASE: ['\\bw\\s*:?=\\s*1\\b'],
    COMPARE: ['nums\\[i\\]\\s*!=\\s*nums\\[i\\s*-\\s*1\\]'],
    SKIP: ['nums\\[i\\]\\s*!=\\s*nums\\[i\\s*-\\s*1\\]'],
    WRITE: ['nums\\[w\\]\\s*=\\s*nums\\[i\\]'],
    DONE: [{ when: 'empty', then: ['return\\s+0\\b'] }, 'return\\s+w\\b'],
  },
  'prep-arrays-task-scheduler': {
    INIT: ['freq\\s*:=\\s*map\\[', 'freq\\s*=\\s*\\{\\}', 'freq\\s*=\\s*new\\s*HashMap'],
    COUNT: ['freq\\[t\\]\\+\\+', 'freq\\[t\\]\\s*=\\s*freq\\.get\\(t', 'freq\\.getOrDefault\\(t'],
    TIES: ['cntMax\\+\\+', 'cnt_max\\s*\\+=\\s*1'],
    FORMULA: ['\\bidle\\s*:?=\\s*\\('],
    PICK: [
      { when: 'return len\\(tasks\\)', then: ['return\\s+(?:len\\(tasks\\)|tasks\\.length)'] },
      { when: 'return idle', then: ['return\\s+idle\\b'] },
    ],
  },
  'prep-design-find-median-from-data-stream': {
    INIT: ['self\\.low,\\s*self\\.high', 'PriorityQueue<Integer>\\s*low', 'lo\\s+maxH'],
    ADD: [
      'heap\\.Push\\(&m\\.lo,\\s*num\\)',
      'heappush\\(self\\.low,\\s*-value\\)',
      'low\\.add\\(value\\)',
    ],
    MOVE: [
      'heap\\.Push\\(&m\\.hi,\\s*heap\\.Pop\\(&m\\.lo\\)\\)',
      'heappush\\(self\\.high,\\s*-heapq\\.heappop\\(self\\.low\\)\\)',
      'high\\.add\\(low\\.remove\\(\\)\\)',
    ],
    REBALANCE: [
      'heap\\.Push\\(&m\\.lo,\\s*heap\\.Pop\\(&m\\.hi\\)\\)',
      'heappush\\(self\\.low,\\s*-heapq\\.heappop\\(self\\.high\\)\\)',
      'low\\.add\\(high\\.remove\\(\\)\\)',
    ],
    MEDIAN: [
      'return\\s+float64\\(m\\.lo\\[0\\]\\+m\\.hi\\[0\\]\\)',
      'return\\s+\\(-self\\.low\\[0\\]\\s*\\+\\s*self\\.high\\[0\\]\\)',
      'return\\s+\\(\\(long\\)\\s*low\\.element\\(\\)\\s*\\+\\s*high\\.element\\(\\)\\)',
    ],
    DONE: [
      'return\\s+float64\\(m\\.lo\\[0\\]\\+m\\.hi\\[0\\]\\)',
      'return\\s+\\(-self\\.low\\[0\\]\\s*\\+\\s*self\\.high\\[0\\]\\)',
      'return\\s+\\(\\(long\\)\\s*low\\.element\\(\\)\\s*\\+\\s*high\\.element\\(\\)\\)',
    ],
  },
  'prep-design-load-balancer': {
    INIT: [
      'loadBalancer\\{servers:\\s*append',
      'self\\.servers,\\s*self\\.index\\s*=\\s*list\\(servers\\),\\s*0',
      'this\\.servers\\s*=\\s*new ArrayList<>\\(servers\\)',
    ],
    NEXT: ['return\\s+server,\\s*true', 'return\\s+server\\b', 'return\\s+server;'],
    ADD: [
      'lb\\.servers\\s*=\\s*append\\(lb\\.servers,\\s*server\\)',
      'self\\.servers\\.append\\(server\\)',
      'servers\\.add\\(server\\)',
    ],
    REMOVE: [
      {
        when: 'before the cursor',
        then: [
          '^\\s*lb\\.index--',
          '^\\s*self\\.index\\s*-=\\s*1',
          'if\\s*\\(position\\s*<\\s*index\\)\\s*index--',
        ],
      },
      'lb\\.servers\\s*=\\s*append\\(lb\\.servers\\[:i\\]',
      'self\\.servers\\.pop\\(position\\)',
      '^\\s*servers\\.remove\\(position\\)',
    ],
    DONE: ['return\\s+server,\\s*true', 'return\\s+server\\b'],
  },
  'prep-design-stock-price-fluctuation': {
    INIT: [
      'return\\s+StockPrice\\{records:',
      'self\\.prices(?::[^=]*)?\\s*=\\s*\\{\\}',
      'prices\\s*=\\s*new\\s+HashMap',
    ],
    UPDATE: [
      'sp\\.records\\[timestamp\\]\\s*=\\s*price',
      'self\\.prices\\[timestamp\\]\\s*=\\s*price',
      'prices\\.put\\(timestamp, price\\)',
    ],
    MAX: [
      {
        when: '\\bghost',
        then: [
          'heap\\.Pop\\(sp\\.maxH\\)',
          'heapq\\.heappop\\(self\\.max_heap\\)',
          'maxHeap\\.poll\\(\\)',
        ],
      },
      'return\\s*\\(\\*sp\\.maxH\\)\\[0\\]\\[0\\]',
      'return\\s+-self\\.max_heap\\[0\\]\\[0\\]',
      'return\\s+maxHeap\\.peek\\(\\)\\[0\\]',
    ],
    MIN: [
      {
        when: '\\bghost',
        then: [
          'heap\\.Pop\\(sp\\.minH\\)',
          'heapq\\.heappop\\(self\\.min_heap\\)',
          'minHeap\\.poll\\(\\)',
        ],
      },
      'return\\s*\\(\\*sp\\.minH\\)\\[0\\]\\[0\\]',
      'return\\s+self\\.min_heap\\[0\\]\\[0\\]',
      'return\\s+minHeap\\.peek\\(\\)\\[0\\]',
    ],
    CURRENT: [
      'return\\s+sp\\.records\\[sp\\.latestTime\\]',
      'return\\s+self\\.prices\\[self\\.latest\\]',
      'prices\\.get\\(latest\\)',
    ],
    DONE: [
      'return\\s+sp\\.records\\[sp\\.latestTime\\]',
      'return\\s+self\\.prices\\[self\\.latest\\]',
      'prices\\.get\\(latest\\)',
    ],
  },
  'prep-hash-maps-find-k-closest-to-center': {
    INIT: [
      'cp\\s*:=\\s*append\\(',
      'cp\\s*=\\s*list\\(pairs\\)',
      'int\\[\\]\\[\\]\\s*cp\\s*=\\s*new\\s+int\\[pairs\\.length\\]',
    ],
    PASS: ['sort\\.Slice\\(', 'cp\\.sort\\(', 'Arrays\\.sort\\(cp'],
    COMPARE: ['sort\\.Slice\\(', 'cp\\.sort\\(', 'Arrays\\.sort\\(cp'],
    NEWMIN: ['sort\\.Slice\\(', 'cp\\.sort\\(', 'Arrays\\.sort\\(cp'],
    SWAP: ['sort\\.Slice\\(', 'cp\\.sort\\(', 'Arrays\\.sort\\(cp'],
    LOCK: ['sort\\.Slice\\(', 'cp\\.sort\\(', 'Arrays\\.sort\\(cp'],
    SLICE: ['return\\s+cp\\[:k\\]', 'return\\s+Arrays\\.copyOfRange\\(cp,\\s*0,\\s*k\\)'],
  },
  'prep-intervals-weighted-job-scheduler': {
    SORT: ['sort\\.Slice\\(', '=\\s*sorted\\(jobs', 'Arrays\\.sort\\('],
    BASE: ['dp\\[0\\]\\s*='],
    CONSIDER: ['profit\\s*(:=|=)\\s*sorted(_jobs)?\\[i\\]'],
    SEARCH: ['jobs\\[mid\\].*<=.*jobs\\[idx\\]'],
    TAKE: ['profit\\s*\\+=\\s*dp\\[prev\\]'],
    DECIDE: ['dp\\[i\\s*-\\s*1\\]\\s*>\\s*profit'],
    DONE: ['return\\s+dp\\[n\\s*-\\s*1\\]'],
  },
  'prep-linked-lists-delete-node': {
    INIT: ['func\\s+deleteNode\\(', 'def\\s+deleteNode\\(', 'void\\s+deleteNode\\('],
    INSPECT: ['node\\.[Vv]al\\s*=\\s*node\\.[Nn]ext\\.[Vv]al'],
    COPY: ['node\\.[Vv]al\\s*=\\s*node\\.[Nn]ext\\.[Vv]al'],
    SKIP: ['node\\.[Nn]ext\\s*=\\s*node\\.[Nn]ext\\.[Nn]ext'],
  },
  'prep-linked-lists-find-node': {
    INIT: ['(for|while)\\s*\\(?\\s*head\\s*(!=|is not)\\s*(nil|None|null)'],
    VISIT: ['head\\.[Vv]al\\s*==\\s*val\\b'],
    ADVANCE: ['head\\s*=\\s*head\\.[Nn]ext'],
    FOUND: ['return\\s+head\\b'],
    DONE: ['return\\s+(nil|None|null)\\b'],
  },
  'prep-linked-lists-reverse-nodes-in-k-group': {
    INIT: [
      'dummy\\s*:=\\s*&ListNode\\{Next:\\s*head\\}',
      'dummy\\s*=\\s*ListNode\\(next=head\\)',
      'dummy\\s*=\\s*new ListNode\\(\\)',
    ],
    COUNT: ['\\bkth\\s*=\\s*kth\\.(Next|next)\\b'],
    GROUP: ['(groupNext|group_next)\\s*(:=|=)\\s*kth\\.(Next|next)\\b'],
    REVERSE: ['cur\\.(Next|next)\\s*=\\s*prev\\b'],
    RELINK: ['(groupPrev|group_prev)\\.(Next|next)\\s*=\\s*kth\\b'],
    STOP: ['return\\s+dummy\\.(Next|next)\\b'],
  },
  'prep-matrices-rotate-matrix-by-90-degrees': {
    INIT: ['n\\s*:=\\s*len\\(mat\\)', 'n\\s*=\\s*len\\(mat\\)', 'int\\s+n\\s*=\\s*mat\\.length'],
    RING: [
      'i\\s*:=\\s*0;\\s*i\\s*<\\s*n\\s*/\\s*2',
      'range\\(n\\s*//\\s*2\\)',
      'int\\s+i\\s*=\\s*0;\\s*i\\s*<\\s*n\\s*/\\s*2',
    ],
    SAVE: ['tmp\\s*:=\\s*mat\\[i\\]\\[j\\]', 'tmp\\s*=\\s*mat\\[i\\]\\[j\\]'],
    MOVE: [
      {
        when: 'Top gets',
        then: ['mat\\[i\\]\\[j\\]\\s*=\\s*mat\\[n\\s*-\\s*j\\s*-\\s*1\\]\\[i\\]'],
      },
      {
        when: 'Left gets',
        then: [
          'mat\\[n\\s*-\\s*j\\s*-\\s*1\\]\\[i\\]\\s*=\\s*mat\\[n\\s*-\\s*i\\s*-\\s*1\\]\\[n\\s*-\\s*j\\s*-\\s*1\\]',
        ],
      },
      {
        when: 'Bottom gets',
        then: [
          'mat\\[n\\s*-\\s*i\\s*-\\s*1\\]\\[n\\s*-\\s*j\\s*-\\s*1\\]\\s*=\\s*mat\\[j\\]\\[n\\s*-\\s*i\\s*-\\s*1\\]',
        ],
      },
      { when: 'Right gets', then: ['mat\\[j\\]\\[n\\s*-\\s*i\\s*-\\s*1\\]\\s*=\\s*tmp'] },
    ],
    DONE: ['^\\}\\s*$', 'mat\\[j\\]\\[n\\s*-\\s*i\\s*-\\s*1\\]\\s*=\\s*tmp'],
  },
  'prep-stacks-queues-basic-calculator': {
    INIT: [
      'res,\\s*sign\\s*:=\\s*0,\\s*1',
      'res,\\s*sign\\s*=\\s*0,\\s*1',
      'long res = 0,\\s*sign = 1;',
    ],
    PUSH: [
      'append\\(stack,\\s*res,\\s*sign\\)',
      'stack\\.append\\(res\\)',
      'stack\\.push\\(res\\)',
    ],
    NUM: ['res\\s*\\+=\\s*sign\\s*\\*\\s*num'],
    SIGN: [
      { when: "Saw '\\+'", then: ['^\\s*sign\\s*=\\s*1\\b', '^\\s*sign\\s*=\\s*opSign\\b'] },
      {
        when: "Saw '[-\u2212]'",
        then: ['^\\s*sign\\s*=\\s*-1\\b', '^\\s*opSign\\s*=\\s*-1\\b'],
      },
    ],
    POP: [
      'res\\s*=\\s*prevRes\\s*\\+\\s*prevSign\\s*\\*\\s*res',
      'res\\s*=\\s*prev_res\\s*\\+\\s*prev_sign\\s*\\*\\s*res',
    ],
    DONE: ['return\\s+res\\b'],
    SKIP: ['^\\s*for\\s*\\(?\\s*(?:int\\s+)?i\\s*:?=\\s*0\\s*;|^\\s*while\\s+i\\s*<\\s*n\\s*:'],
  },
  'prep-strings-find-repeated-substrings-size-k': {
    INIT: [
      'seen\\s*:=\\s*map\\[string\\]int\\{\\}',
      'seen\\s*=\\s*\\{\\}',
      'seen\\s*=\\s*new HashMap',
    ],
    WINDOW: [
      'sub\\s*:=\\s*s\\[i\\s*:\\s*i\\+k\\]',
      'sub\\s*=\\s*b\\[i:i\\s*\\+\\s*k\\]',
      'Arrays\\.copyOfRange\\(b,\\s*i,\\s*i\\s*\\+\\s*k\\)',
    ],
    TALLY: [
      'seen\\[sub\\]\\+\\+',
      'seen\\[sub\\]\\s*=\\s*seen\\.get\\(sub,\\s*0\\)\\s*\\+\\s*1',
      'seen\\.put\\(key,\\s*c\\)',
    ],
    REPEAT: ['append\\(out,\\s*sub\\)', 'out\\.append\\(sub\\)', 'out\\.add\\(sub\\)'],
    DONE: ['return\\s+out\\b'],
  },
  'prep-strings-minimum-add-to-make-parentheses-valid': {
    INIT: ['open,\\s*close\\s*:=\\s*0,\\s*0', 'open_\\s*=\\s*0', 'int\\s+open\\s*=\\s*0'],
    OPEN: ['open_?\\+\\+', 'open_\\s*\\+=\\s*1'],
    MATCH: ['open_?--', 'open_\\s*-=\\s*1'],
    CLOSE: ['close\\+\\+', 'close\\s*\\+=\\s*1'],
    DONE: ['return\\s+open_?\\s*\\+\\s*close'],
  },
  'prep-arrays-max-product-of-subarray--brute-force-subarray-products': {
    INIT: ['\\bbest\\s*:?=\\s*nums\\[0\\]'],
    START: ['\\bproduct\\s*:?=\\s*1\\b'],
    MUL: ['product\\s*\\*=\\s*nums\\[end\\]'],
    BEST: ['^\\s*best\\s*=\\s*product\\b'],
    DONE: ['return\\s+best\\b'],
  },
  'prep-arrays-remove-duplicates-in-place--seen-set-compaction': {
    INIT: ['\\bseen\\s*:?=\\s*(?:make\\(|set\\(\\)|new\\s)'],
    SKIP: [
      'found\\s*:?=\\s*seen\\[value\\]',
      'if\\s+value\\s+in\\s+seen',
      '!seen\\.add\\(value\\)',
    ],
    ADD: ['seen\\[value\\]\\s*=\\s*struct', 'seen\\.add\\(value\\)'],
    WRITE: ['nums\\[write(?:\\+\\+)?\\]\\s*=\\s*value'],
    DONE: ['return\\s+write\\b'],
  },
  'imp-17-maximal-network-rank--adjacency-matrix-rank': {
    INIT: ['^\\s*degree\\s*:?=\\s*(?:make\\(|\\[0\\])', 'int\\[\\]\\s*degree\\s*=\\s*new\\s+int'],
    ROAD: ['^\\s*degree\\[left\\]\\s*(?:\\+\\+|\\+=\\s*1)'],
    PAIR: [
      { when: 'is true', then: ['^\\s*rank\\s*--'] },
      '\\brank\\s*:?=\\s*degree\\[left\\]\\s*\\+\\s*degree\\[right\\]',
    ],
    BEST: ['^\\s*best\\s*=\\s*(?:rank\\b|max\\(|Math\\.max\\()'],
    DONE: ['^\\s*return\\s+best\\b'],
  },
  'imp-3-remove-invalid-parentheses--stack-index-filter': {
    INIT: [
      'removeLeft,\\s*removeRight\\s*:=\\s*0,\\s*0',
      '^\\s*remove_left\\s*=\\s*0',
      'int\\s+removeLeft\\s*=\\s*0',
    ],
    OPEN: ['^\\s*removeLeft\\+\\+', '^\\s*remove_left\\s*\\+=\\s*1'],
    MATCH: ['^\\s*removeLeft--', '^\\s*remove_left\\s*-=\\s*1'],
    EXTRA: ['^\\s*removeRight\\+\\+', '^\\s*remove_right\\s*\\+=\\s*1'],
    START: ['^\\s*search\\((?:s,\\s*)?0,\\s*0,\\s*(?:removeLeft|remove_left)'],
    PRUNE: [['(?:left|removeLeft)\\s*\\+\\s*(?:right|removeRight)\\s*>', '^\\s*return;?\\s*$']],
    ADD: ['results\\[string\\(path\\)\\]\\s*=', 'results\\.add\\('],
    DEAD: [['results\\[string\\(path\\)\\]\\s*=|results\\.add\\(', '^\\s*return;?\\s*$']],
    DROP: [
      { when: 'removeLeft = \\d+ > 0', then: ['search\\(.*(?:removeL|l)eft\\s*-\\s*1'] },
      { when: 'removeRight = \\d+ > 0', then: ['search\\(.*(?:removeR|r)ight\\s*-\\s*1'] },
    ],
    KEEP: [
      { when: "= '\\(' on the path", then: ['search\\(.*balance\\s*\\+\\s*1'] },
      { when: 'can close', then: ['search\\(.*balance\\s*-\\s*1'] },
      {
        when: 'is a letter',
        then: [
          'search\\((?:s,\\s*)?index\\s*\\+\\s*1,\\s*balance,\\s*(?:removeL|l)eft,\\s*(?:removeR|r)ight[,)]',
        ],
      },
    ],
    BLOCK: ['if\\s*\\(?balance(?:\\s*>\\s*0)?\\)?\\s*[:{]'],
    DONE: ['^\\s*return\\s+answer;?\\s*$', 'return\\s+sorted\\(results\\)'],
  },
  'imp-68-longest-string-chain--pairwise-predecessor-dynamic-programming': {
    INIT: [
      'ordered\\s*:=\\s*append\\(',
      'ordered\\s*=\\s*sorted\\(words',
      'String\\[\\]\\s+ordered\\s*=\\s*words\\.clone\\(\\)',
    ],
    START: ['^\\s*dp\\[current\\]\\s*=\\s*1;?\\s*$', 'for\\s+current\\s+in\\s+range'],
    LENGTH: [
      'len\\(ordered\\[previous\\]\\)\\s*\\+\\s*1|ordered\\[previous\\]\\.length\\(\\)\\s*\\+\\s*1',
    ],
    REJECT: ['^\\s*return\\s+(?:false|False);?\\s*$'],
    EXTEND: [
      '^\\s*dp\\[current\\]\\s*=\\s*dp\\[previous\\]\\s*\\+\\s*1',
      'dp\\[current\\]\\s*=\\s*(?:Math\\.)?max\\(dp\\[current\\]',
    ],
    NOGAIN: [
      'dp\\[current\\]\\s*=\\s*(?:Math\\.)?max\\(dp\\[current\\]',
      'if\\s+dp\\[previous\\]\\s*\\+\\s*1\\s*>\\s*dp\\[current\\]',
    ],
    BEST: [
      'best\\s*=\\s*(?:Math\\.)?max\\(best,\\s*dp\\[current\\]\\)',
      { when: 'new best', then: ['^\\s*best\\s*=\\s*dp\\[current\\]'] },
      'if\\s+dp\\[current\\]\\s*>\\s*best',
    ],
    DONE: ['^\\s*return\\s+best;?\\s*$'],
  },
  'imp-85-valid-palindrome-iii--interval-minimum-deletions-dp': {
    INIT: [
      '^\\s*deletions\\s*:=\\s*make\\(',
      '^\\s*deletions\\s*=\\s*\\[\\[0\\]',
      'int\\[\\]\\[\\]\\s+deletions\\s*=\\s*new\\b',
    ],
    MATCH: [
      '^\\s*deletions\\[left\\]\\[right\\]\\s*=\\s*deletions\\[left\\s*\\+\\s*1\\]\\[right\\s*-\\s*1\\]',
    ],
    MISS: [
      {
        when: 'Delete the left end',
        then: [
          '^\\s*deletions\\[left\\]\\[right\\]\\s*=\\s*removeLeft\\s*\\+\\s*1',
          '^\\s*deletions\\[left\\]\\[right\\]\\s*=\\s*1\\s*\\+\\s*(?:Math\\.)?min\\(',
        ],
      },
      '^\\s*deletions\\[left\\]\\[right\\]\\s*=\\s*removeRight\\s*\\+\\s*1',
      '^\\s*deletions\\[left\\]\\[right\\]\\s*=\\s*1\\s*\\+\\s*(?:Math\\.)?min\\(',
    ],
    DONE: ['^\\s*return\\s+n\\s*==\\s*0\\s*(?:\\|\\||or)'],
  },
  'union-find--prim-cut-scan': {
    INIT: ['^\\s*(?:boolean\\[\\] )?in_?[Ff]orest :?= '],
    SKIP: ['^\\s*if \\(?in_?[Ff]orest\\[start\\]'],
    START: ['^\\s*in_?[Ff]orest\\[start\\] = [Tt]rue'],
    SCAN: ['^\\s*(?:int )?best :?= -1'],
    CUT_BEST: ['^\\s*best = (?:i|index);?\\s*$'],
    CUT_WORSE: ['^\\s*if \\(?best == -1 (?:\\|\\||or) '],
    STUCK: ['^\\s*if \\(?best == -1\\)?:?\\s*\\{?\\s*$'],
    PICK: ['^\\s*chosen\\[best\\] = [Tt]rue'],
    REPORT: ['sort\\.SliceStable\\(order', '^\\s*by_weight = sorted', '^\\s*Arrays\\.sort\\(order'],
    APPEND: [
      '^\\s*mst = append\\(mst',
      '^\\s*mst = \\[edges\\[index\\]',
      '^\\s*mst\\.add\\(edges\\[i\\]\\)',
    ],
    DONE: ['^\\s*return (?:mst, total|mst, sum|new Object)'],
  },
};
