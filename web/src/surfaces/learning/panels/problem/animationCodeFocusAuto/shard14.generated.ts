/**
 * Code-focus patterns for the prep-tier problem library, shard 14 of 16.
 * Placement and loading live in `../animationCodeFocus.ts` (FNV-1a of the id); the
 * entries are batch-authored per problem (one plain regex per move) and verified
 * against the live plugins by `animationCodeFocus.live.test.ts`.
 */
import type { MoveFocusPatterns } from '../animationCodeFocus';

export const FOCUS_BY_ANIMATION_AUTO_SHARD: Readonly<Record<string, MoveFocusPatterns>> = {
  'imp-1-subset-component': {
    INIT: [
      'var\\s+active\\s+\\[\\]uint64',
      '^\\s*active\\s*=\\s*\\[value',
      'List<Long>\\s+active\\s*=',
    ],
    SPLIT: ['(?:OnesCount64|bit_count|bitCount)\\(.*>=\\s*2'],
    COUNT: ['\\*total\\s*\\+=', '\\breturn count;?\\s*$'],
    TAKE: [
      {
        when: 'already connected|nothing merges',
        then: ['if\\s*\\(?(?:ra|a)\\s*!=\\s*(?:rb|b)\\b'],
      },
      '(?:next|next_parent)\\[(?:ra|a)\\]\\s*=\\s*(?:rb|b)\\b',
    ],
    DONE: ['return\\s.*<<'],
  },
  'imp-23-detect-cycle': {
    INIT: ['^\\s*state\\s*:?=\\s*(?:make\\(|\\[0\\])', 'int\\[\\]\\s+state\\s*=\\s*new\\b'],
    ENTER: ['state\\[v\\]\\s*=\\s*1\\b'],
    WALK: ['state\\[nb\\]\\s*==\\s*0'],
    BACK: ['state\\[nb\\]\\s*==\\s*1\\b'],
    DONE: [
      {
        when: 'Answer: true',
        then: [
          [
            'func detectCycleDirected\\b|def detect_cycle_directed\\b|boolean detectCycleDirected\\b',
            'return\\s+(?:true|True)\\b',
          ],
        ],
      },
      {
        when: 'Answer: false',
        then: [
          [
            'func detectCycleDirected\\b|def detect_cycle_directed\\b|boolean detectCycleDirected\\b',
            'return\\s+(?:false|False)\\b',
          ],
        ],
      },
    ],
    LEAVE: ['state\\[v\\]\\s*=\\s*2\\b'],
    RESUME: [['state\\[v\\]\\s*=\\s*1\\b', '^\\s*for\\b.*\\badj\\[v\\]']],
    SKIP: ['state\\[nb\\]\\s*==\\s*0'],
  },
  'imp-25-critical-connections-in-a-network': {
    INIT: ['^\\s*disc\\s*:?=\\s*(?:make\\(|\\[-1\\]|new\\b)'],
    DISCOVER: ['disc\\[u\\]\\s*=\\s*\\*?timer'],
    TREE: ['(?:btTarjan|_bt_tarjan)\\((?:adj,\\s*)?v,\\s*u\\b'],
    BACK: ['low\\[u\\]\\s*=\\s*disc\\[v\\]'],
    BRIDGE: [
      '\\*res\\s*=\\s*append\\(\\*res',
      'res\\.append\\(\\[u,\\s*v\\]\\)',
      'res\\.add\\(edge\\)',
    ],
    LOW: ['low\\[u\\]\\s*=\\s*low\\[v\\]'],
    NOBRIDGE: ['if\\s*\\(?\\s*low\\[v\\]\\s*>\\s*disc\\[u\\]'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-29-combination-sum-ii': {
    INIT: ['sort\\.Ints\\(sorted\\)|sorted_a\\s*=\\s*sorted\\(a\\)|Arrays\\.sort\\(sorted\\)'],
    CHOOSE: ['path\\.add\\(a\\[i\\]\\)', '^\\s*(?:btCombSum|_bt_comb_sum)\\(a,\\s*i\\s*\\+\\s*1'],
    BREAK: ['target\\s*>=\\s*a\\[i\\]'],
    BACKTRACK: [
      'path\\.remove\\(path\\.size\\(\\)\\s*-\\s*1\\)',
      ['_bt_comb_sum\\(a,\\s*i\\s*\\+\\s*1', '^\\s*i\\s*\\+=\\s*1\\s*$'],
      '^\\s*for\\s+i\\s*:=\\s*idx;',
    ],
    RECORD: ['\\*res\\s*=\\s*append\\(\\*res|res\\.append\\(|res\\.add\\('],
    SKIP: ['a\\[i\\]\\s*==\\s*a\\[i\\s*-\\s*1\\]'],
    DONE: ['return\\s+res\\b'],
  },
  'imp-40-restore-ip-addresses': {
    INIT: [
      '\\bres\\s*:=\\s*make\\(|^\\s*res\\s*(?::[^=]*)?=\\s*\\[\\]|\\bres\\s*=\\s*new\\s+ArrayList',
    ],
    CHOOSE: ['_?bt_?[iI][pP]\\(s,\\s*i\\s*\\+\\s*1\\b'],
    PRUNE: [
      { when: 'cannot fit', then: ['len\\(digits\\)\\s*>\\s*12|digits\\.length\\(\\)\\s*>\\s*12'] },
      'if\\b.*[vV]alid_?[iI][pP]_?[pP]art\\(s(?:\\[idx:\\]|\\.substring\\(idx\\))\\)',
    ],
    BACKTRACK: ['^\\s*for\\b.*\\bi\\s*(?::=|=|in)\\s*(?:idx\\b|range\\(idx\\b)'],
    REJECT: [
      { when: 'leading zero', then: ['if\\s*\\(?\\s*i\\s*>\\s*idx\\s*(?:&&|and)'] },
      'if\\s*\\(?\\s*(?:!|not\\s+)_?bt_?[vV]alid_?[iI][pP]_?[pP]art\\(part\\)',
    ],
    RECORD: ['\\*res\\s*=\\s*append\\(\\*res|\\bres\\.(?:append|add)\\(path\\b'],
    DONE: [['_?bt_?[iI][pP]\\(digits\\b', '^\\s*return\\s+res\\b']],
  },
  'imp-51-missing-number-in-arithmetic-progression': {
    INIT: ['^\\s*(?:long\\s+)?diff\\s*:?=\\s*'],
    RIGHT: ['^\\s*low\\s*=\\s*mid\\s*\\+\\s*1\\b'],
    LEFT: ['^\\s*high\\s*=\\s*mid\\s*-\\s*1\\b'],
    DONE: ['^\\s*return\\s+a\\[0\\]\\s*\\+'],
  },
  'imp-83-sentence-screen-fitting': {
    INIT: ['\\bs\\s*:?=\\s*.*\\b[Jj]oin\\('],
    ROW: [
      {
        when: 'lands on a space',
        then: [
          [
            '^\\s*if\\s*\\(?\\s*s(?:\\[start\\s*%\\s*n\\]|\\.charAt\\(start\\s*%\\s*n\\))\\s*==\\s*[\'"] [\'"]',
            '^\\s*start\\s*(?:\\+\\+|\\+=\\s*1)\\s*;?\\s*$',
          ],
        ],
      },
      '^\\s*(?:for|while)\\s*\\(?\\s*start > 0 (?:&&|and)\\s',
    ],
    DONE: ['^\\s*return start\\s*//?\\s*n;?$'],
  },
  'prep-arrays-find-majority-element': {
    INIT: [
      'count,\\s*cand\\s*:=\\s*0,\\s*0',
      'count,\\s*cand\\s*=\\s*0,\\s*0',
      'count\\s*=\\s*0,\\s*cand\\s*=\\s*0',
    ],
    PICK: ['cand\\s*=\\s*v\\b'],
    VOTE_UP: ['count\\+\\+|count\\s*\\+=\\s*1'],
    VOTE_DOWN: ['count--|count\\s*-=\\s*1'],
    DONE: ['return\\s+cand\\b'],
  },
  'prep-design-exclusive-time-of-functions': {
    INIT: [
      'var stack\\s+\\[\\]int',
      'result,\\s*stack,\\s*previous\\s*=',
      'Deque<Integer>\\s*stack\\s*=\\s*new ArrayDeque',
    ],
    START: [
      'stack\\s*=\\s*append\\(stack,\\s*id\\)',
      'stack\\.append\\(int\\(function\\)\\)',
      'stack\\.push\\(function\\)',
    ],
    END: ['stack\\s*=\\s*stack\\[:len\\(stack\\)-1\\]', 'stack\\.pop\\(\\)'],
    DONE: ['return\\s+res\\b', 'return\\s+result\\b'],
  },
  'prep-design-meeting-rooms-iii': {
    INIT: [
      'avail\\s*:=\\s*&intHeap\\{\\}',
      'available\\s*=\\s*list\\(range\\(count\\)\\)',
      'PriorityQueue<Integer>\\s*available\\s*=\\s*new PriorityQueue',
    ],
    BOOK: [
      'r\\s*:=\\s*heap\\.Pop\\(avail\\)\\.\\(int\\)',
      'room\\s*=\\s*heapq\\.heappop\\(available\\)',
      'room\\s*=\\s*available\\.remove\\(\\)',
    ],
    DELAY: [
      'b\\s*:=\\s*heap\\.Pop\\(busy\\)\\.\\(busyItem\\)',
      'finish,\\s*room\\s*=\\s*heapq\\.heappop\\(busy\\)',
      'long\\[\\]\\s*next\\s*=\\s*busy\\.remove\\(\\)',
    ],
    DONE: ['return\\s+res\\b', 'return\\s+max\\(range\\(count\\)', 'return\\s+best;'],
    SORT: ['sort\\.Slice\\(meetings|\\bsorted\\(meetings\\)|Arrays\\.sort\\(meetings'],
  },
  'prep-design-range-module': {
    INIT: [
      'return\\s+RangeModule\\{\\}',
      'self\\.intervals\\s*:.*=\\s*\\[\\]',
      'intervals\\s*=\\s*new\\s+ArrayList',
    ],
    ADD: [
      'merged\\s*=\\s*append\\(merged,\\s*\\[2\\]int\\{left,\\s*right\\}\\)',
      'min\\(left, start\\), max\\(right, end\\)',
      'Math\\.min\\(left,\\s*interval\\[0\\]\\)',
    ],
    QUERY: [
      'return\\s+i\\s*<\\s*len\\(rm\\.intervals\\)',
      'return\\s+low\\s*<\\s*len\\(self\\.intervals\\)',
      'return\\s+low\\s*<\\s*intervals\\.size\\(\\)',
    ],
    MISS: [
      'return\\s+i\\s*<\\s*len\\(rm\\.intervals\\)',
      'return\\s+low\\s*<\\s*len\\(self\\.intervals\\)',
      'return\\s+low\\s*<\\s*intervals\\.size\\(\\)',
    ],
    REMOVE: [
      'iv\\[1\\]\\s*<=\\s*left\\s*\\|\\|\\s*iv\\[0\\]\\s*>=\\s*right',
      'end\\s*<=\\s*left\\s*or\\s*right\\s*<=\\s*start',
      'interval\\[1\\]\\s*<=\\s*left\\s*\\|\\|\\s*right\\s*<=\\s*interval\\[0\\]',
    ],
    DONE: [
      [
        'func \\(rm \\*RangeModule\\) RemoveRange\\b|def remove_range\\b|void removeRange\\b',
        '^\\s*(?:rm\\.|self\\.)?intervals\\s*=\\s*result\\b',
      ],
    ],
  },
  'prep-design-sequentially-ordinal-rank-tracker': {
    INIT: [
      't\\s*:=\\s*SORTracker\\{\\}',
      'self\\.selected:\\s*list\\[_WorstFirst\\]\\s*=\\s*\\[\\]',
      'PriorityQueue<Location>\\s*selected\\s*=\\s*new\\s+PriorityQueue',
    ],
    ADD: [
      {
        when: 'does not outrank',
        then: [
          'heap\\.Push\\(&t\\.candidates,\\s*entry\\)',
          'heapq\\.heappush\\(self\\.candidates,\\s*_BestFirst\\(name,\\s*score\\)\\)',
          'candidates\\.add\\(entry\\)',
        ],
      },
      {
        when: 'outranks boundary',
        then: [
          'displaced\\s*:=\\s*heap\\.Pop\\(&t\\.selected\\)',
          'displaced\\s*=\\s*heapq\\.heapreplace\\(self\\.selected',
          'candidates\\.add\\(selected\\.remove\\(\\)\\)',
        ],
      },
      {
        when: 'needed its rank',
        then: [
          'heap\\.Push\\(&t\\.selected,\\s*entry\\)',
          'heapq\\.heappush\\(self\\.selected,\\s*entry\\)',
          'selected\\.add\\(entry\\)',
        ],
      },
    ],
    GET: [
      'name\\s*:=\\s*t\\.selected\\[0\\]\\.name',
      'name\\s*=\\s*self\\.selected\\[0\\]\\.name',
      'String\\s+name\\s*=\\s*selected\\.peek\\(\\)\\.name\\b',
    ],
    DONE: ['return\\s+name\\b'],
  },
  'prep-design-snapshot-array': {
    INIT: [
      's\\s*:=\\s*make\\(\\[\\]\\[\\]\\(\\[2\\]int\\)',
      'self\\.snapshots\\s*=\\s*\\[\\[\\(0, 0\\)\\]',
      'history\\s*=\\s*new\\s+List\\[length\\]',
    ],
    SET: [
      's\\.snaps\\[index\\]\\s*=\\s*append\\(arr,\\s*\\[2\\]int\\{s\\.sid, val\\}\\)',
      'self\\.snapshots\\[index\\]\\.append\\(\\(self\\.snap_id, value\\)\\)',
      'values\\.add\\(new int\\[\\]\\{snapId, value\\}\\)',
    ],
    SNAP: ['s\\.sid\\+\\+', 'self\\.snap_id\\s*\\+=\\s*1', 'return\\s+snapId\\+\\+'],
    GET: [
      'return\\s+arr\\[i\\]\\[1\\]',
      'return\\s+self\\.snapshots\\[index\\]\\[position\\]\\[1\\]',
      'return\\s+values\\.get\\(low\\)\\[1\\]',
    ],
    DONE: [
      'return\\s+arr\\[i\\]\\[1\\]',
      'return\\s+self\\.snapshots\\[index\\]\\[position\\]\\[1\\]',
      'return\\s+values\\.get\\(low\\)\\[1\\]',
    ],
  },
  'prep-hash-maps-find-top-k-frequent-elements': {
    INIT: [
      'freq\\s*:=\\s*make\\(map\\[int\\]int\\)',
      'freq\\s*=\\s*defaultdict\\(int\\)',
      'Map<Long,\\s*Long>\\s*freq\\s*=\\s*new\\s+HashMap',
    ],
    COUNT: ['freq\\[x\\]\\+\\+', 'freq\\[num\\]\\s*\\+=\\s*1', 'freq\\.merge\\(num,\\s*1L,'],
    BUCKET: [
      'buckets\\[cnt\\]\\s*=\\s*append\\(buckets\\[cnt\\],\\s*num\\)',
      'buckets\\[cnt\\]\\.append\\(num\\)',
      'buckets\\.get\\(\\(int\\) \\(long\\) e\\.getValue\\(\\)\\)\\.add\\(e\\.getKey\\(\\)\\)',
    ],
    SWEEP: [
      'for i := len\\(buckets\\) - 1;',
      'while i >= 0 and len\\(res\\) < k',
      'for \\(int i = buckets\\.size\\(\\) - 1;',
    ],
    PICK: ['res\\s*=\\s*append\\(res,\\s*num\\)', 'res\\.append\\(num\\)', 'res\\.add\\(num\\)'],
    DONE: ['^\\treturn res\\b', '^ {4}return res\\s*$', '^ {8}return toArray\\(res\\);'],
  },
  'prep-linked-lists-add-two-numbers': {
    INIT: ['dummy\\s*:?='],
    ADD: ['\\b(sum|s)\\s*(:=|=)\\s*carry\\b'],
    WRITE: ['cur\\.[Nn]ext\\s*=.*%\\s*10'],
    DONE: ['return\\s+dummy\\.[Nn]ext'],
  },
  'prep-linked-lists-sort-linked-list': {
    INIT: [
      'slow,\\s*fast\\s*(:=|=)\\s*head,\\s*head\\.(Next|next)',
      'slow\\s*=\\s*head,\\s*fast\\s*=\\s*head\\.(Next|next)',
    ],
    SPLIT: ['slow\\.(Next|next)\\s*=\\s*(nil|None|null)\\b'],
    BASE: ['return\\s+head\\b'],
    MERGE_START: ['mergeSorted\\(left,\\s*right\\)'],
    COMPARE: ['a\\.(Val|val)\\s*<\\s*b\\.(Val|val)'],
    MERGED: ['return\\s+dummy\\.(Next|next)\\b'],
    DONE: ['mergeSorted\\(left,\\s*right\\)'],
  },
  'prep-math-cinema-seat-allocation': {
    INIT: ['res\\s*:=\\s*2\\s*\\*\\s*n', 'res\\s*=\\s*2\\s*\\*\\s*n'],
    ROW: ['range\\s+rows\\b', 'rows\\.values\\(\\)'],
    CHECK: ['left\\b.*0b0000111100'],
    ONE: ['res--', 'res\\s*-=\\s*1\\b'],
    KEEP: ['left\\s*&&\\s*right', 'left\\s+and\\s+right'],
    DONE: ['return\\s+res\\b'],
    NONE: ['^\\s*res\\s*-=\\s*2\\b'],
  },
  'prep-math-find-single-number': {
    INIT: ['\\bacc\\s*:?=\\s*0\\b'],
    XOR: ['acc\\s*\\^='],
    DONE: ['return\\s+acc'],
  },
  'prep-math-minimum-moves-to-equal-array-elements': {
    INIT: [
      'mn,\\s*sum\\s*:=\\s*nums\\[0\\]',
      'mn,\\s*s\\s*=\\s*nums\\[0\\]',
      'mn\\s*=\\s*nums\\[0\\]',
    ],
    SEED: [
      'mn,\\s*sum\\s*:=\\s*nums\\[0\\]',
      'mn,\\s*s\\s*=\\s*nums\\[0\\]',
      'mn\\s*=\\s*nums\\[0\\]',
    ],
    SCAN: ['sum\\s*\\+=\\s*x\\b', 's\\s*\\+=\\s*x\\b'],
    SCANDONE: [
      'return\\s+sum\\s*-\\s*len\\(nums\\)\\s*\\*\\s*mn',
      'return\\s+s\\s*-\\s*len\\(nums\\)\\s*\\*\\s*mn',
      'return\\s+sum\\s*-\\s*\\(long\\)\\s*nums\\.length\\s*\\*\\s*mn',
    ],
    TALLY: [
      'return\\s+sum\\s*-\\s*len\\(nums\\)\\s*\\*\\s*mn',
      'return\\s+s\\s*-\\s*len\\(nums\\)\\s*\\*\\s*mn',
      'return\\s+sum\\s*-\\s*\\(long\\)\\s*nums\\.length\\s*\\*\\s*mn',
    ],
    DONE: [
      'return\\s+sum\\s*-\\s*len\\(nums\\)\\s*\\*\\s*mn',
      'return\\s+s\\s*-\\s*len\\(nums\\)\\s*\\*\\s*mn',
      'return\\s+sum\\s*-\\s*\\(long\\)\\s*nums\\.length\\s*\\*\\s*mn',
    ],
  },
  'prep-matrices-remove-all-ones-with-row-and-column-flips': {
    INIT: [
      'n\\s*:=\\s*len\\(grid\\[0\\]\\)',
      'n\\s*=\\s*len\\(grid\\[0\\]\\)',
      'int\\s+n\\s*=\\s*grid\\[0\\]\\.length',
    ],
    BASE: [
      'i\\s*:=\\s*1;\\s*i\\s*<\\s*len\\(grid\\)',
      'range\\(1,\\s*len\\(grid\\)\\)',
      'int\\s+i\\s*=\\s*1;\\s*i\\s*<\\s*grid\\.length',
    ],
    ROW: [
      'same,\\s*inv\\s*:=\\s*true,\\s*true',
      'same,\\s*inv\\s*=\\s*True,\\s*True',
      'boolean\\s+same\\s*=\\s*true,\\s*inv\\s*=\\s*true',
    ],
    CMP: ['grid\\[i\\]\\[j\\]\\s*!=\\s*grid\\[0\\]\\[j\\]'],
    PASS: ['!same\\s*&&\\s*!inv', 'not\\s+same\\s+and\\s+not\\s+inv'],
    FAIL: ['return\\s+false\\b', 'return\\s+False\\b'],
    DONE: ['return\\s+true\\b', 'return\\s+True\\b'],
  },
  'prep-sliding-window-minimum-window-substring': {
    INIT: [
      'need\\s*:=\\s*len\\(t\\)',
      'need\\s*=\\s*len\\(tb\\)',
      'int\\s+need\\s*=\\s*tb\\.length',
    ],
    EXPAND: [
      'freq\\[s\\[r\\]\\]--',
      'freq\\[sb\\[r\\]\\]\\s*-=\\s*1',
      'freq\\[sb\\[r\\]\\s*&\\s*0xFF\\]--',
    ],
    RECORD: ['minLen\\s*=\\s*r\\s*-\\s*l\\s*\\+\\s*1', 'min_len\\s*=\\s*r\\s*-\\s*l\\s*\\+\\s*1'],
    SHRINK: ['\\bl\\+\\+', '\\bl\\s*\\+=\\s*1'],
    COMPLETE: ['r\\s*-\\s*l\\s*\\+\\s*1\\s*<\\s*minLen', 'r\\s*-\\s*l\\s*\\+\\s*1\\s*<\\s*min_len'],
    DONE: [
      'return\\s+s\\[minStart',
      'return\\s+sb\\[min_start',
      'return\\s+new\\s+String\\(sb,\\s*minStart,\\s*minLen',
    ],
  },
  'prep-sorting-sort-integers-by-the-power-value': {
    INIT: [
      'memo\\s*:=\\s*map\\[int\\]int\\{\\}',
      'memo\\s*=\\s*\\{\\}',
      'memo\\s*=\\s*new\\s+HashMap<>\\(\\)',
    ],
    POWERS: [
      'pi,\\s*pj\\s*:=\\s*power\\(nums\\[i\\]\\),\\s*power\\(nums\\[j\\]\\)',
      'nums\\.sort\\(key=lambda x:\\s*\\(power\\(x\\),\\s*x\\)\\)',
      'int pi = power\\(a\\),\\s*pj = power\\(b\\);',
    ],
    PICK: ['sort\\.Slice\\(', 'nums\\.sort\\(', 'Arrays\\.sort\\(nums'],
    INSERT: ['sort\\.Slice\\(', 'nums\\.sort\\(', 'Arrays\\.sort\\(nums'],
    DONE: ['return\\s+nums\\[k\\s*-\\s*1\\]'],
    SHIFT: ['sort\\.Slice\\(', 'nums\\.sort\\(', 'Arrays\\.sort\\(nums'],
  },
  'prep-streams-io-binary-tree-in-order-iterator': {
    INIT: [
      'stack\\s*\\[\\]\\*treeNode',
      'self\\.stack\\s*=\\s*\\[\\]',
      'Deque<TreeNode>\\s*stack\\s*=',
    ],
    PUSH: [
      'it\\.stack\\s*=\\s*append\\(it\\.stack,\\s*node\\)',
      'self\\.stack\\.append\\(node\\)',
      'stack\\.push\\(node\\)',
    ],
    SPINE_DONE: [
      'node\\s*!=\\s*nil;\\s*node\\s*=\\s*node\\.left',
      'while\\s+node:',
      'while\\s*\\(node\\s*!=\\s*null\\)',
    ],
    HASNEXT: [
      'return\\s+len\\(it\\.stack\\)\\s*>\\s*0',
      'return\\s+bool\\(self\\.stack\\)',
      'return\\s+!stack\\.isEmpty\\(\\)',
    ],
    NEXT: [
      'node\\s*:=\\s*it\\.stack\\[len\\(it\\.stack\\)-1\\]',
      'self\\.stack\\.pop\\(\\)',
      'stack\\.pop\\(\\)',
    ],
    PUSH_NONE: [
      'for\\s+node\\s*=\\s*node\\.right;\\s*node\\s*!=\\s*nil;\\s*node\\s*=\\s*node\\.left',
      'self\\._push_left\\(node\\.right\\)',
      'pushLeft\\(node\\.right\\)',
    ],
    FINISHED: [
      'return\\s+len\\(it\\.stack\\)\\s*>\\s*0',
      'return\\s+bool\\(self\\.stack\\)',
      'return\\s+!stack\\.isEmpty\\(\\)',
    ],
  },
  'prep-streams-io-find-files-size-larger-than-5m': {
    INIT: [
      'const\\s+limit\\s*=\\s*5\\s*\\*\\s*1024\\s*\\*\\s*1024',
      'threshold\\s*=\\s*5\\s*\\*\\s*1024\\s*\\*\\s*1024',
      'long\\s+threshold\\s*=\\s*5L\\s*\\*\\s*1024\\s*\\*\\s*1024',
    ],
    SKIP_DIR: ['info\\.IsDir\\(\\)', 'path\\.is_file\\(\\)', 'Files::isRegularFile'],
    MATCH: [
      'matches\\s*=\\s*append\\(matches,\\s*path\\)',
      'path\\.stat\\(\\)\\.st_size\\s*>\\s*threshold',
      'Files\\.size\\(path\\)\\s*>\\s*threshold',
    ],
    SKIP: [
      'info\\.Size\\(\\)\\s*>\\s*limit',
      'path\\.stat\\(\\)\\.st_size\\s*>\\s*threshold',
      'Files\\.size\\(path\\)\\s*>\\s*threshold',
    ],
    DONE: ['return\\s+matches,\\s*err', '^\\s*return sorted\\(', '\\.toList\\(\\)'],
  },
  'prep-strings-minimum-time-difference': {
    INIT: [
      'mins\\s*:=\\s*make\\(',
      'mins\\s*=\\s*\\[0\\]\\s*\\*',
      'int\\[\\]\\s*mins\\s*=\\s*new int\\[',
    ],
    SORT: ['sort\\.Ints\\(mins\\)', 'mins\\.sort\\(\\)', 'Arrays\\.sort\\(mins\\)'],
    WRAP: ['res\\s*:?=\\s*1440\\s*-\\s*mins\\['],
    SCAN: ['d\\s*:?=\\s*mins\\[i\\]\\s*-\\s*mins\\[i\\s*-\\s*1\\]'],
    DONE: ['return\\s+res\\b'],
    FILL: ['^\\s*res\\s*=\\s*d\\b'],
  },
  'prep-strings-swap-even-odd': {
    INIT: [
      'b\\s*:=\\s*\\[\\]byte\\(s\\)',
      '\\bb\\s*=\\s*list\\(s\\)',
      'char\\[\\]\\s*b\\s*=\\s*s\\.toCharArray\\(\\)',
    ],
    PAIR: ['i\\s*\\+\\s*1\\s*<\\s*len\\(b\\)', 'i\\s*\\+\\s*1\\s*<\\s*b\\.length'],
    SWAP: [
      'b\\[i\\],\\s*b\\[i\\s*\\+\\s*1\\]\\s*=\\s*b\\[i\\s*\\+\\s*1\\],\\s*b\\[i\\]',
      '(?:byte|char)\\s+t\\s*=\\s*b\\[i\\];',
    ],
    DONE: [
      'return string\\(b\\)',
      'return\\s+\\"\\"\\.join\\(b\\)',
      'return\\s+new\\s+String\\(b\\)',
    ],
  },
  'prep-strings-word-break': {
    INIT: ['dp\\s*:=\\s*make\\(', 'dp\\s*=\\s*\\[False\\]', 'dp\\s*=\\s*new\\s+boolean'],
    BASE: ['dp\\[0\\]\\s*=\\s*(true|True)'],
    REACH: [
      'for\\s+i\\s*:=\\s*1;\\s*i\\s*<=\\s*n',
      'for\\s+i\\s+in\\s+range\\(1,',
      'for\\s*\\(int\\s+i\\s*=\\s*1;\\s*i\\s*<=\\s*n',
    ],
    CUT: [
      'if\\s+dp\\[j\\]\\s*&&\\s*words\\[s\\[j:i\\]\\]',
      'if\\s+dp\\[j\\]\\s+and\\s+b\\[j:i\\]\\s+in\\s+words',
      'if\\s*\\(dp\\[j\\]\\)',
    ],
    NONE: [
      'for\\s+j\\s*:=\\s*0;\\s*j\\s*<\\s*i;\\s*j\\+\\+',
      'for\\s+j\\s+in\\s+range\\(0,\\s*i\\)',
      'for\\s*\\(int\\s+j\\s*=\\s*0;\\s*j\\s*<\\s*i;\\s*j\\+\\+\\)',
    ],
    SET: ['dp\\[i\\]\\s*=\\s*(true|True)'],
    DONE: ['return\\s+dp\\[n\\]'],
  },
  'prep-trees-nary-tree-level-order': {
    INIT: ['level\\s*:=.*\\{root\\}', 'level.*=\\s*\\[root\\]', 'level\\.add\\(root\\)'],
    ROW_START: ['len\\(level\\)\\s*>\\s*0', 'level\\.size\\(\\)\\s*>\\s*0'],
    READ: ['row\\[i\\]\\s*=\\s*node\\.[Vv]al', 'row\\.set\\(i,\\s*node\\.val\\)'],
    ROW_DONE: ['level\\s*=\\s*next\\b', 'level\\s*=\\s*nxt\\b'],
    DONE: ['return\\s+res\\b'],
  },
  'prep-trees-print-side-view': {
    INIT: ['q\\s*:=\\s*\\[\\]\\*TreeNode\\{root\\}', 'deque\\(\\[root\\]\\)', '\\.add\\(root\\)'],
    LEVEL: ['sz\\s*:?=\\s*(len\\(q\\)|q\\.size\\(\\))'],
    SEE: [
      'append\\(out,\\s*node\\.Val\\)',
      'out\\.append\\(node\\.val\\)',
      'out\\.add\\(node\\.val\\)',
    ],
    ENQ: [
      'q\\s*=\\s*append\\(q,\\s*node\\.(Left|Right)\\)',
      'q\\.append\\(node\\.(left|right)\\)',
      'q\\.add\\(node\\.(left|right)\\)',
    ],
    SKIP: ['i\\s*==\\s*sz\\s*-\\s*1'],
    DONE: ['return\\s+out\\b'],
  },
  'prep-arrays-find-duplicate-and-missing--frequency-counting': {
    INIT: ['counts\\s*:=\\s*make', 'counts\\s*=\\s*\\[0\\]', 'long\\[\\]\\s+counts\\s*='],
    COUNT: [
      'counts\\[value\\]\\+\\+',
      'counts\\[value\\]\\s*\\+=\\s*1',
      'counts\\[\\(int\\)\\s*value\\]\\+\\+',
    ],
    ZERO: ['duplicate,\\s*missing\\s*:?=\\s*0', 'long\\s+duplicate\\s*=\\s*0'],
    CHECK: ['if\\s*\\(?\\s*counts\\[value\\]\\s*==\\s*2'],
    DUP: ['^\\s*duplicate\\s*=\\s*value'],
    HOLE: ['^\\s*missing\\s*=\\s*value'],
    DONE: ['return\\s+duplicate\\b', 'return\\s+new\\s+long\\[\\]\\s*\\{\\s*duplicate'],
  },
  'prep-arrays-max-sum-of-subarray-size-k--brute-force-windows': {
    INIT: [
      { when: 'fewer than k', then: ['if\\s*\\(?\\s*(?:len\\(nums\\)|nums\\.length)\\s*<\\s*k'] },
      '\\bbest\\s*:?=\\s*0\\b',
    ],
    WINDOW: ['^\\s*(?:long\\s+)?(?:sum|window_sum)\\s*:?=\\s*0\\b'],
    ADD: ['(?:sum|window_sum)\\s*\\+=\\s*nums\\[index\\]'],
    BEST: ['^\\s*best\\s*=\\s*(?:sum|window_sum)\\b'],
    KEEP: ['if\\s*\\(?\\s*start\\s*==\\s*0'],
    DONE: [{ when: 'fewer than k', then: ['return\\s+0\\b'] }, 'return\\s+best\\b'],
  },
  'imp-23-detect-cycle--union-find-and-kahn-elimination': {
    INIT: ['^\\s*indegree\\s*:?=\\s*(?:make\\(|\\[0\\])', 'int\\[\\]\\s+indegree\\s*=\\s*new\\b'],
    COUNT: ['^\\s*indegree\\[neighbor\\]\\s*(?:\\+\\+|\\+=\\s*1)'],
    SEED: [
      '^\\s*queue\\s*=\\s*append\\(queue,\\s*vertex\\)',
      '^\\s*queue\\s*=\\s*\\[vertex\\s+for\\b',
      '^\\s*queue\\.addLast\\(vertex\\)',
    ],
    EMPTY: [
      '^\\s*if\\s+degree\\s*==\\s*0\\b',
      '^\\s*queue\\s*=\\s*\\[vertex\\s+for\\b',
      '^\\s*if\\s*\\(indegree\\[vertex\\]\\s*==\\s*0\\)',
    ],
    POP: [
      '^\\s*vertex\\s*:=\\s*queue\\[head\\]',
      '^\\s*for\\s+vertex\\s+in\\s+queue\\b',
      'queue\\.removeFirst\\(\\)',
    ],
    RELAX: ['^\\s*indegree\\[neighbor\\]\\s*(?:--|-=\\s*1)'],
    PUSH: [
      '^\\s*queue\\s*=\\s*append\\(queue,\\s*neighbor\\)',
      '^\\s*queue\\.append\\(neighbor\\)',
      '^\\s*queue\\.addLast\\(neighbor\\)',
    ],
    DONE: ['^\\s*return\\s+processed\\s*!='],
  },
  'imp-79-partition-array-into-two-arrays-to-minimize-sum---two-pointer-meet-in-the-middle': {
    INIT: ['^\\s*half\\s*:=', '^\\s*half\\s*=\\s*len\\(', '^\\s*int\\s+half\\s*='],
    LEFT: ['\\bleftSums\\s*:?=\\s*partitionSums\\(', '\\bleft_sums\\s*=\\s*_partition_sums\\('],
    RIGHT: ['\\brightSums\\s*:?=\\s*partitionSums\\(', '\\bright_sums\\s*=\\s*_partition_sums\\('],
    PICK: [
      '^\\s*leftIndex,\\s*rightIndex\\s*:=',
      '^\\s*left_index,\\s*right_index\\s*=',
      '^\\s*int\\s+rightIndex\\s*=',
    ],
    CHECK: [
      { when: 'new best', then: ['^\\s*best\\s*=\\s*difference\\b'] },
      '^\\s*best\\s*=\\s*(?:min|Math\\.min)\\(',
      '^\\s*if\\s+difference\\s*<\\s*best\\b',
    ],
    MOVE: [
      { when: 'rightIndex--', then: ['^\\s*rightIndex--', '^\\s*right_index\\s*-=\\s*1\\b'] },
      '^\\s*leftIndex\\+\\+',
      '^\\s*left_index\\s*\\+=\\s*1\\b',
    ],
    DONE: ['^\\s*return\\s+best\\b'],
  },
  'imp-82-regular-expression-matching--bottom-up-regex-table': {
    INIT: [
      '^\\s*matches\\s*:=\\s*make\\(',
      '^\\s*matches\\s*=\\s*\\[\\[False\\]',
      'boolean\\[\\]\\[\\]\\s+matches\\s*=\\s*new\\b',
    ],
    BASE: ['^\\s*matches\\[0\\]\\[0\\]\\s*=\\s*[Tt]rue\\b'],
    EDGE: [
      {
        when: 'not a star',
        then: [
          '^\\s*if\\s*\\(?\\s*p(?:\\[pattern_?[iI]ndex\\s*-\\s*1\\]|\\.charAt\\(patternIndex - 1\\))\\s*==\\s*[\'"]\\*[\'"]',
        ],
      },
      '^\\s*matches\\[0\\]\\[pattern_?[iI]ndex\\]\\s*=\\s*matches\\[0\\]',
    ],
    STAR: [
      '^\\s*matches\\[string_?[iI]ndex\\]\\[pattern_?[iI]ndex\\]\\s*=\\s*matches\\[string_?[iI]ndex\\]\\[pattern_?[iI]ndex\\s*-\\s*2\\]',
    ],
    REPEAT: [
      '^\\s*matches\\[stringIndex\\]\\[patternIndex\\]\\s*=\\s*matches\\[stringIndex\\]\\[patternIndex\\]\\s*\\|\\|',
      '^\\s*matches\\[string_?[iI]ndex\\]\\[pattern_?[iI]ndex\\]\\s*\\|=',
    ],
    MATCH: [
      '^\\s*matches\\[string_?[iI]ndex\\]\\[pattern_?[iI]ndex\\]\\s*=\\s*matches\\[string_?[iI]ndex\\s*-\\s*1\\]\\[pattern_?[iI]ndex\\s*-\\s*1\\]',
    ],
    MISS: [
      '^\\s*(?:\\}\\s*)?(?:else\\s+if|elif)\\s*\\(?\\s*pattern_?[cC]haracter\\s*==\\s*[\'"]\\.[\'"]',
    ],
    DONE: ['^\\s*return\\s+matches\\['],
  },
};
