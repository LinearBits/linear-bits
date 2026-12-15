import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: pairs [(3, 3), (5, -1), (-2, 4), (1, -2), (-4, 3)], k = 2
 *   → [(1, -2), (3, 3)] (the reference example).
 * Trace from the Go variant, instrumented (heap array, top first):
 *   (3, 3) 18: room → push → [(3,3)]
 *   (5, -1) 26: room → push, climbs → [(5,-1), (3,3)]
 *   (-2, 4) 20 < top 26 → pop (5,-1) → [(3,3)] → push, climbs → [(-2,4), (3,3)]
 *   (1, -2) 5 < top 20 → pop (-2,4) → [(3,3)] → push → [(3,3), (1,-2)]
 *   (-4, 3) 25 ≥ top 18 → skip
 *   result copy [(3,3), (1,-2)] → sorted by score → [(1,-2), (3,3)]
 * Map positions as in the reference: x = 50 + 9·px, y = 50 − 9·py, so a halo
 * of 9·distance passes through a tent: (5, −1) 45.9, (−2, 4) 40.2, (3, 3) 38.2.
 */

const nodes = [
  { id: 'O', x: 50, y: 50 },
  { id: 'A', x: 77, y: 23 },
  { id: 'B', x: 95, y: 59 },
  { id: 'C', x: 32, y: 14 },
  { id: 'D', x: 59, y: 68 },
  { id: 'E', x: 14, y: 23 },
];

const edges = [
  { from: 'O', to: 'A', hidden: true },
  { from: 'O', to: 'B', hidden: true },
  { from: 'O', to: 'C', hidden: true },
  { from: 'O', to: 'D', hidden: true },
  { from: 'O', to: 'E', hidden: true },
];

const coords = { O: 'fire', A: '3,3', B: '5,-1', C: '-2,4', D: '1,-2', E: '-4,3' };

const spec: ScribbleSpec = {
  itemId: 'prep-hash-maps-find-k-closest-to-center',
  solution: {
    approachId: 'bounded-max-heap',
    label: 'Bounded max heap',
    file: 'variants/bounded-max-heap.go',
  },
  title: 'K Closest with a bounded max heap',
  kicker: 'Hold only two tents, and always be ready to swap out the farthest one',
  steps: [
    {
      id: 'story',
      label: 'The campfire',
      title: 'Which tents sit closest to the fire?',
      tone: 'teal',
      body: [
        'A campfire burns at the center of a grid map, spot (0, 0). Five tents stand at (3, 3), (5, −1), (−2, 4), (1, −2) and (−4, 3).',
        'Only **k = 2** tents get the warm spots. Which two are closest to the fire, as the crow flies?',
      ],
      note: 'Any order is fine for the answer. Only which tents are in it matters.',
      scene: {
        kind: 'story',
        headline: 'The 2 tents nearest the fire?',
        props: [
          {
            icon: 'house',
            label: 'Five tents',
            sub: 'spots on a grid',
            tone: 'orange',
            badge: '5',
          },
          { icon: 'flag', label: 'Campfire', sub: 'the center (0, 0)', tone: 'red' },
          { icon: 'trophy', label: 'Warm spots', sub: 'k = 2', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'how far?', tone: 'faint', dashed: true },
          { from: 1, to: 2, label: 'pick 2', tone: 'faint', dashed: true },
        ],
        footer: 'This time: hold k tents, and swap out the farthest one.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Sort the camp, or keep just two?',
      tone: 'pink',
      body: [
        'The main way scores every tent, sorts the whole list by score, and keeps the first k.',
        'This way never sorts the whole camp. It holds only [[green|k tents]] in a **heap** with the farthest on top, and swaps that one out whenever a closer tent shows up.',
      ],
      note: 'Only k tents are ever held, and each swap costs about log k steps. Here k = 2, so both ways are quick.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the warm spots',
        cards: [
          {
            title: 'Sort them all',
            lines: ['score every tent', 'sort the whole copy', 'the main way'],
            value: 'O(n log n)',
            tone: 'orange',
            icon: 'chart',
          },
          {
            title: 'Bounded max heap',
            lines: ['hold only k tents', 'the farthest one on top', 'swap it for closer tents'],
            value: 'O(n log k)',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Here we follow the bounded max heap.',
      },
    },
    {
      id: 'key-idea',
      label: 'Farthest on top',
      title: 'The farthest kept tent guards the door',
      tone: 'purple',
      body: [
        'Score each tent as in the main way: [[purple|x·x + y·y]], no square root needed.',
        'Once k tents are held, a newcomer only has to beat the **worst** of them: the farthest. So keep that one on top, where it is quick to check and quick to throw out.',
      ],
      note: 'A heap with the biggest score on top is a **max heap**. Each spot is never smaller than the spots below it.',
      scene: {
        kind: 'cards',
        headline: 'Which kept tent should sit on top?',
        cards: [
          {
            title: 'Closest on top',
            lines: ['the best tent is easy', 'the one to drop is buried', 'who leaves? unclear'],
            tone: 'red',
            icon: 'crown',
          },
          {
            title: 'Farthest on top',
            lines: ['the top is the one to beat', 'closer newcomer? swap', 'farther? ignore it'],
            value: 'max heap',
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'Heap full and a closer tent? Pop the top, push the newcomer.',
      },
    },
    {
      id: 'walk',
      label: 'Walk the camp',
      title: 'Each tent tries for a warm spot',
      tone: 'blue',
      body: [
        'Visit the tents in list order. While the heap has room, a tent just goes in.',
        'Once it is full, draw a [[orange|ring]] around the fire through the top tent. A newcomer **inside** the ring is closer: the top tent leaves and the newcomer goes in.',
      ],
      note: 'The strip is the heap as Go stores it: its first slot is the top, the farthest kept tent.',
      scene: {
        kind: 'graph',
        headline: 'The camp map, k = 2',
        nodes,
        edges,
        frames: [
          {
            hint: 'Two warm spots, k = 2. The heap of kept tents starts empty.',
            labels: coords,
            nodes: { O: 'current' },
            board: [{ label: 'kept', value: '0 of 2' }],
          },
          {
            hint: '(3, 3) scores 18. The heap has room, so push it in.',
            labels: coords,
            nodes: { O: 'current', A: 'visited' },
            tags: { A: '18' },
            edges: [{ from: 'O', to: 'A', tone: 'blue', style: 'dashed' }],
            strip: { label: 'heap', items: ['3,3'] },
            board: [{ label: 'kept', value: '1 of 2' }],
          },
          {
            hint: '(5, −1) scores 26. Still room: push. 26 > 18, so it climbs to the top.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'visited' },
            tags: { A: '18', B: '26' },
            halos: { O: 45.9 },
            edges: [{ from: 'O', to: 'B', tone: 'blue', style: 'dashed' }],
            strip: { label: 'heap', items: ['5,-1', '3,3'] },
            board: [
              { label: 'kept', value: '2 of 2', tone: 'green' },
              { label: 'top', value: '(5,-1) = 26', tone: 'orange' },
            ],
            say: { text: 'the ring runs through the top tent', tone: 'orange' },
          },
          {
            hint: 'The heap is full. (−2, 4) scores 20: inside the ring, because 20 < 26.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'visited', C: 'current' },
            tags: { A: '18', B: '26', C: '20' },
            halos: { O: 45.9 },
            edges: [{ from: 'O', to: 'C', tone: 'blue', style: 'dashed' }],
            strip: { label: 'heap', items: ['5,-1', '3,3'] },
            board: [
              { label: 'new', value: '(-2,4) = 20', tone: 'blue' },
              { label: 'top', value: '(5,-1) = 26', tone: 'orange' },
            ],
          },
          {
            hint: 'Pop the top: (5, −1) leaves. Push (−2, 4). 20 > 18, so it climbs to the top.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'dim', C: 'visited' },
            tags: { A: '18', B: '26', C: '20' },
            halos: { O: 40.2 },
            strip: { label: 'heap', items: ['-2,4', '3,3'] },
            board: [{ label: 'top', value: '(-2,4) = 20', tone: 'orange' }],
            say: { text: 'the ring shrinks to the new top', tone: 'orange' },
          },
          {
            hint: '(1, −2) scores 5: far inside the ring, because 5 < 20.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'dim', C: 'visited', D: 'current' },
            tags: { A: '18', B: '26', C: '20', D: '5' },
            halos: { O: 40.2 },
            edges: [{ from: 'O', to: 'D', tone: 'blue', style: 'dashed' }],
            strip: { label: 'heap', items: ['-2,4', '3,3'] },
            board: [
              { label: 'new', value: '(1,-2) = 5', tone: 'blue' },
              { label: 'top', value: '(-2,4) = 20', tone: 'orange' },
            ],
          },
          {
            hint: 'Pop (−2, 4), push (1, −2). Now (3, 3), score 18, is the farthest kept: on top.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'dim', C: 'dim', D: 'visited' },
            tags: { A: '18', B: '26', C: '20', D: '5' },
            halos: { O: 38.2 },
            strip: { label: 'heap', items: ['3,3', '1,-2'] },
            board: [{ label: 'top', value: '(3,3) = 18', tone: 'orange' }],
          },
          {
            hint: '(−4, 3) scores 25: outside the ring. 25 is not < 18, so skip it.',
            labels: coords,
            nodes: { O: 'current', A: 'visited', B: 'dim', C: 'dim', D: 'visited', E: 'current' },
            tags: { A: '18', B: '26', C: '20', D: '5', E: '25' },
            halos: { O: 38.2 },
            edges: [{ from: 'O', to: 'E', tone: 'red', style: 'cross' }],
            strip: { label: 'heap', items: ['3,3', '1,-2'] },
            board: [
              { label: 'new', value: '(-4,3) = 25', tone: 'red' },
              { label: 'top', value: '(3,3) = 18', tone: 'orange' },
            ],
            say: { text: 'farther than the top: no swap', tone: 'red' },
          },
          {
            hint: 'Every tent has had its turn. The heap holds (3, 3) and (1, −2).',
            labels: coords,
            nodes: { O: 'current', A: 'done', B: 'dim', C: 'dim', D: 'done', E: 'dim' },
            tags: { A: '18', B: '26', C: '20', D: '5', E: '25' },
            halos: { O: 38.2 },
            strip: { label: 'heap', items: ['3,3', '1,-2'] },
            board: [{ label: 'kept', value: '(3,3), (1,-2)', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'sort-kept',
      label: 'Sort the two',
      title: 'Line up the kept tents, closest first',
      tone: 'orange',
      body: [
        'The heap hands its tents back in heap order: the farthest first. Copy them out and **sort** the copy by score, smallest first.',
        'Only [[orange|k]] tents get sorted here, not the whole camp.',
      ],
      note: 'Any order would be a right answer. Sorting just makes it tidy: closest first.',
      scene: {
        kind: 'array',
        headline: 'The k kept tents',
        rows: [
          { label: 'tent', values: ['3,3', '1,-2'] },
          { label: 'score', values: [18, 5] },
        ],
        frames: [
          {
            hint: 'Copied out of the heap: (3, 3) first, because it was on top.',
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'ring' }],
          },
          {
            hint: 'Sorted by score: (1, −2) with 5, then (3, 3) with 18.',
            fresh: true,
            values: [
              ['1,-2', '3,3'],
              [5, 18],
            ],
            marks: [{ row: 1, from: 0, to: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'result', value: '(1,-2), (3,3)', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The two warm spots',
      tone: 'green',
      body: [
        'The last ring runs through tent (3, 3). Exactly two tents sit on or inside it: (1, −2) and (3, 3).',
        'Every tent outside it was either thrown out of the heap or never let in.',
      ],
      note: 'Answer: [(1, −2), (3, 3)], the same tents the main way picks.',
      scene: {
        kind: 'graph',
        headline: 'A ring through the top of the heap',
        nodes,
        edges: edges.filter((edge) => edge.to === 'A' || edge.to === 'D'),
        frames: [
          {
            hint: 'Inside the ring: scores 5 and 18. Outside: 20, 25 and 26.',
            labels: coords,
            nodes: { O: 'current', A: 'done', D: 'done', B: 'dim', C: 'dim', E: 'dim' },
            tags: { A: '18', B: '26', C: '20', D: '5', E: '25' },
            halos: { O: 38.2 },
            edges: [
              { from: 'O', to: 'D', tone: 'green', style: 'bold' },
              { from: 'O', to: 'A', tone: 'green', style: 'bold' },
            ],
            board: [{ label: 'answer', value: '(1,-2), (3,3)', tone: 'green' }],
            say: { text: 'the two smallest scores win the warm spots', tone: 'green' },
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
        'centerMaxHeap is the heap, with Less flipped so the biggest score sits on top. The loop pushes while there is room, then swaps the top out only for a closer tent.',
      ],
      note: '(*selected)[0] is the top of the heap: the farthest tent kept so far.',
      scene: {
        kind: 'code',
        code: 'import (\n\t"container/heap"\n\t"sort"\n)\n\ntype centerMaxHeap [][2]int\n\nfunc centerDistance(point [2]int) int {\n\treturn point[0]*point[0] + point[1]*point[1]\n}\n\nfunc (h centerMaxHeap) Len() int {\n\treturn len(h)\n}\n\nfunc (h centerMaxHeap) Less(left, right int) bool {\n\treturn centerDistance(h[left]) > centerDistance(h[right])\n}\n\nfunc (h centerMaxHeap) Swap(left, right int) {\n\th[left], h[right] = h[right], h[left]\n}\n\nfunc (h *centerMaxHeap) Push(value interface{}) {\n\t*h = append(*h, value.([2]int))\n}\n\nfunc (h *centerMaxHeap) Pop() interface{} {\n\told := *h\n\tvalue := old[len(old)-1]\n\t*h = old[:len(old)-1]\n\treturn value\n}\n\nfunc findKClosestToCenter(pairs [][2]int, k int) [][2]int {\n\tif k <= 0 {\n\t\treturn [][2]int{}\n\t}\n\tif k > len(pairs) {\n\t\tk = len(pairs)\n\t}\n\tselected := &centerMaxHeap{}\n\theap.Init(selected)\n\tfor _, point := range pairs {\n\t\tif selected.Len() < k {\n\t\t\theap.Push(selected, point)\n\t\t\tcontinue\n\t\t}\n\t\tif centerDistance(point) < centerDistance((*selected)[0]) {\n\t\t\theap.Pop(selected)\n\t\t\theap.Push(selected, point)\n\t\t}\n\t}\n\tresult := append([][2]int(nil), (*selected)...)\n\tsort.Slice(result, func(left, right int) bool {\n\t\treturn centerDistance(result[left]) < centerDistance(result[right])\n\t})\n\treturn result\n}\n',
        notes: [
          {
            match: 'func centerDistance',
            note: 'the score: x·x + y·y, no root',
            tone: 'orange',
            role: 'setup',
            why: 'Squared distance keeps the same order as real distance, with whole numbers and no square root.',
          },
          {
            match: 'return point[0]*point[0] + point[1]*point[1]',
            note: '(3, 3) scores 9 + 9 = 18',
            tone: 'orange',
            role: 'result',
            why: 'Every comparison in the heap and the final sort uses this one score.',
          },
          {
            match: 'return len(h)',
            note: 'how many tents are kept',
            tone: 'purple',
            role: 'result',
            why: 'container/heap asks for the size to know where the heap ends.',
          },
          {
            match: 'return centerDistance(h[left]) > centerDistance(h[right])',
            note: 'bigger score on top: a max heap',
            tone: 'purple',
            role: 'compare',
            why: 'The farthest kept tent sits on top, so it is the one to kick out when a closer tent arrives.',
          },
          {
            match: 'h[left], h[right] = h[right], h[left]',
            note: 'swap two tents in the heap',
            tone: 'purple',
            role: 'move',
            why: 'The heap reorders itself by swapping when a tent climbs or sinks.',
          },
          {
            match: '*h = append(*h, value.([2]int))',
            note: 'add a tent at the end',
            tone: 'purple',
            role: 'push',
            why: 'heap.Push puts it at the bottom, then lets it climb to its spot.',
          },
          {
            match: 'old := *h',
            note: 'look at the heap row',
            tone: 'purple',
            role: 'setup',
            why: 'heap.Pop has already swapped the top to the end, so the leaver is the last slot.',
          },
          {
            match: 'value := old[len(old)-1]',
            note: 'the tent leaving',
            tone: 'purple',
            role: 'lookup',
            why: 'This is the old top — the farthest kept tent.',
          },
          {
            match: '*h = old[:len(old)-1]',
            note: 'shrink the heap by one',
            tone: 'purple',
            role: 'pop',
            why: 'Cutting the last slot removes the farthest tent for good.',
          },
          {
            match: 'return value',
            note: 'hand the leaver back',
            tone: 'purple',
            role: 'pop',
            why: 'heap.Pop returns the kicked-out tent; on the example the first leaver is (5, −1), score 26, pushed out by (−2, 4).',
          },
          {
            match: 'if k <= 0',
            note: 'asked for no tents?',
            tone: 'red',
            role: 'guard',
            why: 'A heap of size 0 could not keep anything, so the answer is empty.',
          },
          {
            match: 'if k > len(pairs)',
            note: 'never more tents than exist',
            tone: 'red',
            role: 'guard',
            why: 'Asking for 10 of 5 tents just means all 5.',
          },
          {
            match: 'k = len(pairs)',
            note: 'shrink k to the tent count',
            tone: 'red',
            role: 'update',
            why: 'With k capped, the heap simply fills with every tent.',
          },
          {
            match: 'selected := &centerMaxHeap{}',
            note: 'the kept tents, at most k',
            tone: 'purple',
            role: 'setup',
            why: 'This method keeps only k tents (2 here), instead of sorting all five.',
          },
          {
            match: 'heap.Init(selected)',
            note: 'make it a heap',
            tone: 'purple',
            role: 'setup',
            why: 'An empty heap is already in order; Init makes that official for container/heap.',
          },
          {
            match: 'for _, point := range pairs',
            note: 'each tent once, in order',
            tone: 'blue',
            role: 'loop',
            why: 'One pass over the tents, each costing O(log k) — O(n log k) instead of sorting all n.',
          },
          {
            match: 'if selected.Len() < k {',
            note: 'room left in the heap?',
            tone: 'green',
            role: 'branch',
            why: 'Until k tents are kept, every tent is a candidate — (3, 3) and (5, −1) go straight in.',
          },
          {
            match: 'heap.Push(selected, point)',
            note: 'yes: just push it in',
            tone: 'green',
            role: 'push',
            why: 'A free spot needs no contest; the heap moves the farthest tent to the top.',
          },
          {
            match: 'continue',
            note: 'next tent',
            tone: 'green',
            role: 'guard',
            why: 'The tent is kept, so there is nothing to compare.',
          },
          {
            match: 'if centerDistance(point) < centerDistance((*selected)[0])',
            note: 'inside the ring: closer than the top?',
            tone: 'orange',
            role: 'compare',
            why: 'Only the top (farthest kept) needs checking: (−4, 3) at 25 is not under 18, so it is skipped.',
          },
          {
            match: 'heap.Pop(selected)',
            note: 'the farthest kept tent leaves',
            tone: 'red',
            role: 'pop',
            why: '(5, −1) at 26 leaves when (−2, 4) at 20 arrives.',
          },
          {
            match: 'heap.Push(selected, point)',
            note: 'the closer tent takes a spot',
            tone: 'green',
            role: 'push',
            why: 'The heap stays at k tents, with its new farthest on top.',
          },
          {
            match: 'result := append',
            note: 'copy the k kept tents out',
            tone: 'blue',
            role: 'setup',
            why: 'The heap row is in heap order, not closest first, so it is copied out to be sorted.',
          },
          {
            match: 'sort.Slice(result',
            note: 'closest first, for a tidy answer',
            tone: 'blue',
            role: 'sort',
            why: 'Sorting just k tents is cheap, and gives [(1, −2), (3, 3)].',
          },
          {
            match: 'return centerDistance(result[left]) < centerDistance(result[right])',
            note: 'smaller score first',
            tone: 'blue',
            role: 'compare',
            why: '5 comes before 18, so (1, −2) leads.',
          },
          {
            match: 'return result',
            note: 'the warm spots',
            tone: 'green',
            role: 'result',
            why: 'The k closest tents, closest first.',
          },
          {
            match: 'return [][2]int{}',
            note: 'an empty list',
            tone: 'red',
            role: 'result',
            why: 'k = 0 asks for no tents, so an empty (not nil) list comes back before any heap is built.',
          },
        ],
        cost: {
          time: 'n tents through a heap of k → O(n log k + k log k)',
          space: 'only the k kept tents → O(k), output included',
        },
      },
    },
  ],
};

export default spec;
