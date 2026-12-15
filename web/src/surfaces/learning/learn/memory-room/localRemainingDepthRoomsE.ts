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
  characterId?: DepthRoom['performer'];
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
    ...(input.supportingCharacters ? { supportingCharacters: input.supportingCharacters } : {}),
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
    hotspots: input.stages.map(({ id, hotspot, visual, x, y, code, characterId }) => ({
      id,
      label: hotspot,
      x,
      y,
      detail: visual,
      characterId: characterId ?? input.performer,
      factId: id,
      placement: 'authored' as const,
      code,
    })),
    probe: input.probe,
  };
}

export const remainingDepthRoomsE: Readonly<Record<string, DepthRoom>> = {
  'imp-0-01-bfs-shortest-reach': depthRoom({
    roomId: 'graph-bfs-shortest-reach-depth-v3-2026-10-27',
    canonicalName: 'BFS: Shortest Reach',
    domain: 'Graph Search',
    imagePath: '/assets/memory-scene-previews/graph-bfs-shortest-reach-depth-v4-2026-10-28.png',
    turn: 'Gigabyte stamps the next ring of reachable stations with one more six-step ticket while an isolated station remains unstamped.',
    performer: 'gigabyte',
    mode: 'unweighted BFS levels with edge cost six',
    action:
      'The small Gigabyte stamps source station 1 with zero before the FIFO waves reach its neighbors.',
    stages: [
      {
        id: 'build',
        slot: 'data',
        label: 'Build two-way bridges',
        value:
          'Each undirected edge connects both station directions, while every distance starts at -1.',
        detail: 'Nodes are 1..n; a missing start leaves every returned distance at -1.',
        code: 'if start<1||start>n { ans:=make([]int,n); for i:=range ans { ans[i]=-1 }; return ans }; dist:=make([]int,n+1); for i:=range dist { dist[i]=-1 }; for _,e:=range edges { u,v:=e[0],e[1]; adj[u]=append(adj[u],v); adj[v]=append(adj[v],u) }',
        hotspot: 'Two-way toy bridges',
        visual:
          'The left station board holds two-way footbridges, a zero-stamped source, and an isolated gray station.',
        x: 20,
        y: 53,
      },
      {
        id: 'wave',
        slot: 'anchor',
        label: 'Stamp by BFS wave',
        value: 'The first visit to a station uses the fewest equal-cost bridges from the start.',
        detail:
          'Stamp a newly reached neighbor with the current distance plus 6 and enqueue it once.',
        code: 'dist[start]=0; q:=[]int{start}; for len(q)>0 { u:=q[0]; q=q[1:]; for _,v:=range adj[u] { if dist[v]==-1 { dist[v]=dist[u]+6; q=append(q,v) } } }',
        hotspot: 'Six-step wavefront',
        visual:
          'Neighbor huts carry 6, the next ring carries 12, and the last reachable hut carries 18.',
        x: 51,
        y: 55,
      },
      {
        id: 'return',
        slot: 'turn',
        label: 'Omit the start, keep unreachable',
        value:
          'The output lists all other nodes in node order, retaining -1 for an unreachable station.',
        detail: 'The six-station example from start 1 returns [6,6,12,18,-1].',
        code: 'for node:=1;node<=n;node++ { if node!=start { ans=append(ans,dist[node]) } }; return ans',
        hotspot: 'Stamped result and gray station',
        visual: 'A final ring has tickets while one disconnected station remains gray.',
        x: 81,
        y: 53,
      },
    ],
    probe: {
      room: 'a botanical courtyard toy-station board with equal-cost bridges, a FIFO basket, a two-stripe rug, and a disconnected stop',
      who: 'canonical teal BFS lizard Gigabyte with purple spines and a glowing green belly plate',
      impossible:
        'successive station rings receive equal six-step stamps while one station never receives any',
      means:
        'BFS from the start, set a neighbor distance on first enqueue, then emit all non-start distances in node order',
    },
  }),
  'imp-0-03-find-shortest-path-with-bfs': depthRoom({
    roomId: 'graph-find-shortest-path-with-bfs-depth-v3-2026-10-27',
    canonicalName: 'Find Shortest Path with BFS',
    domain: 'Graph Search',
    imagePath:
      '/assets/memory-scene-previews/graph-find-shortest-path-with-bfs-depth-v5-rug-2026-10-29.png',
    turn: 'Gigabyte follows predecessor ribbons backward from a rescued destination hut to the source, revealing one shortest path.',
    performer: 'gigabyte',
    mode: 'BFS distance and predecessor reconstruction',
    action: 'Gigabyte pulls the destination’s predecessor ribbon toward its parent station.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Seed a source and parent ledger',
        value: 'The source starts at distance zero and every other station is unvisited.',
        detail: 'If src equals dst, the shortest path is the single source node.',
        code: 'if src==dst { return []int{src} }; for i:=range dist { dist[i]=-1; pred[i]=-1 }; dist[src]=0; q:=[]int{src}',
        hotspot: 'Source lantern and FIFO basket',
        visual: 'A source lantern waits at the head of the physical queue.',
        x: 19,
        y: 54,
      },
      {
        id: 'discover',
        slot: 'anchor',
        label: 'Record the first parent',
        value: 'A station first reached by BFS has a shortest parent chain.',
        detail: 'Mark on enqueue so a later, longer detour cannot replace the predecessor.',
        code: 'for len(q)>0 { u:=q[0]; q=q[1:]; for _,v:=range adj[u] { if dist[v]==-1 { dist[v]=dist[u]+1; pred[v]=u; q=append(q,v) } } }',
        hotspot: 'First predecessor ribbons',
        visual: 'The first arrival ties each newly lit station to exactly one parent.',
        x: 50,
        y: 51,
      },
      {
        id: 'rebuild',
        slot: 'turn',
        label: 'Walk parents back, then reverse',
        value: 'The destination-to-source ribbon chain becomes the source-to-destination answer.',
        detail:
          'For the seven-node example, one accepted path is [0,2,6,5]; unreachable dst returns nil.',
        code: 'if dist[dst]<0 { return nil }; for v:=dst;v!=-1;v=pred[v] { path=append(path,v) }; for l,r:=0,len(path)-1;l<r;l,r=l+1,r-1 { path[l],path[r]=path[r],path[l] }; return path',
        hotspot: 'Backtracked rescue chain',
        visual:
          'Gigabyte pulls the predecessor ribbons from hut to source, bypassing the longer detour.',
        x: 80,
        y: 50,
      },
    ],
    probe: {
      room: 'a botanical rescue footbridge network with a FIFO lantern basket and one parent ribbon per station',
      who: 'canonical teal BFS lizard Gigabyte with purple spines and a glowing green belly plate',
      impossible:
        'the route is recovered backward from a far hut even though exploration traveled forward',
      means:
        'BFS records first-visit predecessors, then backtracks from destination and reverses the path',
    },
  }),
  'imp-0-04-graph-traversal': depthRoom({
    roomId: 'graph-traversal-depth-v3-2026-10-27',
    canonicalName: 'Graph Traversal',
    domain: 'Graph Search',
    imagePath: '/assets/memory-scene-previews/graph-traversal-depth-v5-rug-2026-10-29.png',
    turn: 'Gigabyte visits the garden network breadth first while Badger’s separate thread shows the deeper DFS order on the same bridges.',
    performer: 'gigabyte',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'depth-first branch comparison',
        action: 'Badger follows the deep yarn thread until it must backtrack.',
      },
    ],
    mode: 'visited-guarded BFS queue and recursive DFS in neighbor order',
    action: 'Gigabyte takes one queued garden station before marking its listed neighbors.',
    stages: [
      {
        id: 'guard',
        slot: 'data',
        label: 'Mark on the first arrival',
        value:
          'Each traversal uses its own visited guard so undirected bridges cannot circle forever.',
        detail: 'Both traversals start at node 0 and take each adjacency list in its given order.',
        code: 'seen:=make([]bool,len(adj)); if len(adj)==0 { return nil }; seen[0]=true',
        hotspot: 'Source and visited markers',
        visual: 'A source marker and visited stamps anchor both paths through the garden.',
        x: 15,
        y: 34,
      },
      {
        id: 'dfs',
        slot: 'anchor',
        label: 'Badger dives before backing out',
        value: 'DFS explores one listed neighbor recursively before the next sibling.',
        detail: 'For the six-node example, DFS visits [0,1,3,5,4,2].',
        code: 'var dfs func(int); dfs=func(u int){ seen[u]=true; order=append(order,u); for _,v:=range adj[u] { if !seen[v] { dfs(v) } } }; dfs(0)',
        hotspot: 'Badger’s deep yarn thread',
        visual: 'Badger follows one branch deeply before returning to a later sibling.',
        x: 84,
        y: 40,
        characterId: 'badger',
      },
      {
        id: 'bfs',
        slot: 'turn',
        label: 'Gigabyte drains a FIFO layer',
        value: 'BFS visits queued peers before their children, in adjacency-list order.',
        detail: 'On the same six-node graph, BFS visits [0,1,2,3,4,5].',
        code: 'seen=make([]bool,len(adj)); order=nil; seen[0]=true; q:=[]int{0}; for len(q)>0 { u:=q[0]; q=q[1:]; order=append(order,u); for _,v:=range adj[u] { if !seen[v] { seen[v]=true; q=append(q,v) } } }; return order',
        hotspot: 'Breadth-first result ribbon',
        visual: 'The completed queue ribbon records the sibling layer before deeper stations.',
        x: 65,
        y: 36,
      },
    ],
    probe: {
      room: 'a botanical garden bridge network with a FIFO visit tray and Badger’s separate deep yarn path',
      who: 'canonical teal BFS lizard Gigabyte with Badger as the canonical DFS witness',
      impossible:
        'the same connected garden produces two different visit ribbons without revisiting any station',
      means:
        'mark visited on first discovery; DFS recurses down one branch while BFS drains the queue in neighbor order',
    },
  }),
  'imp-0-05-has-path-from-source-to-destination': depthRoom({
    roomId: 'graph-has-path-from-source-to-destination-depth-v3-2026-10-27',
    canonicalName: 'Has Path from Source to Destination',
    domain: 'Graph Search',
    imagePath:
      '/assets/memory-scene-previews/graph-has-path-from-source-to-destination-depth-v5-rug-2026-10-29.png',
    turn: 'Gigabyte rings a rescue bell the instant his BFS wave reaches the target hut, while a separated island remains unreachable.',
    performer: 'gigabyte',
    mode: 'BFS reachability with early success',
    action: 'Gigabyte checks the next dequeued dock against the target hut.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'The source is already reachable',
        value: 'A start equal to the destination answers true before crossing any bridge.',
        detail: 'Otherwise mark src as seen and place it in the FIFO basket.',
        code: 'if src==dst { return true }; seen:=make([]bool,len(adj)); seen[src]=true; q:=[]int{src}',
        hotspot: 'Marked source dock',
        visual: 'Gigabyte sets the source token into the queue basket.',
        x: 20,
        y: 53,
      },
      {
        id: 'spread',
        slot: 'anchor',
        label: 'Expand without revisiting',
        value: 'Each reachable dock enters the basket once, even around a cycle.',
        detail: 'Mark a neighbor when enqueued, not after it may have been enqueued again.',
        code: 'for _,v:=range adj[u] { if !seen[v] { seen[v]=true; q=append(q,v) } }',
        hotspot: 'Reachable bridge wave',
        visual: 'The marked docks spread over physical bridges without crossing the island gap.',
        x: 51,
        y: 52,
      },
      {
        id: 'decide',
        slot: 'turn',
        label: 'Ring at destination or exhaust',
        value: 'Finding dst answers true immediately; an empty queue without it answers false.',
        detail:
          'The connected six-node sample returns true; the two disconnected triangles return false.',
        code: 'for len(q)>0 { u:=q[0]; q=q[1:]; if u==dst { return true }; for _,v:=range adj[u] { if !seen[v] { seen[v]=true; q=append(q,v) } } }; return false',
        hotspot: 'Rescue bell and island gap',
        visual:
          'The target bell is reached on the connected side; a second hut sits beyond a broken span.',
        x: 81,
        y: 52,
      },
    ],
    probe: {
      room: 'a botanical canal-lock rescue map with a FIFO basket, reachable docks, and a separated island',
      who: 'canonical teal BFS lizard Gigabyte with purple spines and a glowing green belly plate',
      impossible:
        'the bell rings as soon as one hut is reached while a visible island cannot be reached at all',
      means:
        'BFS from src with a visited set; return true on reaching dst and false only after the queue empties',
    },
  }),
  'imp-1-subset-component': depthRoom({
    roomId: 'graph-subset-component-depth-v3-2026-10-27',
    canonicalName: 'Subset Component',
    domain: 'Union Find',
    imagePath: '/assets/memory-scene-previews/graph-subset-component-depth-v5-rug-2026-10-29.png',
    turn: 'Bruno connects punched bit hooks for one selected card, counts the remaining clusters, then repeats for each include-or-exclude subset.',
    performer: 'bruno',
    supportingCharacters: [
      {
        id: 'badger',
        role: 'witness',
        mode: 'depth-first subset enumeration',
        action:
          'Badger follows the include-or-exclude punched-card branch to one subset leaf while Bruno resets the DSU there.',
      },
    ],
    mode: 'subset enumeration with a fresh 64-bit DSU at every leaf',
    action: 'Bruno clips one smaller bit-hook balloon cluster under the larger cluster leader.',
    stages: [
      {
        id: 'subsets',
        slot: 'data',
        label: 'Choose or skip each card',
        value: 'Every input number creates an include branch and an exclude branch.',
        detail:
          'A single-bit 2 card does not join any hooks, but still doubles the number of subsets counted.',
        code: 'var visit func(int,[]uint64); visit=func(i int,chosen []uint64){ if i<len(d) { visit(i+1,chosen); visit(i+1,append(chosen,d[i])); return }; countChosen(chosen) }; visit(0,nil)',
        hotspot: 'Include-or-skip card stacks',
        visual: 'The left worktop separates selected circuit cards from skipped cards.',
        x: 20,
        y: 53,
      },
      {
        id: 'unite',
        slot: 'anchor',
        label: 'Union all set bits on selected cards',
        value:
          'Each leaf starts with 64 separate bit hooks, and each selected number joins its own set bits.',
        detail:
          'For [5,9], bits 0,2,3 become one cluster; 61 other bits remain alone, so components=62.',
        code: 'parent,size:=make([]int,64),make([]int,64); for b:=range parent { parent[b]=b; size[b]=1 }; var find func(int)int; find=func(x int)int { if parent[x]!=x { parent[x]=find(parent[x]) }; return parent[x] }; unite:=func(a,b int)bool { ra,rb:=find(a),find(b); if ra==rb { return false }; if size[ra]<size[rb] { ra,rb=rb,ra }; parent[rb]=ra; size[ra]+=size[rb]; return true }; components:=64; for _,x:=range chosen { first:=-1; for b:=0;b<64;b++ { if x&(uint64(1)<<uint(b))!=0 { if first<0 { first=b } else if unite(first,b) { components-- } } } }',
        hotspot: 'Sixty-four hook cluster board',
        visual: 'Bruno clips the punched hooks of one selected card into a shared leader cluster.',
        x: 50,
        y: 51,
      },
      {
        id: 'sum',
        slot: 'turn',
        label: 'Add every leaf’s component count',
        value: 'The answer sums the remaining DSU cluster counts over all subsets.',
        detail:
          'For d=[2,5,9], counts for [5,9] choices are 64,63,63,62; the single-bit 2 doubles their sum to 504.',
        code: 'total+=components',
        hotspot: 'Component tally ledger',
        visual: 'Bruno adds the cluster tally for this subset to the finished-card ledger.',
        x: 81,
        y: 51,
      },
    ],
    probe: {
      room: 'a warm family workshop with a sixty-four-hook bit board, selected circuit cards, balloon clusters, and a tally ledger',
      who: 'canonical bald, bearded master builder Bruno in his black UNO tee',
      impossible: 'a one-hole card doubles the total ledger without joining any bit-hook clusters',
      means:
        'enumerate every subset, reset a 64-bit DSU, union set bits on selected numbers, and add each leaf component count',
    },
  }),
  'imp-8-merging-communities': depthRoom({
    roomId: 'graph-merging-communities-depth-v3-2026-10-27',
    canonicalName: 'Merging Communities',
    domain: 'Union Find',
    imagePath:
      '/assets/memory-scene-previews/graph-merging-communities-depth-v4-rug-2026-10-29.png',
    turn: 'Bruno joins the smaller picnic-basket community beneath a larger leader and answers a size query from the leader’s bead count.',
    performer: 'bruno',
    mode: 'DSU with path compression, union by size, and root-size queries',
    action: 'Bruno fastens one smaller balloon cluster cord to the larger community leader.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Begin with single-person communities',
        value: 'Each person is their own leader with community size one.',
        detail: 'For six people, there are initially six separate basket-token loops.',
        code: 'parent,size:=make([]int,n+1),make([]int,n+1); for i:=1;i<=n;i++ { parent[i]=i; size[i]=1 }',
        hotspot: 'Separate picnic basket tokens',
        visual: 'Six baskets each hold one balloon string and one tally bead.',
        x: 19,
        y: 54,
      },
      {
        id: 'merge',
        slot: 'anchor',
        label: 'Find leaders and attach smaller',
        value:
          'Only roots join; path compression shortens future searches and union by size keeps trees shallow.',
        detail: 'After merging (1,2) and (3,4), merge (2,4) to form a four-person community.',
        code: 'var find func(int)int; find=func(x int)int { if parent[x]!=x { parent[x]=find(parent[x]) }; return parent[x] }; ra,rb:=find(a),find(b); if ra!=rb { if size[ra]<size[rb] { ra,rb=rb,ra }; parent[rb]=ra; size[ra]+=size[rb] }',
        hotspot: 'Leader clasp and shortcut cord',
        visual:
          'Bruno clips a smaller balloon cluster under the larger root and straightens a member’s path.',
        x: 50,
        y: 51,
      },
      {
        id: 'query',
        slot: 'turn',
        label: 'Read the root’s size',
        value: 'Q i reports the bead count on i’s current leader, once per query line.',
        detail: 'The six-person operation sequence prints 2, 4, 2, 6 in that order.',
        code: 'if op=="Q" { fmt.Fprintln(out,size[find(i)]) }',
        hotspot: 'Leader bead tally',
        visual: 'The full-size Bruno counts one leader’s attached beads for the query.',
        x: 81,
        y: 51,
      },
    ],
    probe: {
      room: 'a neighborhood block-party workshop with picnic-basket people tokens, leader balloon strings, and bead tallies',
      who: 'canonical bald, bearded master builder Bruno in his black UNO tee',
      impossible:
        'a basket far from the leader can still reveal the whole community’s size with one shortened cord',
      means:
        'find the compressed root, union smaller root under larger and update size, then answer Q from the root size',
    },
  }),
};
