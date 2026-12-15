import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: n = 6, edges 1-2, 1-3, 2-4, 3-4, 4-5, start 1 → [6, 6, 12, 18, -1].
 * Traced in list order: pass 1 sets 2 = 6, 3 = 6, 4 = 12 (3-4 only ties), 5 = 18;
 * pass 2 changes nothing → stop.
 * Extra step, same town with the list backwards (4-5, 3-4, 2-4, 1-3, 1-2) to show
 * why passes repeat: pass 1 sets 3 = 6, 2 = 6; pass 2 sets 4 = 12; pass 3 sets
 * 5 = 18; pass 4 is quiet → stop. Same answer.
 */

const town: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: '1', x: 6, y: 50 },
    { id: '2', x: 34, y: 12 },
    { id: '3', x: 34, y: 88 },
    { id: '4', x: 62, y: 50 },
    { id: '5', x: 92, y: 50 },
    { id: '6', x: 92, y: 6 },
  ],
  edges: [
    { from: '1', to: '2', weight: 6 },
    { from: '1', to: '3', weight: 6 },
    { from: '2', to: '4', weight: 6 },
    { from: '3', to: '4', weight: 6 },
    { from: '4', to: '5', weight: 6 },
  ],
};

const start = { '1': '0', '2': '∞', '3': '∞', '4': '∞', '5': '∞', '6': '∞' };
const final = { '1': '0', '2': '6', '3': '6', '4': '12', '5': '18', '6': '∞' };
const roads = ['1-2', '1-3', '2-4', '3-4', '4-5'];
const backwards = ['4-5', '3-4', '2-4', '1-3', '1-2'];

const spec: ScribbleSpec = {
  itemId: 'imp-0-01-bfs-shortest-reach',
  solution: {
    approachId: 'bellman-ford-relaxation',
    label: 'Bellman-Ford relaxation',
    file: 'variants/bellman-ford.go',
  },
  title: 'BFS Shortest Reach by Bellman-Ford',
  kicker: 'Six houses, a list of 6 km roads, and passes until no distance shrinks',
  steps: [
    {
      id: 'story',
      label: 'The town',
      title: 'How far is every house?',
      tone: 'teal',
      body: [
        'You live in [[teal|house 1]]. Roads join some houses, and **every road is 6 km** long.',
        'For each other house, how far is the shortest drive? If no road reaches it, the answer is [[red|−1]].',
      ],
      note: 'Shortest = fewest roads. Distance = roads × 6.',
      scene: {
        kind: 'story',
        headline: 'Fewest roads to every house',
        props: [
          { icon: 'house', label: 'Your house', sub: 'house 1', tone: 'teal' },
          { icon: 'car', label: 'Every road', sub: 'is 6 km', tone: 'orange', badge: '6' },
          { icon: 'map', label: 'Other houses', sub: 'how far?', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: check every road in the list, pass after pass.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'The town and its road list',
      tone: 'blue',
      body: [
        'Each house is a **node**, each road an **edge**. The roads come as a list: 1-2, 1-3, 2-4, 3-4, 4-5. House 6 has no roads at all.',
        'This way writes [[purple|∞]] for “not reached yet” and only turns it into −1 at the very end.',
      ],
      note: 'The code’s ∞ is the biggest number an int can hold.',
      scene: {
        ...town,
        headline: 'Only house 1 knows its distance',
        frames: [
          {
            hint: 'House 1 is 0 km from itself. Every other house starts at ∞.',
            nodes: { '1': 'current' },
            tags: start,
            strip: { label: 'roads', items: roads },
          },
        ],
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Ripple out, or check every road?',
      tone: 'pink',
      body: [
        'The main way spreads out in [[blue|ripples]] with a queue, so the first time it reaches a house is already the shortest way.',
        'This way has no queue. It walks down the [[orange|road list]] and asks each road: does either end get closer through the other end? It repeats whole passes until one changes nothing.',
      ],
      note: 'Same distances at the end — this way just may look at every road many times.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to measure the town',
        cards: [
          {
            title: 'Ripple out',
            lines: ['a queue of houses', 'first touch = shortest', 'the main way'],
            value: 'V + E',
            tone: 'blue',
            icon: 'water',
          },
          {
            title: 'Check every road',
            lines: [
              'go down the road list',
              'fix any distance that shrinks',
              'repeat until nothing does',
            ],
            value: 'V × E',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
        footer: 'V = houses, E = roads. Here we follow the road checks.',
      },
    },
    {
      id: 'one-road',
      label: 'One road, two ways',
      title: 'Each road asks both of its ends',
      tone: 'orange',
      body: [
        'A road from house a to house b is checked in **both** directions. If a’s distance + 6 is shorter than b’s, b gets the shorter distance — and the same the other way round.',
        'A house still at ∞ can’t help anyone, so the code skips it.',
      ],
      note: 'This check is called **relaxing** the road.',
      scene: {
        kind: 'cards',
        headline: 'Two questions per road a-b',
        cards: [
          {
            title: 'a helps b?',
            lines: ['a is not ∞, and', 'a + 6 < b?', 'yes → b = a + 6'],
            value: 'a → b',
            tone: 'green',
          },
          {
            title: 'b helps a?',
            lines: ['b is not ∞, and', 'b + 6 < a?', 'yes → a = b + 6'],
            value: 'b → a',
            tone: 'orange',
          },
        ],
        footer: 'Any change sets changed = true: another pass is needed.',
      },
    },
    {
      id: 'pass-1',
      label: 'Pass 1',
      title: 'Down the road list',
      tone: 'green',
      body: [
        'The [[yellow|to do]] pile is the rest of the road list in this pass. Take the front road and ask both of its ends.',
        'In this list order every road comes after the road that reaches it, so one pass sets every distance. The code still runs a second pass to make sure.',
      ],
      note: 'Green road: a distance shrank. Dashed: the road changed nothing.',
      scene: {
        ...town,
        headline: 'Front of the pile is checked next',
        frames: [
          {
            hint: 'Pass 1 starts. Only house 1 has a distance; the roads wait in list order.',
            nodes: { '1': 'current' },
            tags: start,
            strip: { label: 'to do', items: roads },
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Road 1-2: 0 + 6 = 6 beats ∞, so house 2 gets 6. The other way, 6 + 6 can’t beat 0.',
            nodes: { '1': 'visited', '2': 'visited' },
            tags: { ...start, '2': '6' },
            edges: [{ from: '1', to: '2', tone: 'green' }],
            strip: { label: 'to do', items: roads.slice(1) },
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Road 1-3: house 3 gets 0 + 6 = 6.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited' },
            tags: { ...start, '2': '6', '3': '6' },
            edges: [{ from: '1', to: '3', tone: 'green' }],
            strip: { label: 'to do', items: roads.slice(2) },
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Road 2-4: house 4 gets 6 + 6 = 12.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'visited' },
            tags: { ...start, '2': '6', '3': '6', '4': '12' },
            edges: [{ from: '2', to: '4', tone: 'green' }],
            strip: { label: 'to do', items: roads.slice(3) },
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Road 3-4: 6 + 6 = 12 only ties house 4’s 12, and 12 + 6 can’t beat 6. No change.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'visited' },
            tags: { ...start, '2': '6', '3': '6', '4': '12' },
            edges: [{ from: '3', to: '4', tone: 'faint', style: 'dashed' }],
            strip: { label: 'to do', items: roads.slice(4) },
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Road 4-5: house 5 gets 12 + 6 = 18. Pass 1 changed things, so go again.',
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
            },
            tags: final,
            edges: [{ from: '4', to: '5', tone: 'green' }],
            strip: { label: 'to do', items: [] },
            board: [
              { label: 'pass', value: '1', tone: 'blue' },
              { label: 'changed', value: 'yes', tone: 'orange' },
            ],
          },
          {
            hint: 'Pass 2: the same five roads again. Not one distance shrinks, so the loop stops.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done', '6': 'dim' },
            tags: final,
            edges: [
              { from: '1', to: '2', tone: 'faint', style: 'dashed' },
              { from: '1', to: '3', tone: 'faint', style: 'dashed' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
              { from: '3', to: '4', tone: 'faint', style: 'dashed' },
              { from: '4', to: '5', tone: 'faint', style: 'dashed' },
            ],
            strip: { label: 'to do', items: [] },
            board: [
              { label: 'pass', value: '2', tone: 'blue' },
              { label: 'changed', value: 'no', tone: 'green' },
            ],
            say: { text: 'a quiet pass → every distance is final', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'backwards',
      label: 'Unlucky order',
      title: 'What if the list were backwards?',
      tone: 'red',
      body: [
        'The number of passes depends on the **order** of the road list. Same town, but listed 4-5, 3-4, 2-4, 1-3, 1-2.',
        'Now the far roads come up while their houses are still ∞, so each pass can only push the distances [[red|one road further]].',
      ],
      note: 'The code allows up to n − 1 = 5 passes: a shortest drive never uses more than n − 1 roads.',
      scene: {
        ...town,
        headline: 'Roads listed 4-5, 3-4, 2-4, 1-3, 1-2',
        frames: [
          {
            hint: 'Start again: only house 1 has a distance.',
            nodes: { '1': 'current' },
            tags: start,
            strip: { label: 'roads', items: backwards },
            board: [{ label: 'pass', value: '—', tone: 'blue' }],
          },
          {
            hint: 'Pass 1: 4-5, 3-4 and 2-4 come up while their houses are ∞. Only 1-3 and 1-2 help.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited' },
            tags: { ...start, '2': '6', '3': '6' },
            edges: [
              { from: '1', to: '3', tone: 'green' },
              { from: '1', to: '2', tone: 'green' },
            ],
            strip: { label: 'roads', items: backwards },
            board: [{ label: 'pass', value: '1', tone: 'blue' }],
          },
          {
            hint: 'Pass 2: road 3-4 now gives house 4 its 12. Road 2-4 only ties it.',
            nodes: { '1': 'visited', '2': 'visited', '3': 'visited', '4': 'visited' },
            tags: { ...start, '2': '6', '3': '6', '4': '12' },
            edges: [
              { from: '3', to: '4', tone: 'green' },
              { from: '2', to: '4', tone: 'faint', style: 'dashed' },
            ],
            strip: { label: 'roads', items: backwards },
            board: [{ label: 'pass', value: '2', tone: 'blue' }],
          },
          {
            hint: 'Pass 3: road 4-5 finally gives house 5 its 18.',
            nodes: {
              '1': 'visited',
              '2': 'visited',
              '3': 'visited',
              '4': 'visited',
              '5': 'visited',
            },
            tags: final,
            edges: [{ from: '4', to: '5', tone: 'green' }],
            strip: { label: 'roads', items: backwards },
            board: [{ label: 'pass', value: '3', tone: 'blue' }],
          },
          {
            hint: 'Pass 4 changes nothing — stop. Same distances, but 4 passes instead of 2.',
            nodes: { '1': 'done', '2': 'done', '3': 'done', '4': 'done', '5': 'done', '6': 'dim' },
            tags: final,
            strip: { label: 'roads', items: backwards },
            board: [
              { label: 'pass', value: '4', tone: 'blue' },
              { label: 'changed', value: 'no', tone: 'green' },
            ],
            say: { text: 'bad order → more passes, same answer', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Read the answer',
      tone: 'pink',
      body: [
        'House 6 is still at ∞, so it becomes [[red|−1]]. Leave out house 1 and list the rest: [[pink|6, 6, 12, 18, −1]].',
        'The same answer as the ripples — this way just checked the road list twice to be sure.',
      ],
      note: 'Answer: [6, 6, 12, 18, −1]',
      scene: {
        ...town,
        headline: 'Distances from house 1',
        frames: [
          {
            hint: 'Houses 2, 3, 4, 5, 6 → 6, 6, 12, 18, −1.',
            nodes: {
              '1': 'current',
              '2': 'done',
              '3': 'done',
              '4': 'done',
              '5': 'done',
              '6': 'dim',
            },
            tags: { ...final, '6': '-1' },
            board: [{ label: 'answer', value: '6 6 12 18 −1', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'No road map is built at all: each pass walks straight down the edge list and asks both ends of every road. A quiet pass ends the loop.',
      ],
      note: 'Up to n − 1 passes over all E roads — more work than one BFS, same answer.',
      scene: {
        kind: 'code',
        code: 'func bfs(n int, edges [][]int, start int) []int {\n\tif start < 1 || start > n {\n\t\tresult := make([]int, n-1)\n\t\tfor index := range result {\n\t\t\tresult[index] = -1\n\t\t}\n\t\treturn result\n\t}\n\tmaxDistance := int(^uint(0) >> 1)\n\tdistance := make([]int, n+1)\n\tfor index := range distance {\n\t\tdistance[index] = maxDistance\n\t}\n\tdistance[start] = 0\n\tfor pass := 1; pass < n; pass++ {\n\t\tchanged := false\n\t\tfor _, edge := range edges {\n\t\t\tfrom, to := edge[0], edge[1]\n\t\t\tif distance[from] != maxDistance && distance[from]+6 < distance[to] {\n\t\t\t\tdistance[to] = distance[from] + 6\n\t\t\t\tchanged = true\n\t\t\t}\n\t\t\tif distance[to] != maxDistance && distance[to]+6 < distance[from] {\n\t\t\t\tdistance[from] = distance[to] + 6\n\t\t\t\tchanged = true\n\t\t\t}\n\t\t}\n\t\tif !changed {\n\t\t\tbreak\n\t\t}\n\t}\n\tresult := make([]int, 0, n-1)\n\tfor vertex := 1; vertex <= n; vertex++ {\n\t\tif vertex == start {\n\t\t\tcontinue\n\t\t}\n\t\tif distance[vertex] == maxDistance {\n\t\t\tresult = append(result, -1)\n\t\t} else {\n\t\t\tresult = append(result, distance[vertex])\n\t\t}\n\t}\n\treturn result\n}\n',
        notes: [
          {
            match: 'if start < 1 || start > n {',
            note: 'no such start house: everyone is −1',
            tone: 'red',
            role: 'guard',
            why: 'Without a real home house nothing can be reached, so the answer is all −1.',
          },
          {
            match: 'result := make([]int, n-1)',
            note: 'one slot per other house',
            tone: 'red',
            role: 'setup',
            why: 'The answer leaves out home, so it has n − 1 slots.',
          },
          {
            match: 'for index := range result {',
            note: 'fill every slot',
            tone: 'red',
            role: 'loop',
            why: 'Every house is unreachable from a house that isn’t there.',
          },
          {
            match: 'result[index] = -1',
            note: '−1: can’t get there',
            tone: 'red',
            role: 'store',
            why: '−1 is the problem’s word for “no road reaches it”.',
          },
          {
            match: 'return result',
            note: 'hand back all −1',
            tone: 'red',
            role: 'result',
            why: 'Nothing else to work out, so the code stops here.',
          },
          {
            match: 'maxDistance := int(^uint(0) >> 1)',
            note: '∞: not reached yet',
            tone: 'purple',
            role: 'setup',
            why: 'The biggest int means “not reached yet”, and any real distance beats it.',
          },
          {
            match: 'distance := make([]int, n+1)',
            note: 'one distance per house',
            tone: 'purple',
            role: 'setup',
            why: 'n + 1 slots so house numbers 1..n can be used as they are.',
          },
          {
            match: 'for index := range distance {',
            note: 'every house starts at ∞',
            tone: 'purple',
            role: 'loop',
            why: 'Until a road brings us there, a house counts as unreached.',
          },
          {
            match: 'distance[index] = maxDistance',
            note: '∞ on every house',
            tone: 'purple',
            role: 'store',
            why: 'So the first route found to a house is always an improvement.',
          },
          {
            match: 'distance[start] = 0',
            note: 'home is 0 km away',
            tone: 'teal',
            role: 'store',
            why: 'House 1 is where we stand; every other distance grows from it.',
          },
          {
            match: 'for pass := 1; pass < n; pass++ {',
            note: 'at most n − 1 passes',
            tone: 'blue',
            role: 'loop',
            why: 'A shortest drive uses at most n − 1 roads, and each pass pushes the distances at least one road further.',
          },
          {
            match: 'changed := false',
            note: 'did this pass shorten anything?',
            tone: 'orange',
            role: 'setup',
            why: 'There is no queue to run empty, so a pass with no change is how we know we are done.',
          },
          {
            match: 'for _, edge := range edges {',
            note: 'down the road list, in order',
            tone: 'orange',
            role: 'loop',
            why: 'No ripples: every road gets asked, every pass. The list order decides how many passes it takes.',
          },
          {
            match: 'from, to := edge[0], edge[1]',
            note: 'the road’s two ends',
            tone: 'orange',
            role: 'setup',
            why: 'Roads have no direction, so both ends get a turn below.',
          },
          {
            match: 'if distance[from] != maxDistance && distance[from]+6 < distance[to] {',
            note: 'can from bring to closer?',
            tone: 'green',
            role: 'compare',
            why: 'A house at ∞ can’t help, and only a strictly shorter drive counts as news.',
          },
          {
            match: 'distance[to] = distance[from] + 6',
            note: 'one more 6 km road',
            tone: 'green',
            role: 'store',
            why: 'Road 1-2 sets house 2 to 0 + 6 = 6 in pass 1.',
          },
          {
            match: 'changed = true',
            note: 'news: another pass needed',
            tone: 'orange',
            role: 'update',
            why: 'A shorter house may shorten its neighbours, so the loop must go round again.',
          },
          {
            match: 'if distance[to] != maxDistance && distance[to]+6 < distance[from] {',
            note: 'and the other way round',
            tone: 'green',
            role: 'compare',
            why: 'Roads go both ways, so 4 could also shorten 3. Here every road lists its nearer house first, so this side never fires.',
          },
          {
            match: 'distance[from] = distance[to] + 6',
            note: 'from gets the shorter drive',
            tone: 'green',
            role: 'store',
            why: 'The same move as above, with the road walked the other way.',
          },
          {
            match: 'changed = true',
            note: 'news from this side too',
            tone: 'orange',
            role: 'update',
            why: 'Either direction counts as a change worth another pass.',
          },
          {
            match: 'if !changed {',
            note: 'a quiet pass: stop early',
            tone: 'pink',
            role: 'branch',
            why: 'Pass 2 changes nothing in list order, so the loop stops after 2 of its 5 allowed passes.',
          },
          {
            match: 'break',
            note: 'every distance is final',
            tone: 'pink',
            role: 'guard',
            why: 'No later pass could shorten anything either.',
          },
          {
            match: 'result := make([]int, 0, n-1)',
            note: 'the answer, without home',
            tone: 'pink',
            role: 'setup',
            why: 'Room for every house but house 1.',
          },
          {
            match: 'for vertex := 1; vertex <= n; vertex++ {',
            note: 'houses in number order',
            tone: 'pink',
            role: 'loop',
            why: 'The answer lists houses 2..6 in order.',
          },
          {
            match: 'if vertex == start {',
            note: 'leave out home',
            tone: 'pink',
            role: 'guard',
            why: 'The problem only asks about the other houses.',
          },
          {
            match: 'continue',
            note: 'skip house 1',
            tone: 'pink',
            role: 'guard',
            why: 'Home’s 0 never goes in the answer.',
          },
          {
            match: 'if distance[vertex] == maxDistance {',
            note: 'never reached?',
            tone: 'red',
            role: 'compare',
            why: 'House 6 has no roads, so it is still at ∞.',
          },
          {
            match: 'result = append(result, -1)',
            note: 'still ∞ → −1',
            tone: 'red',
            role: 'push',
            why: '∞ becomes −1 only now, at the very end.',
          },
          {
            match: 'result = append(result, distance[vertex])',
            note: 'its shortest drive',
            tone: 'pink',
            role: 'push',
            why: 'Houses 2..5 add 6, 6, 12, 18.',
          },
          {
            match: 'return result',
            note: '[6, 6, 12, 18, −1]',
            tone: 'pink',
            role: 'result',
            why: 'The same answer as the ripples; this way just walked the road list twice to be sure.',
          },
        ],
        cost: {
          time: 'up to n − 1 passes over all E roads → O(V·E)',
          space: 'one distance per house → O(V)',
        },
      },
    },
  ],
};

export default spec;
