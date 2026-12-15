import type { DepthRoom } from './localAuthorBeastDepthRooms';

type Stage = Readonly<{
  id: string;
  slot: 'data' | 'anchor' | 'turn';
  label: string;
  value: string;
  detail: string;
  code: string;
  hotspot: string;
  visual: string;
  x: number;
  y: number;
}>;

type RoomInput = Readonly<{
  roomId: string;
  canonicalName: string;
  domain: string;
  imagePath: string;
  turn: string;
  performer: DepthRoom['performer'];
  supportingCharacters?: DepthRoom['supportingCharacters'];
  mode: string;
  action: string;
  stages: readonly [Stage, Stage, Stage];
  probe: DepthRoom['probe'];
}>;

function depthRoom(input: RoomInput): DepthRoom {
  return {
    roomId: input.roomId,
    canonicalName: input.canonicalName,
    domain: input.domain,
    imagePath: input.imagePath,
    imageWidth: 1536,
    imageHeight: 1024,
    plateApproved: true,
    turn: input.turn,
    performer: input.performer,
    supportingCharacters: input.supportingCharacters,
    mode: input.mode,
    action: input.action,
    facts: input.stages.map(({ id, slot, label, value, detail, code }) => ({
      id,
      slot,
      label,
      value,
      detail,
      code,
    })),
    hotspots: input.stages.map(({ id, hotspot, visual, x, y, code }) => ({
      id,
      label: hotspot,
      x,
      y,
      detail: visual,
      characterId: input.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
    probe: input.probe,
  };
}

export const remainingDepthRoomsW: Readonly<Record<string, DepthRoom>> = {
  'imp-0-08-topological-sort-with-dfs': depthRoom({
    roomId: 'imp-topological-sort-dfs-depth-v3-2026-10-27',
    canonicalName: 'Topological Sort with DFS',
    domain: 'Graph DFS',
    imagePath: '/assets/memory-scene-previews/imp-topological-sort-dfs-depth-v5-rug-2026-10-29.png',
    turn: 'Badger builds a bicycle from the ground up: he files each station after its outgoing neighbors, then reverses the finish tray into a valid order.',
    performer: 'badger',
    mode: 'DFS postorder then reverse',
    action:
      'Badger holds card 3 over its empty finish slot after outgoing cards 4 and 5 are filed.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Visit every node',
        value: 'Even an edgeless node must enter the final order.',
        detail: 'The six-node sample includes edges 0→2,0→3,1→3,2→4,3→4,3→5.',
        code: 'seen:=make([]bool,len(adj)); finish:=[]int{}; var dfs func(int)',
        hotspot: 'Graph card beside the bicycle',
        visual:
          'Badger checks every graph-card socket, including disconnected starts, beside the half-built bicycle.',
        x: 18,
        y: 53,
      },
      {
        id: 'post',
        slot: 'anchor',
        label: 'Append after outgoing neighbors',
        value: 'A station joins finish order only after all its targets have finished.',
        detail: 'The sample finish stack becomes [4,2,5,3,0,1].',
        code: 'dfs=func(u int){ seen[u]=true; for _,v:=range adj[u] { if !seen[v] { dfs(v) } }; finish=append(finish,u) }',
        hotspot: 'Held 3 over an empty finish slot',
        visual:
          'Badger holds card 3 over its empty slot while outgoing cards 4 and 5 are already filed.',
        x: 50,
        y: 52,
      },
      {
        id: 'reverse',
        slot: 'turn',
        label: 'Reverse the finish tray',
        value: 'Reversed postorder places every prerequisite source before its target.',
        detail: 'For the sample, return [1,0,3,5,2,4]; any valid topological order is accepted.',
        code: 'for u:=range adj { if !seen[u] { dfs(u) } }; for i,j:=0,len(finish)-1;i<j;i,j=i+1,j-1 { finish[i],finish[j]=finish[j],finish[i] }; return finish',
        hotspot: 'Reversed bicycle build order',
        visual:
          'The distinct completed and reversed trays show the valid order beside the bicycle.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a half-built bicycle clamped in a repair stand, loose parts, a directed graph card, and distinct finish and reversed-order trays',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'card 3 cannot enter the finish tray until cards 4 and 5 are filed, yet the reversed tray puts 3 before both in the bicycle build order',
      means:
        'DFS appends each node after all reachable outgoing neighbors; reversing this postorder makes every directed edge u→v place u before v.',
    },
  }),
  'imp-7-is-graph-bipartite': depthRoom({
    roomId: 'imp-is-graph-bipartite-depth-v3-2026-10-27',
    canonicalName: 'Is Graph Bipartite',
    domain: 'Graph BFS',
    imagePath: '/assets/memory-scene-previews/imp-is-graph-bipartite-depth-v4-2026-10-28.png',
    turn: 'Gigabyte paints the four-seat cycle red and blue by BFS and shows why a side triangle cannot be colored.',
    performer: 'gigabyte',
    mode: 'BFS two-coloring over every component',
    action: 'Gigabyte places the opposite color sash on an uncolored neighbor.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start each unseen component',
        value: 'Use -1 for uncolored, then seed a component with color zero.',
        detail: 'The sample four-cycle can start at node zero with red.',
        code: 'color:=make([]int,len(adj)); for i:=range color { color[i]=-1 }',
        hotspot: 'Uncolored bridge seats',
        visual: 'Gigabyte marks the first seat red while others wait uncolored.',
        x: 18,
        y: 53,
      },
      {
        id: 'paint',
        slot: 'anchor',
        label: 'Paint neighbors opposite',
        value: 'An unseen neighbor receives 1-color[u]; an equal-color edge fails.',
        detail: 'The four-cycle alternates colors around every edge.',
        code: 'for s:=range adj { if color[s]!=-1 { continue }; color[s]=0; q:=[]int{s}; for len(q)>0 { u:=q[0]; q=q[1:]; for _,v:=range adj[u] { if color[v]==-1 { color[v]=1-color[u]; q=append(q,v) } else if color[v]==color[u] { return false } } } }',
        hotspot: 'BFS sash queue',
        visual: 'Gigabyte gives each queued neighbor the opposite sash.',
        x: 50,
        y: 52,
      },
      {
        id: 'decide',
        slot: 'turn',
        label: 'Accept or reject every bridge',
        value: 'All edges joining opposite colors means the graph is bipartite.',
        detail: 'The sample four-cycle returns true; a three-node triangle returns false.',
        code: 'return true',
        hotspot: 'Alternating four-seat loop',
        visual: 'Four seats alternate red and blue; the side triangle conflict remains separate.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a misty arched bridge catacomb with four connected village seats, red and blue sashes, a BFS queue, and a triangle conflict alcove',
      who: 'canonical teal lizard Gigabyte with purple dorsal spines and glowing green belly plate',
      impossible:
        'every bridge in the four-seat loop joins opposite sash colors, while a three-seat triangle forces a same-color bridge',
      means:
        'BFS paints each uncolored neighbor opposite its current node; an edge joining equal colors proves failure, and every component must be seeded.',
    },
  }),
  'imp-48-find-smallest-letter-greater-than-target': depthRoom({
    roomId: 'imp-next-greater-letter-depth-v3-2026-10-27',
    canonicalName: 'Find Smallest Letter Greater Than Target',
    domain: 'Binary Search',
    imagePath: '/assets/memory-scene-previews/imp-next-greater-letter-buffer-v5-2026-10-29.png',
    turn: 'Tya bisects a c,f,j card rail, skips the equal c, and lifts f through the strict-greater gate.',
    performer: 'tya',
    supportingCharacters: [
      {
        id: 'buffer',
        role: 'support',
        mode: 'letter comparison',
        action:
          'Buffer holds a c tile beside the sorted c, f, j rail while Tya finds the first strictly greater letter.',
      },
    ],
    mode: 'upper-bound binary search with wraparound',
    action: 'Tya moves the caliper past a midpoint that is not strictly greater.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Open the sorted letter rail',
        value: 'The result is the first letter strictly greater than target.',
        detail: 'For [c,f,j] and target c, equality is insufficient.',
        code: 'lo,hi:=0,len(letters)',
        hotspot: 'Sorted c,f,j cards',
        visual: 'Tya puts the target c below the sorted letter rail.',
        x: 18,
        y: 53,
      },
      {
        id: 'bisect',
        slot: 'anchor',
        label: 'Move right on equality',
        value: 'If letters[mid]≤target, discard through mid; otherwise keep the left side.',
        detail: 'The lower bound for greater-than-c lands at index one.',
        code: 'for lo<hi { mid:=lo+(hi-lo)/2; if letters[mid]<=target { lo=mid+1 } else { hi=mid } }',
        hotspot: 'Strict-greater caliper',
        visual: 'Tya slides the midpoint marker past equal c toward f.',
        x: 50,
        y: 52,
      },
      {
        id: 'wrap',
        slot: 'turn',
        label: 'Take first greater or wrap',
        value: 'If no card is greater, index n wraps to the first card.',
        detail: 'Return f for target c; target j would wrap to c.',
        code: 'return letters[lo%len(letters)]',
        hotspot: 'f card and wrap chute',
        visual: 'Tya holds f while a small chute loops from the far end to c.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit whitewashed pantry with sorted c,f,j letter cards, a brass midpoint caliper, a strict-greater gate, and a wraparound return chute',
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'target c cannot take the equal c card, so the caliper reaches f; target j falls through a wrap chute back to c',
      means:
        'Binary search the first index with letters[i]>target; if the insertion point is n, return letters[0].',
    },
  }),
  'imp-49-kth-largest-element-in-an-array': depthRoom({
    roomId: 'imp-kth-largest-quickselect-depth-v3-2026-10-27',
    canonicalName: 'Kth Largest Element in an Array',
    domain: 'Quickselect',
    imagePath: '/assets/memory-scene-previews/imp-kth-largest-quickselect-depth-v5-2026-10-29.png',
    turn: 'Tya lifts five from index four after the first pivot closes the irrelevant side.',
    performer: 'tya',
    mode: 'recursive first-pivot quickselect on an input copy',
    action: "Tya plants a divider at the pivot's final rank and retains only the target side.",
    stages: [
      {
        id: 'rank',
        slot: 'data',
        label: 'Convert kth largest to ascending rank',
        value: 'The fifth-smallest rank is zero-based index four.',
        detail: 'For six values and second largest, the reference passes rank n+1-k=5.',
        code: 'n:=len(a); arr:=make([]int,n); copy(arr,a); return btQuickSelect(arr,0,n-1,n+1-k)',
        hotspot: 'Target index-four marker',
        visual: 'Six rank sockets put the selected five above index four.',
        x: 18,
        y: 53,
      },
      {
        id: 'partition',
        slot: 'anchor',
        label: 'Partition around first pivot',
        value: 'Smaller weights move left; the pivot settles at its final sorted rank.',
        detail: 'Duplicates remain separate elements when ranks are counted.',
        code: 'pivot:=a[start]; pos:=start; for i:=start+1;i<=end;i++ { if a[i]<pivot { pos++; a[pos],a[i]=a[i],a[pos] } }; a[start],a[pos]=a[pos],a[start]; return pos',
        hotspot: 'Pivot divider and two weight sides',
        visual: 'The first pivot three settles at index two and closes its left side.',
        x: 50,
        y: 52,
      },
      {
        id: 'select',
        slot: 'turn',
        label: 'Search only target side',
        value: 'When pivot index equals target, that value is the answer.',
        detail: 'The second largest value of [3,2,1,5,6,4] is 5.',
        code: 'pivotIdx:=btPartition(a,start,end); if pivotIdx==k-1 { return a[pivotIdx] }; if k-1<pivotIdx { return btQuickSelect(a,start,pivotIdx-1,k) }; return btQuickSelect(a,pivotIdx+1,end,k)',
        hotspot: 'Selected 5 weight',
        visual: 'Tya lifts five from index four; this sample happens to finish sorted.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit pantry weight rack with six rank sockets, a first-pivot shutter, and Tya lifting five over index four',
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'the first pivot closes one side before Tya lifts the second-largest weight from index four',
      means:
        'Copy the input, partition around the first element, and recurse only into the side containing one-based ascending rank n+1-k.',
    },
  }),
  'imp-50-find-right-interval': depthRoom({
    roomId: 'imp-find-right-interval-depth-v3-2026-10-27',
    canonicalName: 'Find Right Interval',
    domain: 'Binary Search',
    imagePath: '/assets/memory-scene-previews/imp-find-right-interval-depth-v4-2026-10-29.png',
    turn: "Tya matches each ribbon's end to an equal starting ribbon; end four reaches the empty -1 cup.",
    performer: 'tya',
    mode: 'sorted starts plus lower-bound search',
    action:
      'Tya slides the start-time caliper to the first start not earlier than an interval end.',
    stages: [
      {
        id: 'sort',
        slot: 'data',
        label: 'Sort starts with original indices',
        value: "Every start remains paired with its interval's original index.",
        detail: 'Starts 1,2,3 correspond to original indices 2,1,0.',
        code: 'starts:=make([][2]int,len(intervals)); for i,x:=range intervals { starts[i]=[2]int{x[0],i} }; sort.Slice(starts,func(i,j int)bool{return starts[i][0]<starts[j][0]})',
        hotspot: 'Indexed interval ribbons',
        visual: 'Tya separates a sorted start rail from three original-index ribbons.',
        x: 18,
        y: 53,
      },
      {
        id: 'bound',
        slot: 'anchor',
        label: 'Find first start ≥ end',
        value: 'A lower bound skips starts before the current end.',
        detail: 'End 2 finds start 2; end 3 finds start 3; end 4 finds no start.',
        code: 'bound:=func(end int)int { lo,hi:=0,len(starts); for lo<hi { mid:=lo+(hi-lo)/2; if starts[mid][0]<end { lo=mid+1 } else { hi=mid } }; return lo }',
        hotspot: 'Endpoint caliper',
        visual: 'Tya slides the caliper to the first eligible start for each end.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Report original indices',
        value: 'Each interval receives its matching original index or -1.',
        detail: 'For [[3,4],[2,3],[1,2]], return [-1,0,1].',
        code: 'ans:=make([]int,len(intervals)); for i,x:=range intervals { p:=bound(x[1]); if p==len(starts) { ans[i]=-1 } else { ans[i]=starts[p][1] } }; return ans',
        hotspot: 'Endpoint connectors and empty-result cup',
        visual:
          'Green end two meets blue start two, blue end three meets pink start three, and pink end four has no successor.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit appointment pantry with three interval ribbons [3,4],[2,3],[1,2], a sorted start rail, and an empty-result cup',
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'a ribbon can hand off exactly at its end time, but the [3,4] ribbon has no later start and receives -1',
      means:
        'Sort starts with original indices, then lower-bound each end against start values; record that index or -1 if no start remains.',
    },
  }),
  'imp-51-missing-number-in-arithmetic-progression': depthRoom({
    roomId: 'imp-missing-arithmetic-progression-depth-v3-2026-10-27',
    canonicalName: 'Missing Number in Arithmetic Progression',
    domain: 'Binary Search',
    imagePath:
      '/assets/memory-scene-previews/imp-missing-arithmetic-progression-depth-v4-2026-10-29.png',
    turn: 'Tya finds the first off-beat ticket after 7 and inserts the missing 9.',
    performer: 'tya',
    mode: 'binary search first arithmetic-progression mismatch',
    action:
      'Tya compares a midpoint ticket with its expected ruler position and discards the matching half.',
    stages: [
      {
        id: 'diff',
        slot: 'data',
        label: 'Infer the true common step',
        value: 'Both endpoints survived, so their span covers len(a) original steps.',
        detail: 'For [5,7,11,13], diff=(13-5)/4=2.',
        code: 'diff:=(a[len(a)-1]-a[0])/len(a); lo,hi:=0,len(a)-1',
        hotspot: 'Endpoint ruler and four tickets',
        visual: 'Tya aligns the first and last tickets with a uniform step ruler.',
        x: 18,
        y: 53,
      },
      {
        id: 'bisect',
        slot: 'anchor',
        label: 'Find first shifted position',
        value:
          'At index mid, expected is a[0]+mid*diff; a mismatch means the gap is at mid or left.',
        detail: 'The first mismatch is index two, where expected 9 but actual 11.',
        code: 'for lo<hi { mid:=lo+(hi-lo)/2; expected:=a[0]+mid*diff; if a[mid]==expected { lo=mid+1 } else { hi=mid } }',
        hotspot: 'First off-beat ticket',
        visual: 'Tya moves the caliper to the first label that overshoots its position.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Fill the expected gap',
        value: 'The expected value at the first shifted index is the removed term.',
        detail: 'Return 9; a decreasing progression such as [15,13,12] returns 14.',
        code: 'return a[0]+lo*diff',
        hotspot: 'Missing 9 tile',
        visual: 'Tya fits the 9 tile between 7 and 11.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit pantry ticket rail with evenly spaced 5,7,blank,11,13 slots, a two-step brass ruler, and a missing 9 tile',
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'the physical spaces keep the same two-step beat, but the labels jump from 7 to 11 at the missing slot',
      means:
        'Compute the common difference from both surviving endpoints, binary search the first index where a[mid] != a[0]+mid*diff, and return that expected value.',
    },
  }),
  'imp-52-missing-number': depthRoom({
    roomId: 'imp-missing-number-depth-v3-2026-10-27',
    canonicalName: 'Missing Number',
    domain: 'Array Arithmetic',
    imagePath: '/assets/memory-scene-previews/imp-missing-number-leo-v5-2026-10-29.png',
    turn: 'Leo pours blocks 3,0,1 out of the complete 0..3 weight basket and the scale reveals 2.',
    performer: 'leo',
    mode: 'Gauss total minus observed values',
    action: 'Leo removes each present numbered block from the complete-range balance.',
    stages: [
      {
        id: 'total',
        slot: 'data',
        label: 'Weigh the complete range',
        value: 'For n observed values, the full 0..n total is n(n+1)/2.',
        detail: 'For [3,0,1], n=3 and complete total is 6.',
        code: 'remaining:=int64(len(a))*int64(len(a)+1)/2',
        hotspot: 'Complete 0-to-3 total card',
        visual: 'Leo sets the full-range balance to six.',
        x: 18,
        y: 53,
      },
      {
        id: 'subtract',
        slot: 'anchor',
        label: 'Remove every present value',
        value: 'Each observed distinct block is subtracted exactly once.',
        detail: 'Subtract 3, then 0, then 1 from six.',
        code: 'for _,value:=range a { remaining-=int64(value) }',
        hotspot: 'Three present number blocks',
        visual: 'Leo removes blocks 3, 0, and 1 from the balance.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Read the missing remainder',
        value: 'The leftover total is the sole missing range value.',
        detail: 'For [3,0,1], return 2.',
        code: 'return int(remaining)',
        hotspot: 'Missing 2 socket',
        visual: 'Leo points to the unfilled 2 socket and a two-unit balance.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit family pantry with a 0-to-3 number basket, three present blocks 3,0,1, a total-weight balance, and a missing 2 socket',
      who: 'canonical child Leo with short black hair, round glasses, olive jacket, and oversized black boots',
      impossible:
        'the complete 0+1+2+3 balance holds six units, but removing present blocks 3,0,1 leaves the unseen value 2 without looking for a gap in order',
      means:
        'The full range 0..n sums to n(n+1)/2; subtract each observed distinct number, leaving the unique missing value.',
    },
  }),
  'imp-53-find-first-and-last-position-of-element-in-sorte': depthRoom({
    roomId: 'imp-first-last-position-depth-v3-2026-10-27',
    canonicalName: 'Find First and Last Position of Element in Sorted Array',
    domain: 'Binary Search',
    imagePath: '/assets/memory-scene-previews/imp-first-last-position-depth-v5-2026-10-29.png',
    turn: 'Tya sets one brass bookend at the first 8 and another just after the last 8, returning [3,4].',
    performer: 'tya',
    mode: 'lower-bound and upper-bound binary searches',
    action: "Tya slides two independent midpoint calipers to bracket the target's duplicate run.",
    stages: [
      {
        id: 'lower',
        slot: 'data',
        label: 'Find first value ≥ target',
        value: 'The lower bound is the earliest possible target position.',
        detail: 'For target 8, lower bound is index three.',
        code: 'first:=sort.Search(len(nums),func(i int)bool{return nums[i]>=target})',
        hotspot: 'Left bookend caliper',
        visual: 'Tya locates the first jar that is at least eight.',
        x: 18,
        y: 53,
      },
      {
        id: 'upper',
        slot: 'anchor',
        label: 'Find first value > target',
        value: 'The upper bound sits just after the final target.',
        detail: 'For target 8, first greater value 10 is at index five.',
        code: 'end:=sort.Search(len(nums),func(i int)bool{return nums[i]>target})',
        hotspot: 'Right bookend caliper',
        visual: 'Tya sets a second caliper at the first jar greater than eight.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Return the closed target range',
        value: 'If the lower-bound jar is not target, return two -1 markers.',
        detail: 'The sample returns [3,4]; target 6 returns [-1,-1].',
        code: 'if first==len(nums)||nums[first]!=target { return []int{-1,-1} }; return []int{first,end-1}',
        hotspot: 'Clamped 8 run',
        visual: 'Tya points to indices three and four between two brass bookends.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit pantry shelf with sorted number jars 5,7,7,8,8,10, a target-eight marker, and two brass bookend calipers',
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'two equal 8 jars form one visible block, and separate lower/upper searches clamp its exact first and last indices 3 and 4',
      means:
        'Find the first index with value>=target and first with value>target; if the first is target, return [first,upper-1], otherwise [-1,-1].',
    },
  }),
  'imp-54-find-peak-element': depthRoom({
    roomId: 'imp-find-peak-element-depth-v3-2026-10-27',
    canonicalName: 'Find Peak Element',
    domain: 'Binary Search',
    imagePath: '/assets/memory-scene-previews/imp-find-peak-element-depth-v4-2026-10-29.png',
    turn: 'Tya bisects a height-block mountain by its slope and plants a flag on value six at index five.',
    performer: 'tya',
    mode: 'binary search on adjacent slope',
    action:
      'Tya tilts a short slope hinge between midpoint and next block to choose the peak side.',
    stages: [
      {
        id: 'bounds',
        slot: 'data',
        label: 'Bracket a peak',
        value: 'A peak is greater than its neighbors, with outside positions treated as -∞.',
        detail:
          'The sample also has a valid peak at index one, but binary search lands at index five.',
        code: 'lo,hi:=0,len(nums)-1',
        hotspot: 'Seven height blocks',
        visual: 'Tya marks the full terrain range from index zero to six.',
        x: 18,
        y: 53,
      },
      {
        id: 'slope',
        slot: 'anchor',
        label: 'Follow the guaranteed peak side',
        value: 'Downhill to the right keeps [lo,mid]; uphill keeps [mid+1,hi].',
        detail: 'Compare nums[mid] with nums[mid+1], not distant heights.',
        code: 'for lo<hi { mid:=lo+(hi-lo)/2; if nums[mid]>nums[mid+1] { hi=mid } else { lo=mid+1 } }',
        hotspot: 'Midpoint slope hinge',
        visual: 'Tya tests the short slope between neighboring blocks and halves the range.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Plant the peak flag',
        value: 'When lo==hi, that index is a valid strict peak.',
        detail: 'Return index five, whose value six exceeds neighbors five and four.',
        code: 'return lo',
        hotspot: 'Index-five peak flag',
        visual: 'Tya plants a flag above the block marked six at index five.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit miniature terrain shelf with seven height blocks 1,2,1,3,5,6,4, a slope hinge, and a peak flag at index five',
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'Tya never sees every height during search yet a single downhill comparison guarantees a peak remains on one side',
      means:
        'If nums[mid]>nums[mid+1], a peak exists at or left of mid; otherwise a peak exists right of mid. Continue until lo==hi.',
    },
  }),
  'imp-55-leftmost-column-with-at-least-a-one': depthRoom({
    roomId: 'imp-leftmost-column-with-one-depth-v3-2026-10-27',
    canonicalName: 'Leftmost Column with at Least a One',
    domain: 'Matrix Search',
    imagePath: '/assets/memory-scene-previews/imp-leftmost-column-with-one-depth-v4-2026-10-29.png',
    turn: 'Tya follows the 1-left, 0-down staircase across rows 0001, 0011, 0111 and reports column one.',
    performer: 'tya',
    mode: 'top-right staircase elimination',
    action: 'Tya steps left from a lit lamp and down from a dark lamp.',
    stages: [
      {
        id: 'corner',
        slot: 'data',
        label: 'Start in the top-right corner',
        value: 'Each row is sorted 0s then 1s.',
        detail: 'The sample rows are 0001, 0011, 0111.',
        code: 'rows,cols:=binaryMatrix.Dimensions(); r,c:=0,cols-1; answer:=-1',
        hotspot: 'Top-right lamp',
        visual: 'Tya places the marker on the upper-right lamp.',
        x: 18,
        y: 53,
      },
      {
        id: 'walk',
        slot: 'anchor',
        label: 'Left on one, down on zero',
        value: 'A 1 updates the candidate column; a 0 eliminates the rest of that row to its left.',
        detail: 'The staircase reaches column one in the third row.',
        code: 'for r<rows&&c>=0 { if binaryMatrix.Get(r,c)==1 { answer=c; c-- } else { r++ } }',
        hotspot: 'Staircase caliper',
        visual: 'Tya traces a left-and-down path over the lamp panel.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Return earliest lit column',
        value: 'If no 1 was encountered, answer remains -1.',
        detail: 'The sample returns column one; an all-zero panel returns -1.',
        code: 'return answer',
        hotspot: 'Column-one lamp marker',
        visual: 'Tya points to the earliest column containing a lit lamp.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: "a sunlit pantry wall with a 3×4 binary lamp panel, each row's dark lamps before lit lamps, and a top-right staircase caliper",
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'Tya starts at the far upper-right light and finds the earliest lit column by walking only left on light and down on dark',
      means:
        'From the top-right, a 1 may improve the leftmost answer and moves left; a 0 proves every lamp to its left in that row is 0, so move down.',
    },
  }),
  'imp-56-squares-of-a-sorted-array': depthRoom({
    roomId: 'imp-squares-sorted-array-depth-v3-2026-10-27',
    canonicalName: 'Squares of a Sorted Array',
    domain: 'Two Pointers',
    imagePath: '/assets/memory-scene-previews/imp-squares-sorted-array-depth-v4-2026-10-29.png',
    turn: 'Tya compares -4 and 10 at opposite ends, files the larger square at the right, and finishes [0,1,9,16,100].',
    performer: 'tya',
    mode: 'opposing two pointers with descending fill',
    action: 'Tya moves only the caliper whose endpoint has the larger square.',
    stages: [
      {
        id: 'ends',
        slot: 'data',
        label: 'Clamp both sorted ends',
        value: 'The largest remaining absolute value is always at one end.',
        detail: 'For [-4,-1,0,3,10], compare squares 16 and 100 first.',
        code: 'out:=make([]int,len(nums)); left,right:=0,len(nums)-1',
        hotspot: 'Opposite-end calipers',
        visual: 'Tya grips the -4 and 10 endpoints of the sorted rack.',
        x: 18,
        y: 53,
      },
      {
        id: 'fill',
        slot: 'anchor',
        label: 'Put larger square at the back',
        value: 'Fill output slots from right to left, moving the chosen endpoint inward.',
        detail: 'Ten produces 100 in the last slot before -4 produces 16.',
        code: 'for write:=len(nums)-1;write>=0;write-- { a,b:=nums[left]*nums[left],nums[right]*nums[right]; if a>b { out[write]=a; left++ } else { out[write]=b; right-- } }',
        hotspot: 'Right-to-left output rack',
        visual: 'Tya places the larger endpoint square into the rightmost empty slot.',
        x: 50,
        y: 52,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Read ascending squares',
        value: 'Every original element was consumed once; the completed rack is sorted.',
        detail: 'Return [0,1,9,16,100].',
        code: 'return out',
        hotspot: 'Five sorted square blocks',
        visual: 'Tya reveals five ascending square blocks in the final rack.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a sunlit linear pantry with sorted signed number blocks -4,-1,0,3,10, opposite-end brass calipers, and a five-slot output rack filled from the right',
      who: 'canonical young athlete Tya with a high ponytail and pink hoodie bearing a T',
      impossible:
        'the leftmost negative block can square larger than middle positive blocks, yet choosing the larger endpoint square from the back keeps the output sorted',
      means:
        'The largest remaining absolute value is at one sorted-array end; square that end into the last open output slot, then move only its pointer inward.',
    },
  }),
};
