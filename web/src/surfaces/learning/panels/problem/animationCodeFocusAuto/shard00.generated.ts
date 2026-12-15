/**
 * Code-focus patterns for the prep-tier problem library, shard 00 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-0-02-clone-graph': {
    INIT: [
      { when: 'src is null', then: ['if\\s*\\(?\\s*src\\s*(?:==\\s*nil|is\\s+None|==\\s*null)'] },
      '\\bmemo(?::[^=]*)?\\s*:?=\\s*(?:make\\(|\\{\\}|new\\s)',
    ],
    ENTER: ['\\bcopy\\s*:?=\\s*(?:&|new\\s+)?GraphNode[({]'],
    DESCEND: [
      '\\bcopy\\.[nN]eighbors\\s*(?:=\\s*append\\(|\\.(?:append|add)\\().*_?bt_?[cC]lone_?[gG]raph\\(nb',
    ],
    MEMO: [
      'if\\s*\\(?\\s*(?:c,\\s*ok\\s*:=\\s*memo\\[n\\];\\s*ok|n\\s+in\\s+memo|existing\\s*!=\\s*null)',
    ],
    RETURN: ['\\bcopy\\.[nN]eighbors\\s*(?:=\\s*append\\(|\\.(?:append|add)\\()'],
    DONE: [
      { when: '\\bempty\\b|\\bnull\\b', then: ['^\\s*return\\s+(?:nil|None|null)\\b'] },
      'return\\s+_?bt_?[cC]lone_?[gG]raph\\(\\s*src\\b',
    ],
  },
  'imp-13-robot-room-cleaner': {
    INIT: ['\\bvis\\b[^=]*:?=\\s*(?:map\\[|set\\(\\)|new HashSet)'],
    CLEAN: ['robot\\.[cC]lean\\(\\)'],
    MOVE: ['(?:btCleanRoom|_bt_clean_room)\\(robot,.*\\bnr,\\s*nc,\\s*nd\\)'],
    WALL: ['^\\s*if\\b.*robot\\.[mM]ove\\(\\)'],
    SKIP: ['^\\s*if\\b.*robot\\.[mM]ove\\(\\)'],
    BACKTRACK: ['^\\s*robot\\.[mM]ove\\(\\);?\\s*$'],
    DONE: ['(?:btCleanRoom|_bt_clean_room)\\(robot,.*\\b0,\\s*0,\\s*0\\)'],
  },
  'imp-17-maximal-network-rank': {
    INIT: ['\\bdeg\\s*:?=\\s*(?:make\\(|\\[0\\])', 'int\\[\\]\\s*deg\\s*=\\s*new\\s+int'],
    DEGREE: ['\\bdeg\\[u\\]\\s*(?:\\+\\+|\\+=\\s*1)'],
    PAIR: [
      { when: 'directly connected, so subtract', then: ['^\\s*rank\\s*(?:--|-=\\s*1)'] },
      '\\brank\\s*:?=\\s*deg\\[i\\]\\s*\\+\\s*deg\\[j\\]',
    ],
    BEST: ['\\bres\\s*=\\s*rank\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-57-check-if-an-original-string-exists-given-two-enc': {
    INIT: ['\\bmemo\\s*(?::=\\s*map\\[|=\\s*\\{\\}|=\\s*new HashMap)'],
    GOAL: ['^\\s*return diff == 0;?$'],
    END: ['^\\s*return diff == 0;?$'],
    MEMO: ['^\\s*return\\s+(?:v|memo\\[key\\]|cached);?\\s*$'],
    VISIT: [
      {
        when: "s1\\[\\d+\\] = '\\d' is a digit",
        then: ['^\\s*if\\s*\\(?\\s*i < m (?:&&|and) s1(?:\\[i\\]|\\.charAt\\(i\\))'],
      },
      {
        when: "s2\\[\\d+\\] = '\\d' is a digit",
        then: ['\\b(?:else if|elif)\\s*\\(?\\s*j < n (?:&&|and) s2(?:\\[j\\]|\\.charAt\\(j\\))'],
      },
      {
        when: 'diff > 0, so',
        then: ['res\\s*=\\s*(?:btPossiblyEquals|bt)\\(.*\\bj\\s*\\+\\s*1,\\s*diff\\s*-\\s*1\\b'],
      },
      {
        when: 'diff < 0, so',
        then: [
          'res\\s*=\\s*(?:btPossiblyEquals|bt)\\(.*\\bi\\s*\\+\\s*1,\\s*j,\\s*diff\\s*\\+\\s*1\\b',
        ],
      },
      {
        when: 'both sides show a letter',
        then: ['res\\s*=\\s*s1(?:\\[i\\]|\\.charAt\\(i\\))\\s*=='],
      },
      {
        when: 'no branch applies',
        then: ['^\\s*(?:boolean\\s+)?res\\s*:?=\\s*(?:false|False)\\b'],
      },
    ],
    TRY: [
      {
        when: "^Read s1's run",
        then: [
          '^\\s*if\\s*\\(?\\s*(?:btPossiblyEquals|bt)\\(.*\\bp\\s*\\+\\s*1,\\s*j,\\s*diff\\s*\\+\\s*num\\b',
        ],
      },
      {
        when: "^Read s2's run",
        then: [
          '^\\s*if\\s*\\(?\\s*(?:btPossiblyEquals|bt)\\(.*\\bi,\\s*p\\s*\\+\\s*1,\\s*diff\\s*-\\s*num\\b',
        ],
      },
    ],
    STATE: ['^\\s*memo(?:\\[k(?:ey)?\\]\\s*=\\s*res|\\.put\\(k, res\\))'],
    DONE: ['^\\s*return\\s+(?:btPossiblyEquals|bt)\\((?:s1, s2, )?0, 0, 0\\b'],
  },
  'imp-58-climbing-stairs': {
    INIT: ['if\\s*\\(?\\s*n\\s*<=\\s*2\\b'],
    BASE: ['prev,\\s*cur\\s*:?=\\s*1,\\s*2|long\\s+prev\\s*=\\s*1'],
    FILL: ['prev,\\s*cur\\s*=\\s*cur,|\\bnext\\s*=\\s*prev\\s*\\+\\s*cur'],
    DONE: [{ when: '^Return n = ', then: ['^\\s*return\\s+n\\b'] }, 'return\\s+cur\\b'],
  },
  'imp-71-maximal-square': {
    INIT: ['\\bdp\\s*:?=\\s*(?:make|\\[\\[|new)'],
    EDGE: ['\\bside\\s*:?=\\s*(?:Math\\.)?min\\('],
    ZERO: ["if\\s*\\(?\\s*matrix\\[r\\s*-\\s*1\\]\\[c\\s*-\\s*1\\]\\s*==\\s*'1'"],
    FILL: ['\\bside\\s*:?=\\s*(?:Math\\.)?min\\('],
    DONE: ['return\\s+res\\s*\\*\\s*res\\b'],
  },
  'prep-design-amount-of-new-area-painted-each-day': {
    INIT: [
      'jump\\s*:=\\s*make\\(\\[\\]int',
      '^\\s*jump\\s*=\\s*\\[0\\]',
      'int\\[\\]\\s+jump\\s*=\\s*new\\s+int',
    ],
    PAINT: [
      { when: 'No bare cell', then: ['\\bjump\\[(?:i|position)\\]\\s*=\\s*(?:r|end)\\b'] },
      'cnt\\+\\+',
      'added\\s*\\+=\\s*1',
      'result\\[day\\]\\+\\+',
    ],
    DONE: ['return\\s+res\\b', 'return\\s+result\\b'],
  },
  'prep-design-lru-cache': {
    INIT: [
      'LRUCache\\{cap:\\s*capacity,\\s*cache:\\s*map\\[int\\]\\*node\\{\\}',
      'self\\.values\\s*=\\s*OrderedDict\\(\\)',
      'values\\s*=\\s*new LinkedHashMap<>\\(capacity',
    ],
    PUT: [
      '^\\s*c\\.addHead\\(n\\)\\s*$',
      'self\\.values\\[key\\]\\s*=\\s*value',
      'values\\.put\\(key,\\s*value\\)',
    ],
    GET: [
      {
        when: 'hit|MRU',
        then: [
          'c\\.moveHead\\(n\\)',
          'self\\.values\\.move_to_end\\(key\\)',
          'values\\.getOrDefault\\(key,\\s*-1\\)',
        ],
      },
      {
        when: 'not in map|return -1',
        then: ['return\\s+-1\\b', 'values\\.getOrDefault\\(key,\\s*-1\\)'],
      },
    ],
    EVICT: [
      'delete\\(c\\.cache,\\s*lru\\.key\\)',
      'self\\.values\\.popitem\\(last=False\\)',
      'values\\.remove\\(oldest\\)',
    ],
    DONE: ['type\\s+LRUCache\\s+struct\\s*\\{', '^class\\s+LRUCache:', 'class\\s+LRUCache\\s*\\{'],
  },
  'prep-hash-maps-find-year-with-most-population': {
    INIT: [
      'delta\\s*:=\\s*make\\(map\\[int\\]int\\)',
      'delta\\s*=\\s*\\{\\}',
      'Map<Integer,\\s*Integer>\\s*delta\\s*=\\s*new\\s+HashMap',
    ],
    BIRTH: [
      'delta\\[birth\\]\\+\\+',
      'delta\\[birth\\]\\s*=\\s*delta\\.get\\(birth,\\s*0\\)\\s*\\+\\s*1',
      'delta\\.merge\\(birth,\\s*1,\\s*Integer::sum\\)',
    ],
    DEATH: [
      'delta\\[death\\+1\\]--',
      'delta\\[death \\+ 1\\]\\s*=\\s*delta\\.get\\(death \\+ 1,\\s*0\\)\\s*-\\s*1',
      'delta\\.merge\\(death \\+ 1,\\s*-1,\\s*Integer::sum\\)',
    ],
    SORT: [
      'sort\\.Ints\\(yearKeys\\)',
      'year_keys\\s*=\\s*sorted\\(delta\\.keys\\(\\)\\)',
      'Collections\\.sort\\(yearKeys\\)',
    ],
    PEAK: ['bestYear\\s*=\\s*yr', 'best_year\\s*=\\s*yr'],
    STEP: ['pop\\s*\\+=\\s*delta\\[yr\\]', 'pop\\s*\\+=\\s*delta\\.get\\(yr\\);'],
    DONE: ['return\\s+bestYear\\b', 'return\\s+best_year\\b'],
  },
  'prep-hash-maps-remove-duplicate-contacts': {
    INIT: ['parent\\s*:?=\\s*make\\(map', 'parent.*=\\s*\\{\\}', 'parent\\s*=\\s*new\\s+HashMap'],
    CLAIM_CONTACT: [
      'parent\\[c\\.ID\\]\\s*=\\s*c\\.ID',
      'parent\\[c\\.id\\]\\s*=\\s*c\\.id',
      'parent\\.put\\(c\\.id,\\s*c\\.id\\)',
    ],
    OWN_EMAIL: [
      'emailOwner\\[e\\]\\s*=\\s*c\\.ID',
      'email_owner\\[e\\]\\s*=\\s*c\\.id',
      'emailOwner\\.put\\(e,\\s*c\\.id\\)',
    ],
    UNION: [
      'union\\(c\\.ID,\\s*owner\\)',
      'union\\(c\\.id,\\s*email_owner\\[e\\]\\)',
      'union\\(c\\.id,\\s*emailOwner\\.get\\(e\\)\\)',
    ],
    KEEP: [
      'append\\(out,\\s*byID\\[root\\]\\)',
      'out\\.append\\(',
      'out\\.add\\(byID\\.get\\(root\\)\\)',
    ],
    SKIP: ['\\bcontinue\\b'],
    DONE: ['return\\s+out\\b'],
  },
  'prep-intervals-count-intervals-range': {
    INIT: ['rangeSum\\s*:?=\\s*0\\b', 'range_sum\\s*=\\s*0\\b'],
    SORTED: ['sort\\.Slice\\(', 'sorted_ins\\s*=\\s*sorted\\(', 'Arrays\\.sort\\('],
    OPEN: [
      'start\\s*:?=\\s*sorted\\[i\\]\\.Start',
      'start\\s*=\\s*sorted_ins\\[i\\]\\[0\\]',
      'start\\s*=\\s*sorted\\[i\\]\\[0\\]',
    ],
    MERGE: [
      'end\\s*=\\s*sorted\\[j\\]\\.End',
      'end\\s*=\\s*sorted_ins\\[j\\]\\[1\\]',
      'end\\s*=\\s*sorted\\[j\\]\\[1\\]',
    ],
    STOP: [
      'sorted\\[j\\]\\.Start\\s*<=\\s*end\\s*\\+\\s*1',
      'sorted_ins\\[j\\]\\[0\\]\\s*<=\\s*end\\s*\\+\\s*1',
      'sorted\\[j\\]\\[0\\]\\s*<=\\s*end\\s*\\+\\s*1',
    ],
    COUNT: [
      'rangeSum\\s*\\+=\\s*end\\s*-\\s*start\\s*\\+\\s*1',
      'range_sum\\s*\\+=\\s*end\\s*-\\s*start\\s*\\+\\s*1',
    ],
    DONE: ['return\\s+rangeSum\\b', 'return\\s+range_sum\\b'],
  },
  'prep-intervals-draw-skyline': {
    INIT: [
      'heights\\s*:=\\s*map\\[int\\]int\\{0:\\s*1\\}',
      'heights\\s*=\\s*\\{0:\\s*1\\}',
      'heights\\.put\\(0L,\\s*1L\\)',
    ],
    ENTER: [
      'heights\\[-ev\\.Height\\]\\+\\+',
      'heights\\[-ev\\.height\\]\\s*=\\s*heights\\.get',
      'heights\\.merge\\(-ev\\.height',
    ],
    EMIT: [
      'res\\s*=\\s*append\\(res',
      'res\\.append\\(\\[ev\\.x',
      'res\\.add\\(new\\s+long\\[\\]\\{ev\\.x',
    ],
    SAME: ['newMax\\s*!=\\s*currMax', 'new_max\\s*!=\\s*curr_max'],
    LEAVE: [
      'heights\\[ev\\.Height\\]--',
      'heights\\[ev\\.height\\]\\s*-=\\s*1',
      'heights\\.get\\(ev\\.height\\)\\s*-\\s*1',
    ],
    DONE: ['return\\s+res\\b'],
  },
  'prep-linked-lists-copy-list-with-random-pointer': {
    INIT: [
      '\\bcur\\s*:=\\s*head\\b',
      '^\\s*cur\\s*=\\s*head\\s*$',
      'for\\s*\\(\\s*Node\\s+cur\\s*=\\s*head\\b',
    ],
    WEAVE: ['\\bcur\\.[nN]ext\\s*=\\s*clone\\b'],
    PASS2: [
      ['\\bcur\\.[nN]ext\\s*=\\s*clone\\b', '^\\s*cur\\s*=\\s*head\\b'],
      ['\\bcur\\.next\\s*=\\s*clone\\b', 'for\\s*\\(\\s*Node\\s+cur\\s*=\\s*head\\b'],
    ],
    RANDOM: [
      {
        when: 'has no Random',
        then: ['if\\s*\\(?\\s*cur\\.[rR]andom\\s*(?:!=\\s*(?:nil|null)|is\\s+not\\s+None)'],
      },
      '\\bcur\\.[nN]ext\\.[rR]andom\\s*=\\s*cur\\.[rR]andom\\.[nN]ext\\b',
    ],
    PASS3: ['\\bdummy\\s*:?=\\s*(?:&Node\\{\\}|Node\\(\\)|new\\s+Node\\()'],
    SPLIT: ['\\btail\\.[nN]ext\\s*=\\s*cur\\.[nN]ext\\b'],
    DONE: ['return\\s+dummy\\.[nN]ext\\b'],
  },
  'prep-linked-lists-insert-into-a-sorted-circular-linked-list': {
    INIT: ['prev,\\s*cur\\s*(:=|=)\\s*head,\\s*head\\.(Next|next)', '\\bprev\\s*=\\s*head\\b'],
    ADVANCE: ['prev,\\s*cur\\s*=\\s*cur,\\s*cur\\.(Next|next)', '\\bprev\\s*=\\s*cur\\b'],
    WRAP: ['prev\\.(Val|val)\\s*>\\s*cur\\.(Val|val)'],
    CASE1: ['prev\\.(Val|val)\\s*<=\\s*insertVal'],
    INSERT: ['prev\\.(Next|next)\\s*=\\s*node\\b'],
    CASE2: ['insertVal\\s*>=\\s*prev\\.(Val|val)'],
    CASE3: ['if\\s*\\(?\\s*prev\\s*(?:==|is)\\s*head\\b'],
  },
  'prep-math-base-26-encoding': {
    INIT: ['var\\s+out\\s*\\[\\]byte', 'out\\s*=\\s*bytearray\\(\\)', 'StringBuilder\\s+out'],
    DECR: ['n\\s*--', 'n\\s*-=\\s*1\\b'],
    DIGIT: ['out\\s*=\\s*append\\(', 'out\\.append\\('],
    DIV: ['n\\s*/=\\s*26', 'n\\s*//=\\s*26'],
    REVERSE: ['l\\s*<\\s*r', '\\.reverse\\(\\)'],
  },
  'prep-math-convert-decimal-to-base-n': {
    INIT: [
      'var\\s+out\\s*\\[\\]byte',
      'out\\s*:=\\s*make\\(\\[\\]byte',
      'out\\s*=\\s*\\[\\]',
      'StringBuilder\\s+out',
    ],
    DIVMOD: [
      'digits\\[n\\s*%\\s*base\\]',
      'digits\\[-\\(n\\s*%\\s*base\\)\\]',
      'digits\\.charAt\\(',
    ],
    COLLECTED: ['n\\s*>\\s*0'],
    SWAP: ['out\\[l\\],\\s*out\\[r\\]', 'out\\[left\\],\\s*out\\[right\\]', '\\.reverse\\(\\)'],
    DONE: ['string\\(out\\)', 'join\\(out\\)', 'out\\.toString\\(\\)', '\\.toString\\(\\)'],
    ZERO: ['^\\s*return \\"0\\";?$'],
    ABS: ['^\\s*n\\s*=\\s*-n;?$'],
  },
  'prep-matrices-print-matrix-in-spiral-order': {
    INIT: ['startR,\\s*startC\\s*:?=\\s*0,\\s*0', 'startR\\s*=\\s*0,\\s*startC\\s*=\\s*0'],
    TOP: [
      'append\\(res,\\s*mat\\[startR\\]\\[c\\]\\)',
      'res\\.append\\(mat\\[startR\\]\\[c\\]\\)',
      'res\\.add\\(mat\\[startR\\]\\[c\\]\\)',
    ],
    SHRINK: [
      { when: 'Top row', then: ['startR\\+\\+', 'startR\\s*\\+=\\s*1'] },
      { when: 'Right column', then: ['endC--', 'endC\\s*-=\\s*1'] },
      { when: 'Bottom row', then: ['endR--', 'endR\\s*-=\\s*1'] },
      { when: 'Left column', then: ['startC\\+\\+', 'startC\\s*\\+=\\s*1'] },
    ],
    RIGHT: [
      'append\\(res,\\s*mat\\[r\\]\\[endC\\]\\)',
      'res\\.append\\(mat\\[r\\]\\[endC\\]\\)',
      'res\\.add\\(mat\\[r\\]\\[endC\\]\\)',
    ],
    BOTTOM: [
      'append\\(res,\\s*mat\\[endR\\]\\[c\\]\\)',
      'res\\.append\\(mat\\[endR\\]\\[c\\]\\)',
      'res\\.add\\(mat\\[endR\\]\\[c\\]\\)',
    ],
    LEFT: [
      'append\\(res,\\s*mat\\[r\\]\\[startC\\]\\)',
      'res\\.append\\(mat\\[r\\]\\[startC\\]\\)',
      'res\\.add\\(mat\\[r\\]\\[startC\\]\\)',
    ],
    DONE: ['return\\s+res\\b'],
    GUARD: [
      { when: 'Re-check startR', then: ['^\\s*if\\s*\\(?\\s*startR\\s*<=\\s*endR\\b'] },
      { when: 'Re-check startC', then: ['^\\s*if\\s*\\(?\\s*startC\\s*<=\\s*endC\\b'] },
    ],
  },
  'prep-strings-group-anagrams': {
    INIT: [
      'groups\\s*:=\\s*map\\[',
      'groups\\s*=\\s*\\{\\}',
      'Map<String,\\s*List<String>>\\s*groups\\s*=\\s*new HashMap',
    ],
    PICK: [
      'for\\s+_,\\s*s\\s*:=\\s*range\\s+strs\\b',
      'for\\s+s\\s+in\\s+strs\\b',
      'for\\s*\\(\\s*String\\s+s\\s*:\\s*strs\\s*\\)',
    ],
    COUNT: ['cnt\\[.*\\]\\+\\+', 'cnt\\[idx\\]\\s*=\\s*\\(cnt\\[idx\\]\\s*\\+\\s*1\\)'],
    KEY: [
      'key\\s*:=\\s*string\\(cnt\\)',
      'key\\s*=\\s*bytes\\(cnt\\)',
      'String key\\s*=\\s*new String\\(cnt',
    ],
    NEW_GROUP: [
      'groups\\[key\\]\\s*=\\s*append\\(groups\\[key\\]',
      'groups\\.setdefault\\(key',
      'groups\\.computeIfAbsent\\(key',
    ],
    ADD: [
      'groups\\[key\\]\\s*=\\s*append\\(groups\\[key\\]',
      'groups\\.setdefault\\(key',
      'groups\\.computeIfAbsent\\(key',
    ],
    DONE: [
      'return\\s+out\\b',
      'return\\s+list\\(groups\\.values\\(\\)\\)',
      'return\\s+new ArrayList<>\\(groups\\.values\\(\\)\\)',
    ],
  },
  'prep-trees-find-leaves-of-binary-tree': {
    INIT: [
      'res\\s*:=\\s*\\[\\]\\[\\]int\\{\\}',
      'res\\s*:\\s*List',
      'List<List<Long>>\\s+res\\s*=\\s*new\\s+ArrayList',
    ],
    ENTER: ['\\bh\\s*(:=|=)\\s*dfs\\(node\\.[Ll]eft'],
    PLACE: [
      'res\\[h\\]\\s*=\\s*append\\(res\\[h\\]',
      'res\\[h\\]\\.append\\(',
      'res\\.get\\(h\\)\\.add\\(',
    ],
    DONE: [{ when: 'tree is empty', then: ['return\\s+-1\\b'] }, 'return\\s+res\\b'],
  },
  'prep-trees-lowest-common-ancestor-of-a-binary-tree': {
    INIT: [
      'root\\s*==\\s*(nil|null)\\s*\\|\\|\\s*root\\s*==\\s*p\\s*\\|\\|\\s*root\\s*==\\s*q',
      'root\\s+is\\s+None\\s+or\\s+root\\s+is\\s+p\\s+or\\s+root\\s+is\\s+q',
    ],
    VISIT: [
      'root\\s*==\\s*(nil|null)\\s*\\|\\|\\s*root\\s*==\\s*p\\s*\\|\\|\\s*root\\s*==\\s*q',
      'root\\s+is\\s+None\\s+or\\s+root\\s+is\\s+p\\s+or\\s+root\\s+is\\s+q',
    ],
    HIT: ['return\\s+root\\b'],
    SPLIT: [
      'left\\s*!=\\s*nil\\s*&&\\s*right\\s*!=\\s*nil',
      'left\\s*!=\\s*null\\s*&&\\s*right\\s*!=\\s*null\\s*\\?',
      'root\\s+if\\s+left\\s+and\\s+right',
    ],
    DONE: [
      { when: '\\bitself\\b', then: ['return\\s+root\\b'] },
      ['left\\s*!=\\s*nil\\s*&&\\s*right\\s*!=\\s*nil', 'return\\s+root\\b'],
      'return\\s+root\\s+if\\s+left\\s+and\\s+right\\s+else\\s+left\\s+or\\s+right',
      'left\\s*!=\\s*null\\s*&&\\s*right\\s*!=\\s*null\\s*\\?',
    ],
    NIL: ['return\\s+root\\b'],
    PASS: [
      {
        when: '[Bb]oth sides returned nil',
        then: [
          'return\\s+right\\b',
          'left\\s*!=\\s*null\\s*&&\\s*right\\s*!=\\s*null\\s*\\?',
          'return\\s+root\\s+if\\s+left\\s+and\\s+right\\s+else\\s+left\\s+or\\s+right',
        ],
      },
      {
        when: '[Oo]nly the left side',
        then: [
          'return\\s+left\\b',
          'left\\s*!=\\s*null\\s*&&\\s*right\\s*!=\\s*null\\s*\\?',
          'return\\s+root\\s+if\\s+left\\s+and\\s+right\\s+else\\s+left\\s+or\\s+right',
        ],
      },
      {
        when: '[Oo]nly the right side',
        then: [
          'return\\s+right\\b',
          'left\\s*!=\\s*null\\s*&&\\s*right\\s*!=\\s*null\\s*\\?',
          'return\\s+root\\s+if\\s+left\\s+and\\s+right\\s+else\\s+left\\s+or\\s+right',
        ],
      },
    ],
  },
  'prep-trees-lowest-common-ancestor-of-a-binary-tree-iii': {
    INIT: ['a,\\s*b\\s*(:=|=)\\s*p,\\s*q', 'a\\s*=\\s*p,\\s*b\\s*=\\s*q'],
    UP_A: [
      'a\\s*=\\s*a\\.Parent\\b',
      'a\\s*=\\s*\\(a\\s*==\\s*null\\)\\s*\\?\\s*q\\s*:\\s*a\\.parent',
      'a\\s*=\\s*q\\s+if\\s+a\\s+is\\s+None\\s+else\\s+a\\.parent',
    ],
    UP_B: [
      'b\\s*=\\s*b\\.Parent\\b',
      'b\\s*=\\s*\\(b\\s*==\\s*null\\)\\s*\\?\\s*p\\s*:\\s*b\\.parent',
      'b\\s*=\\s*p\\s+if\\s+b\\s+is\\s+None\\s+else\\s+b\\.parent',
    ],
    REDIRECT_B: [
      '^\\s*b\\s*=\\s*p\\b',
      'b\\s*=\\s*\\(b\\s*==\\s*null\\)\\s*\\?\\s*p\\s*:\\s*b\\.parent',
      'b\\s*=\\s*p\\s+if\\s+b\\s+is\\s+None\\s+else\\s+b\\.parent',
    ],
    REDIRECT_A: [
      'a\\s*=\\s*q\\b',
      'a\\s*=\\s*\\(a\\s*==\\s*null\\)\\s*\\?\\s*q\\s*:\\s*a\\.parent',
      'a\\s*=\\s*q\\s+if\\s+a\\s+is\\s+None\\s+else\\s+a\\.parent',
    ],
    MEET: ['return\\s+a\\b'],
  },
  'prep-trees-nary-tree-diameter': {
    INIT: ['max1,\\s*max2\\s*(:=|=)\\s*-1,\\s*-1', 'max1\\s*=\\s*-1,\\s*max2\\s*=\\s*-1'],
    VISIT: [
      'h\\s*:=\\s*getHeight\\(child\\)',
      'h\\s*=\\s*get_height\\(child\\)',
      'h\\s*=\\s*getHeight\\(child\\)',
    ],
    HEIGHT: ['h\\s*>\\s*max1'],
    THROUGH: [
      'max1\\s*>=\\s*0\\s*&&\\s*max2\\s*>=\\s*0',
      'max1\\s*>=\\s*0\\s+and\\s+max2\\s*>=\\s*0',
    ],
    RESOLVE: ['d\\s*>\\s*diameter'],
    DONE: ['return\\s+diameter\\b'],
  },
  'prep-trees-nary-tree-height': {
    INIT: ['height\\s*(:=|=)\\s*0'],
    ENTER: ['height\\s*(:=|=)\\s*0'],
    DESCEND: ['getHeight\\(child\\)', 'get_height\\(child\\)'],
    RETURN: ['return\\s+height\\s*\\+\\s*1'],
    UPDATE: ['height\\s*=\\s*h\\b'],
    KEEP: ['h\\s*>\\s*height'],
    DONE: ['return\\s+height\\s*\\+\\s*1'],
  },
  'imp-0-04-graph-traversal--iterative-frontier-traversals': {
    INIT: ['\\bvisited\\s*:?=\\s*(?:map|set\\(\\)|Collections)'],
    D_SEED: [
      'stack\\s*:=\\s*\\[\\]\\*GraphNode\\{src\\}',
      '^\\s*stack\\s*=\\s*\\[src\\]',
      'stack\\.push\\(src\\)',
    ],
    D_POP: ['\\bnode\\s*:?=\\s*stack'],
    D_SKIP: [
      [
        'if\\s*\\(?\\s*(?:visited\\[node\\]|id\\(node\\)\\s+in\\s+visited|!visited\\.add\\(node\\))',
        '\\bcontinue\\b',
      ],
    ],
    D_VISIT: [
      '^\\s*visited\\[node\\]\\s*=\\s*true',
      '^\\s*visited\\.add\\(id\\(node\\)\\)',
      'order\\.add\\(node\\.label\\)',
    ],
    D_PUSH: [
      'stack\\s*=\\s*append\\(stack,\\s*neighbor\\)|stack\\.append\\(neighbor\\)|stack\\.push\\(neighbor\\)',
    ],
    D_DONE: [
      [
        'stack\\s*=\\s*append\\(stack,\\s*neighbor\\)|stack\\.append\\(neighbor\\)|stack\\.push\\(neighbor\\)',
        '^\\s*return\\s+order\\b',
      ],
    ],
    B_INIT: [
      [
        'func graphTraversalBFS|def graph_traversal_bfs|graphTraversalBFS\\(GraphNode',
        'visited\\s*:=\\s*map|visited\\s*=\\s*\\{id\\(src\\)\\}|visited\\.add\\(src\\)',
      ],
    ],
    B_LEVEL: [
      'next\\s*:=\\s*\\[\\]\\*GraphNode\\{\\}',
      'next_frontier\\s*=\\s*\\[\\]',
      'List<GraphNode>\\s+next\\s*=',
    ],
    B_TAKE: [
      [
        'func graphTraversalBFS|def graph_traversal_bfs|graphTraversalBFS\\(GraphNode',
        'order\\s*=\\s*append\\(order,\\s*node\\.Label\\)|order\\.append\\(node\\.label\\)|order\\.add\\(node\\.label\\)',
      ],
    ],
    B_ADD: [
      'next\\s*=\\s*append\\(next,\\s*neighbor\\)',
      'next_frontier\\.append\\(neighbor\\)',
      '^\\s*next\\.add\\(neighbor\\)',
    ],
    B_SWAP: ['^\\s*frontier\\s*=\\s*next(?:_frontier)?\\b'],
    DONE: [['^\\s*frontier\\s*=\\s*next', '^\\s*return\\s+order\\b']],
  },
  'imp-16-detonate-the-maximum-bombs--bfs-detonation-spread': {
    INIT: [
      '^\\s*adjacency\\s*:=\\s*make\\(',
      '^\\s*adjacency\\s*:\\s*List\\[List\\[int\\]\\]\\s*=',
      '^\\s*List<List<Integer>>\\s+adjacency\\s*=',
    ],
    START: [
      '^\\s*queue\\s*:=\\s*\\[\\]int\\{start\\}',
      '^\\s*queue\\s*=\\s*deque\\(\\[start\\]\\)',
      '^\\s*queue\\.add\\(start\\);',
    ],
    POP: [
      '^\\s*current\\s*:=\\s*queue\\[0\\]',
      '^\\s*current\\s*=\\s*queue\\.popleft\\(\\)',
      '^\\s*int\\s+current\\s*=\\s*queue\\.poll\\(\\)',
    ],
    BEST: ['^\\s*maximum\\s*=\\s*(?:reached\\b|max\\(maximum|Math\\.max\\(maximum)'],
    KEEP: [
      '^\\s*if\\s+reached\\s*>\\s*maximum',
      '^\\s*maximum\\s*=\\s*(?:max|Math\\.max)\\(maximum',
    ],
    DONE: ['^\\s*return\\s+maximum;?\\s*$'],
  },
  'imp-67-longest-palindromic-subsequence--top-down-memoization': {
    INIT: [
      'memo\\s*:=\\s*map',
      '@lru_cache',
      'return\\s+longest\\(b,\\s*0,\\s*b\\.length\\s*-\\s*1,\\s*new\\s+Long',
    ],
    EMPTY: ['^\\s*return\\s+0;?\\s*$'],
    SINGLE: ['^\\s*return\\s+1;?\\s*$'],
    HIT: ['^\\s*return\\s+v\\s*$', '@lru_cache', 'return\\s+memo\\[i\\]\\[j\\];'],
    MATCH: [
      'memo\\[key\\]\\s*=\\s*2\\s*\\+\\s*btPalSubseq',
      'return\\s+2\\s*\\+\\s*longest\\(',
      'result\\s*=\\s*2\\s*\\+\\s*longest\\(',
    ],
    SPLIT: [
      'memo\\[key\\]\\s*=\\s*max\\(btPalSubseq',
      'return\\s+max\\(longest\\(',
      'result\\s*=\\s*Math\\.max\\(longest\\(',
    ],
    STORE: [
      'memo\\[i\\]\\[j\\]\\s*=\\s*result;',
      {
        when: 'after a match',
        then: ['memo\\[key\\]\\s*=\\s*2\\s*\\+\\s*btPalSubseq', 'return\\s+2\\s*\\+\\s*longest\\('],
      },
      {
        when: 'after a mismatch',
        then: ['memo\\[key\\]\\s*=\\s*max\\(btPalSubseq', 'return\\s+max\\(longest\\('],
      },
    ],
    DONE: [
      'return\\s+btPalSubseq\\(s,\\s*0,\\s*len\\(s\\)-1',
      'return\\s+longest\\(0,\\s*len\\(b\\)\\s*-\\s*1\\)',
      'return\\s+longest\\(b,\\s*0,\\s*b\\.length\\s*-\\s*1',
    ],
  },
  'imp-70-maximal-rectangle--row-boundary-dynamic-programming': {
    INIT: ['^\\s*(?:int\\s+)?best\\s*:?=\\s*0\\b'],
    ONE: [
      {
        when: 'raise left',
        then: [
          'left\\[column\\]\\s*=\\s*(?:Math\\.)?max\\(',
          'left\\[column\\]\\s*=\\s*currentLeft',
        ],
      },
      'left\\[column\\]\\s*=\\s*(?:Math\\.)?max\\(',
      'if\\s+left\\[column\\]\\s*<\\s*currentLeft',
    ],
    ZERO: ['current_?[lL]eft\\s*=\\s*column\\s*\\+\\s*1'],
    RONE: [
      {
        when: 'lower right',
        then: [
          'right\\[column\\]\\s*=\\s*(?:Math\\.)?min\\(',
          'right\\[column\\]\\s*=\\s*currentRight',
        ],
      },
      'right\\[column\\]\\s*=\\s*(?:Math\\.)?min\\(',
      'if\\s+right\\[column\\]\\s*>\\s*currentRight',
    ],
    RZERO: ['current_?[rR]ight\\s*=\\s*column\\s*;?\\s*$'],
    AREA: [
      {
        when: 'the new best',
        then: ['^\\s*best\\s*=\\s*area\\b', 'best\\s*=\\s*(?:Math\\.)?max\\(best,\\s*\\(right'],
      },
      'area\\s*:=\\s*\\(right',
      'best\\s*=\\s*(?:Math\\.)?max\\(best,\\s*\\(right',
    ],
    DONE: ['^\\s*return\\s+best\\b'],
  },
  'quick-sort--three-way-middle-pivot': {
    INIT: [
      '^\\s*sortRange\\(0, len',
      '^\\s*sort_range\\(0, len',
      'sortRange\\(nums, 0, nums\\.length',
    ],
    BASE: ['^\\s*return;?\\s*$'],
    PIVOT: ['pivot :?= nums\\[left'],
    BOUNDS: ['less, scan, greater := left', 'less = scan = left', 'int less = left;'],
    LESS: ['nums\\[less\\], nums\\[scan\\] =', 'swap\\(nums, less\\+\\+, scan\\+\\+\\)'],
    GREATER: ['nums\\[scan\\], nums\\[greater\\] =', 'swap\\(nums, scan, greater--\\)'],
    EQUAL: [['\\}\\s*else\\s*\\{|^\\s*else:', 'scan\\s*(?:\\+\\+|\\+= 1)']],
    SEAT: ['(?:for|while) \\(?scan <= greater'],
    DONE: [
      '^\\s*sortRange\\(0, len',
      '^\\s*sort_range\\(0, len',
      'sortRange\\(nums, 0, nums\\.length',
    ],
  },
  'selection-sort--bidirectional-min-max-selection': {
    INIT: ['for left, right := 0', 'left, right = 0, len', 'for \\(int left = 0, right'],
    PASS: ['minimum, maximum := left, left', 'minimum = maximum = left', 'int minimum = left;'],
    CMP_MIN: ['if \\(?nums\\[index\\] < nums\\[minimum\\]'],
    NEW_MIN: ['^\\s*minimum = index;?\\s*$'],
    CMP_MAX: ['if \\(?nums\\[index\\] > nums\\[maximum\\]'],
    NEW_MAX: ['^\\s*maximum = index;?\\s*$'],
    SWAP_MIN: ['nums\\[left\\], nums\\[minimum\\] =', 'int value = nums\\[left\\];'],
    REPAIR: ['^\\s*maximum = minimum;?\\s*$'],
    SWAP_MAX: ['nums\\[right\\], nums\\[maximum\\] =', '^\\s*value = nums\\[right\\];'],
    NARROW: ['left, right = left\\+1, right-1', '^\\s*left \\+= 1', 'left\\+\\+, right--'],
    DONE: ['for left, right := 0', 'while left < right:', 'for \\(int left = 0, right'],
  },
};
