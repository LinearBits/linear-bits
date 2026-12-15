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

export const remainingDepthRoomsL: Readonly<Record<string, DepthRoom>> = {
  'imp-0-06-print-all-paths-from-source-to-destination': depthRoom({
    roomId: 'graph-print-all-paths-depth-v3-2026-10-27',
    canonicalName: 'Print All Paths from Source to Destination',
    domain: 'DFS and Backtracking',
    imagePath: '/assets/memory-scene-previews/graph-print-all-paths-depth-v5-rug-2026-10-29.png',
    turn: 'Badger follows each one-way maze branch, snapshots a complete route, and rewinds his thread before trying another branch.',
    performer: 'badger',
    mode: 'DFS path enumeration with on-path visited guard and backtracking',
    action: 'Badger rewinds one yarn branch after saving a destination route.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Start a path at the source',
        value: 'The active thread holds exactly the nodes on the current route.',
        detail: 'If src equals dest, the only result is [[src]].',
        code: 'seen:=make([]bool,len(adj)); path:=[]int{}; ans:=[][]int{}; var dfs func(int)',
        hotspot: 'Source thread and one-way doors',
        visual: 'Badger anchors a thread at the source before entering the directed maze.',
        x: 18,
        y: 54,
      },
      {
        id: 'recurse',
        slot: 'anchor',
        label: 'Follow an unseen outgoing door',
        value:
          'DFS explores each listed next station only while it is absent from the current path.',
        detail:
          'A path may reuse a station across different answers, but never twice inside one answer.',
        code: 'dfs=func(u int){ seen[u]=true; path=append(path,u); if u==dest { ans=append(ans,append([]int(nil),path...)) } else { for _,v:=range adj[u] { if !seen[v] { dfs(v) } } };',
        hotspot: 'Deep branch thread',
        visual: 'Badger follows one directed branch while another waits for backtracking.',
        x: 50,
        y: 52,
      },
      {
        id: 'snapshot',
        slot: 'turn',
        label: 'Save, then rewind',
        value: 'At the destination, copy the current path before undoing its last node.',
        detail:
          'For adj [[1,2],[3],[3,4],[5],[5],[]], src 0, dest 5, return three paths: [0,1,3,5], [0,2,3,5], [0,2,4,5].',
        code: 'path=path[:len(path)-1]; seen[u]=false }; dfs(src); return ans',
        hotspot: 'Three finished route trays',
        visual:
          'Three distinct complete yarn routes sit in separate trays while Badger rewinds one branch.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a family catacomb maze with one-way doors, an on-path yarn thread, and three finished route trays',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'one source-to-destination route is saved while the same thread rewinds to discover another without revisiting a station inside either route',
      means:
        'mark a node on the current DFS path, snapshot at destination, then unmark and pop when backtracking',
    },
  }),
  'imp-3-remove-invalid-parentheses': depthRoom({
    roomId: 'graph-remove-invalid-parentheses-depth-v3-2026-10-27',
    canonicalName: 'Remove Invalid Parentheses',
    domain: 'Strings and BFS',
    imagePath:
      '/assets/memory-scene-previews/graph-remove-invalid-parentheses-depth-v5-rug-2026-10-29.png',
    turn: 'Gigabyte removes one parenthesis hook per level and stops at the first shallow tray containing two distinct balanced strips.',
    performer: 'gigabyte',
    mode: 'BFS deletion levels with validity check and deduplication',
    action: 'Gigabyte lifts one parenthesis hook from a candidate strip.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Put the original strip at level zero',
        value: 'A queue and seen set ensure each distinct candidate is examined once.',
        detail: 'The source strip ()())() is invalid and begins at removal depth zero.',
        code: "q:=[]string{s}; seen:=map[string]bool{s:true}; valid:=func(x string)bool { bal:=0; for _,ch:=range x { if ch=='(' { bal++ } else if ch==')' { bal--; if bal<0 { return false } } }; return bal==0 }",
        hotspot: 'Original parenthesis strip',
        visual: 'One flawed clay-hook strip sits in the shallowest queue tray.',
        x: 18,
        y: 53,
      },
      {
        id: 'expand',
        slot: 'anchor',
        label: 'Remove one parenthesis only',
        value: 'Generate the next level by deleting each parenthesis position, never a letter.',
        detail: 'Repeated deletions may yield the same string, so the seen gate admits it once.',
        code: "expand:=func(cur string){ for i,ch:=range cur { if ch!='('&&ch!=')' { continue }; next:=cur[:i]+cur[i+1:]; if !seen[next] { seen[next]=true; q=append(q,next) } } }",
        hotspot: 'One-hook deletion jig',
        visual:
          'Gigabyte lifts a single curved hook while the duplicate gate blocks identical strips.',
        x: 50,
        y: 52,
      },
      {
        id: 'first-valid',
        slot: 'turn',
        label: 'Finish the first valid level',
        value: 'All valid strings at the first successful BFS depth use the fewest deletions.',
        detail:
          'For ()())(), return [(())(), ()()()] after one removal; do not explore deeper levels.',
        code: 'for len(q)>0 { size:=len(q); ans:=[]string{}; for i:=0;i<size;i++ { cur:=q[0]; q=q[1:]; if valid(cur) { ans=append(ans,cur) } else { expand(cur) } }; if len(ans)>0 { return ans } }; return []string{""}',
        hotspot: 'Two balanced shallow strips',
        visual:
          'The final tray holds two distinct balanced strips; any deeper queued candidates remain unprocessed.',
        x: 81,
        y: 52,
      },
    ],
    probe: {
      room: 'a tile-weaver workbench with parenthesis-hook strips, FIFO depth trays, and a duplicate gate',
      who: 'canonical teal BFS lizard Gigabyte with purple spines and a glowing green belly plate',
      impossible:
        'two balanced strips survive after one hook removal while no deeper deletion level is processed',
      means:
        'BFS through one-deletion levels, deduplicate candidates, and return all valid strings from the first valid level',
    },
  }),
  'imp-4-floyd-city-of-blinding-lights': depthRoom({
    roomId: 'graph-floyd-city-depth-v3-2026-10-27',
    canonicalName: 'Floyd: City of Blinding Lights',
    domain: 'All-Pairs Shortest Paths',
    imagePath: '/assets/memory-scene-previews/graph-floyd-city-depth-v5-rug-2026-10-29.png',
    turn: 'Prof. Quest permits one more intermediate city and replaces a longer travel ribbon with a shorter route through it.',
    performer: 'prof-quest',
    mode: 'Floyd-Warshall intermediate-city dynamic programming',
    action: 'Prof. Quest opens one intermediate-city gate and shortens a route ledger entry.',
    stages: [
      {
        id: 'initialize',
        slot: 'data',
        label: 'Start with direct roads',
        value:
          'Each city is zero from itself, absent routes are infinity, and parallel roads keep the cheaper fare.',
        detail: 'The sample includes road 0→2 of cost 8 and a shorter multi-stop alternative.',
        code: 'inf:=math.MaxInt/4; dist:=make([][]int,n); for i:=0;i<n;i++ { dist[i]=make([]int,n); for j:=0;j<n;j++ { dist[i][j]=inf }; dist[i][i]=0 }; for _,e:=range edges { u,v,w:=e[0],e[1],e[2]; if w<dist[u][v] { dist[u][v]=w } }',
        hotspot: 'One-way road and blank ledger',
        visual: 'Quest prepares directed gates and leaves impossible route cells blank.',
        x: 18,
        y: 52,
      },
      {
        id: 'relax',
        slot: 'anchor',
        label: 'Admit an intermediate city',
        value:
          'With city k allowed, keep the shorter of the old route and one that goes through k.',
        detail:
          'The k loop must enclose both endpoint loops so previous intermediate layers are already settled.',
        code: 'for k:=0;k<n;k++ { for i:=0;i<n;i++ { for j:=0;j<n;j++ { if dist[i][k]!=inf&&dist[k][j]!=inf&&dist[i][k]+dist[k][j]<dist[i][j] { dist[i][j]=dist[i][k]+dist[k][j] } } } }',
        hotspot: 'Intermediate stop gate',
        visual:
          'Quest opens one city gate and replaces a long ribbon with a shorter connected route.',
        x: 50,
        y: 52,
      },
      {
        id: 'query',
        slot: 'turn',
        label: 'Read reachable route lengths',
        value: 'The completed matrix answers each requested pair; infinity becomes -1.',
        detail:
          'For roads [0,1,3],[1,2,2],[2,3,4],[0,2,8],[1,3,12], the route 0→3 costs 9 while 2→0 is unreachable.',
        code: 'ans:=[]int{}; for _,query:=range queries { x,y:=query[0],query[1]; if dist[x][y]==inf { ans=append(ans,-1) } else { ans=append(ans,dist[x][y]) } }; return ans',
        hotspot: 'Shortest-route result ledger',
        visual:
          'The final route ledger shows a three-road path while a reverse blank stays unreachable.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a four-city miniature travel map with one-way road gates, route ribbons, and an all-pairs ledger',
      who: 'one canonical white-haired explorer Prof. Quest with brass forehead goggles, a strapped field backpack, and bottom-up legs at least three times his compact crown-to-waist upper body',
      impossible:
        'a route gets shorter when an extra city is permitted, while an unreachable reverse route remains blank',
      means:
        'initialize cheapest directed roads, run k-outer Floyd-Warshall relaxations, and answer each query or -1',
    },
  }),
  'imp-16-detonate-the-maximum-bombs': depthRoom({
    roomId: 'graph-detonate-bombs-depth-v3-2026-10-27',
    canonicalName: 'Detonate the Maximum Bombs',
    domain: 'Directed Graph Search',
    imagePath: '/assets/memory-scene-previews/graph-detonate-bombs-depth-v4-rug-2026-10-29.png',
    turn: 'Badger triggers one safe festival popper, follows its one-way reach cords through a chain, and finds the largest activation count.',
    performer: 'badger',
    mode: 'directed radius graph plus DFS from every starter',
    action: 'Badger trips one party-popper starter cord.',
    stages: [
      {
        id: 'edges',
        slot: 'data',
        label: 'Build one-way reach cords',
        value: "A trigger goes i→j only when j's center lies within i's radius.",
        detail:
          'Use squared integer distance to avoid floating-point edge mistakes; the reverse edge may be absent.',
        code: 'dx,dy:=int64(bombs[i][0]-bombs[j][0]),int64(bombs[i][1]-bombs[j][1]); r:=int64(bombs[i][2]); if dx*dx+dy*dy<=r*r { adj[i]=append(adj[i],j) }',
        hotspot: 'Reach hoop and one-way cord',
        visual: "One popper center lies inside an earlier popper's transparent radius hoop.",
        x: 19,
        y: 52,
      },
      {
        id: 'flood',
        slot: 'anchor',
        label: 'Follow the triggered chain',
        value: 'A starter reaches its direct targets and every target they activate in turn.',
        detail: 'A visited guard prevents cycles from counting a popper twice.',
        code: 'seen:=make([]bool,len(bombs)); count:=0; var dfs func(int); dfs=func(u int){ if seen[u] { return }; seen[u]=true; count++; for _,v:=range adj[u] { dfs(v) } }',
        hotspot: 'Triggered confetti chain',
        visual: 'Badger follows directed cords through four festival poppers.',
        x: 50,
        y: 52,
      },
      {
        id: 'maximum',
        slot: 'turn',
        label: 'Try each starter',
        value: 'The answer is the largest reach count over all starting poppers.',
        detail:
          'For centers (10,10),(13,13),(16,16),(19,19) with radius 5 and isolated (40,40,1), the maximum is 4.',
        code: 'best:=0; for start:=range bombs { seen=make([]bool,len(bombs)); count=0; dfs(start); if count>best { best=count } }; return best',
        hotspot: 'Four flags and isolated fifth',
        visual: 'Four confetti flags are active while the far fifth popper remains still.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a festival tabletop with circular reach hoops, directed trigger cords, four linked party poppers, and one isolated popper',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'one starter activates four poppers through a chain while a fifth remains untouched beyond every reach hoop',
      means:
        'add directed edges using squared center distance, DFS from each starter, and return the largest reached count',
    },
  }),
  'imp-17-maximal-network-rank': depthRoom({
    roomId: 'graph-maximal-network-rank-depth-v3-2026-10-27',
    canonicalName: 'Maximal Network Rank',
    domain: 'Graph Degree Counting',
    imagePath:
      '/assets/memory-scene-previews/graph-maximal-network-rank-depth-v4-rug-2026-10-29.png',
    turn: 'Prof. Quest combines the incident roads of two cities and folds their shared road into a single count slot.',
    performer: 'prof-quest',
    mode: 'degree sum minus a direct shared edge',
    action:
      'Prof. Quest folds one road ribbon that touches both selected hubs into one tally slot.',
    stages: [
      {
        id: 'degree',
        slot: 'data',
        label: 'Count roads per city',
        value: 'Each undirected road increments the degree at both endpoints.',
        detail: 'In the five-city sample, city 0 has degree 2 and city 1 degree 3.',
        code: 'degree:=make([]int,n); connected:=make([][]bool,n); for i:=range connected { connected[i]=make([]bool,n) }; for _,road:=range roads { a,b:=road[0],road[1]; degree[a]++; degree[b]++; connected[a][b]=true; connected[b][a]=true }',
        hotspot: 'Degree bead ledgers',
        visual: 'Quest counts every road ribbon touching each city building.',
        x: 18,
        y: 53,
      },
      {
        id: 'pair',
        slot: 'anchor',
        label: 'Fold a shared road once',
        value:
          'The connecting road appears at both endpoint degrees but counts once in their union.',
        detail: 'For selected pair (0,1), 2+3-1=4 distinct roads.',
        code: 'i,j:=0,1; rank:=degree[i]+degree[j]; if connected[i][j] { rank-- }',
        hotspot: 'Single folded shared ribbon',
        visual: 'Quest places the hub-to-hub ribbon in only one tally slot.',
        x: 50,
        y: 52,
      },
      {
        id: 'max',
        slot: 'turn',
        label: 'Compare every distinct pair',
        value: 'The maximal network rank is the largest corrected pair total.',
        detail: 'The catalog five-city graph returns 4.',
        code: 'best:=0; for i:=0;i<n;i++ { for j:=i+1;j<n;j++ { rank:=degree[i]+degree[j]; if connected[i][j] { rank-- }; if rank>best { best=rank } } }; return best',
        hotspot: 'Best pair abacus',
        visual: 'The full-size Quest points to four distinct road beads beside the best two hubs.',
        x: 81,
        y: 52,
      },
    ],
    probe: {
      room: 'a five-city planning table with undirected road ribbons, per-city degree beads, and a shared-road fold',
      who: 'canonical white-haired explorer Prof. Quest with brass forehead goggles and a strapped field backpack',
      impossible: 'two hubs have five incident-road ends but only four distinct roads between them',
      means:
        "count each city's degree, test every distinct city pair, and subtract one when they share a direct road",
    },
  }),
  'imp-19-maximum-score-of-a-node-sequence': depthRoom({
    roomId: 'graph-maximum-score-node-sequence-depth-v3-2026-10-27',
    canonicalName: 'Maximum Score of a Node Sequence',
    domain: 'Graph Enumeration',
    imagePath:
      '/assets/memory-scene-previews/graph-maximum-score-node-sequence-depth-v5-rug-2026-10-29.png',
    turn: 'Leo extends a connected middle edge with one high-score neighbor on each side and rejects any repeated station.',
    performer: 'leo',
    mode: 'top-three neighbor pruning around each edge',
    action: 'Leo places the fourth distinct station card into the score tray.',
    stages: [
      {
        id: 'top',
        slot: 'data',
        label: 'Keep three best neighbors per node',
        value: 'Only the top three neighbor scores are needed at each possible middle endpoint.',
        detail: 'At most two neighbor candidates can be excluded by the other path positions.',
        code: 'best:=-1; for _,e:=range edges { u,v:=e[0],e[1]; top[u]=insertTop3(top[u],v,scores); top[v]=insertTop3(top[v],u,scores) }',
        hotspot: 'Top-three neighbor slots',
        visual:
          "Leo sorts station 1's neighbor cards as 2:9, 3:8, 0:5 and station 0's as 2:9, 1:2.",
        x: 19,
        y: 52,
      },
      {
        id: 'extend',
        slot: 'anchor',
        label: 'Extend one middle edge',
        value: 'Choose one neighbor of u and one of v so a-u-v-b has four different nodes.',
        detail: 'Reject a==b, a==v, and b==u; the middle edge itself guarantees u!=v.',
        code: 'for _,e:=range edges { u,v:=e[0],e[1]; for _,a:=range top[u] { for _,b:=range top[v] { if a==v||b==u||a==b { continue }; score:=scores[a]+scores[u]+scores[v]+scores[b];',
        hotspot: 'Four distinct rail stops',
        visual: 'Leo builds one four-station rail path and a stop gate blocks any reused card.',
        x: 50,
        y: 52,
      },
      {
        id: 'best',
        slot: 'turn',
        label: 'Keep the highest score',
        value: 'The best valid four-node path wins; no valid path returns -1.',
        detail: 'For scores [5,2,9,8,4] and the catalog edges, 2-0-1-3 scores 9+5+2+8=24.',
        code: 'if score>best { best=score } } } }; return best',
        hotspot: 'Winning four-card score tray',
        visual:
          'Four distinct station cards with the highest engraved score sum rest in the final tray.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a family toy rail network with engraved station score plates, top-three neighbor slots, and a four-card path tray',
      who: 'canonical eight-year-old inventor Leo with short black hair, round glasses, olive work jacket, and oversized black-and-gold sneakers',
      impossible:
        'the highest four-card score emerges from only a few neighbor cards at each middle edge without reusing a station',
      means:
        "keep each node's top three neighbors, extend every edge with two distinct outer nodes, and take the largest four-score sum",
    },
  }),
  'imp-22-find-degree-of-vertex': depthRoom({
    roomId: 'graph-find-degree-of-vertex-depth-v3-2026-10-27',
    canonicalName: 'Find Degree of Vertex',
    domain: 'Graph Fundamentals',
    imagePath:
      '/assets/memory-scene-previews/graph-find-degree-of-vertex-depth-v4-rug-2026-10-29.png',
    turn: "Prof. Quest opens one city's adjacency drawer and counts the four road ribbons touching that vertex.",
    performer: 'prof-quest',
    mode: 'adjacency row length; directed in-degree plus out-degree',
    action: 'Prof. Quest drops the fourth touching-road bead into the count cup.',
    stages: [
      {
        id: 'choose',
        slot: 'data',
        label: 'Choose the vertex row',
        value: 'In an undirected adjacency list, each edge touching v appears once in row v.',
        detail: 'The six-node sample queries vertex 2.',
        code: 'neighbors:=adj[v]',
        hotspot: 'Chosen city and drawer',
        visual: 'Quest opens only the drawer for the selected central city.',
        x: 18,
        y: 53,
      },
      {
        id: 'count',
        slot: 'anchor',
        label: 'Count touching road ends',
        value: 'The undirected degree is exactly the number of neighbors in that row.',
        detail: 'The sample vertex 2 touches four roads, so deg(2)=4.',
        code: 'degree:=len(adj[v])',
        hotspot: 'Four incident road ribbons',
        visual: 'Four road ribbons attach to the selected city building.',
        x: 50,
        y: 52,
      },
      {
        id: 'directed',
        slot: 'turn',
        label: 'Add incoming and outgoing for directed',
        value: 'If the graph is directed, degree is the sum of in- and out-adjacency counts.',
        detail:
          'The directed side tray distinguishes incoming from outgoing; the undirected example returns 4.',
        code: 'if directed { return len(inAdj[v])+len(outAdj[v]) }; return degree',
        hotspot: 'Result cup and in/out side tray',
        visual:
          'Quest places four beads in the cup; a side appliance separates directed arrivals and departures.',
        x: 82,
        y: 52,
      },
    ],
    probe: {
      room: 'a miniature town with one chosen city, four touching roads, an adjacency drawer, and a directed in/out side tray',
      who: 'canonical white-haired explorer Prof. Quest with brass forehead goggles and a strapped field backpack',
      impossible:
        "a vertex's degree appears from one small drawer without walking the entire city map",
      means:
        'return len(adj[v]) for undirected adjacency, or len(in[v])+len(out[v]) for directed adjacency',
    },
  }),
  'imp-23-detect-cycle': depthRoom({
    roomId: 'graph-detect-cycle-depth-v3-2026-10-27',
    canonicalName: 'Detect Cycle',
    domain: 'DFS Cycle Detection',
    imagePath: '/assets/memory-scene-previews/graph-detect-cycle-depth-v6-rug-2026-10-29.png',
    turn: "Badger's active DFS thread reaches a still-gray station through a directed one-way door and rings the cycle alarm.",
    performer: 'badger',
    mode: 'directed DFS three-color recursion stack; undirected parent exception',
    action:
      'Badger rings the cycle bell as the static 2→0 yarn edge closes on a gray active station.',
    stages: [
      {
        id: 'seed',
        slot: 'data',
        label: 'Track fresh, active, finished',
        value:
          'White nodes are unvisited, gray nodes are on the recursion stack, and black nodes are finished.',
        detail: 'Check every node as a possible DFS start so disconnected components are included.',
        code: 'color:=make([]uint8,len(adj)); var dfs func(int)bool',
        hotspot: 'Gray active tab and black comparison alcove',
        visual: 'Station 0 carries a gray active tab before the thread follows 0→1→2.',
        x: 12,
        y: 27,
      },
      {
        id: 'back-edge',
        slot: 'anchor',
        label: 'A gray neighbor closes the loop',
        value: 'An edge into a currently active node proves a directed cycle.',
        detail:
          'An edge into a black completed node is not a directed back edge; undirected DFS ignores its parent edge.',
        code: 'dfs=func(u int)bool { color[u]=1; for _,v:=range adj[u] { if color[v]==1 { return true }; if color[v]==0&&dfs(v) { return true } }; color[u]=2; return false }',
        hotspot: 'Active gray loop',
        visual:
          'The 2→0 thread returns to a gray active tab, while the separate black finished-state alcove stays silent.',
        x: 50,
        y: 52,
      },
      {
        id: 'decide',
        slot: 'turn',
        label: 'Search every component',
        value: 'Return true on the first gray back edge, or false after all DFS trees finish.',
        detail: 'The directed sample 0→1→2→0 returns true; the acyclic example returns false.',
        code: 'for u:=range adj { if color[u]==0&&dfs(u) { return true } }; return false',
        hotspot: 'Cycle alarm and black comparison',
        visual:
          'The full-size Badger rings the bell for the gray 2→0 back edge; the separate black alcove remains quiet.',
        x: 78,
        y: 31,
      },
    ],
    probe: {
      room: 'a directed catacomb maze with gray active tabs on 0, 1, and 2, an unnumbered black finished-state comparison alcove, one-way arrows, and a cycle bell',
      who: 'canonical needle-felted miner Badger with yellow lamp helmet and denim overalls',
      impossible:
        'a yarn thread returning to a gray active station rings the bell while a link to black finished station does not',
      means:
        'mark DFS entry gray, detect an edge into gray, mark exit black; for undirected edges ignore the immediate parent',
    },
  }),
};
