import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/* Example: scores [9,7,2,8,3,6], edges [[2,5],[0,1],[2,3],[0,2],[1,2],[3,4],[2,4]]
   → 26 (B–A–C–D). Nodes 0–5 are drawn as stops A–F. top3[C] ends as [A, D, B]. */

const town: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'A', x: 20, y: 12 },
    { id: 'B', x: 12, y: 72 },
    { id: 'C', x: 50, y: 48 },
    { id: 'D', x: 82, y: 14 },
    { id: 'E', x: 90, y: 76 },
    { id: 'F', x: 50, y: 100 },
  ],
  edges: [
    { from: 'C', to: 'F' },
    { from: 'A', to: 'B' },
    { from: 'C', to: 'D' },
    { from: 'A', to: 'C' },
    { from: 'B', to: 'C' },
    { from: 'D', to: 'E' },
    { from: 'C', to: 'E' },
  ],
};

const scores = { A: '9', B: '7', C: '2', D: '8', E: '3', F: '6' };

const spec: ScribbleSpec = {
  itemId: 'imp-19-maximum-score-of-a-node-sequence',
  title: 'How Max Score of a Node Sequence works',
  kicker: 'A four-stop city tour, six sights, and the road in the middle',
  steps: [
    {
      id: 'story',
      label: 'The city tour',
      title: 'Plan the best four-stop tour',
      tone: 'teal',
      body: [
        'Your city has six sights, each with a [[orange|fun score]]. A tour visits **four different sights**, and each stop must be joined to the next by a road.',
        'What is the highest total score a tour can have? If no four-stop tour exists, the answer is [[red|−1]].',
      ],
      note: 'A tour is a sequence like a → u → v → b: four stops, three roads.',
      scene: {
        kind: 'story',
        headline: 'Four different stops, joined by roads',
        props: [
          { icon: 'map', label: 'Six sights', sub: 'each has a score', tone: 'orange' },
          { icon: 'car', label: 'Roads', sub: 'stop to next stop', tone: 'blue' },
          { icon: 'trophy', label: 'Best tour', sub: 'highest total', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'No sight may be visited twice.',
      },
    },
    {
      id: 'map',
      label: 'The map',
      title: 'Six sights, seven roads',
      tone: 'blue',
      body: [
        'Sights A–F are nodes (0–5 in the code); tags are their scores. C is a busy crossroads with five roads but a boring score of 2.',
        'Just grabbing the four highest scores doesn’t work — they may not line up along roads.',
      ],
      note: 'F only touches C, so any tour through F must use C right next to it.',
      scene: {
        ...town,
        headline: 'Tag = fun score',
        frames: [
          {
            hint: 'One valid tour: A → C → D → E scores 9 + 2 + 8 + 3 = 22.',
            tags: scores,
            nodes: { A: 'current', C: 'current', D: 'current', E: 'current' },
            edges: [
              { from: 'A', to: 'C', tone: 'green' },
              { from: 'C', to: 'D', tone: 'green' },
              { from: 'D', to: 'E', tone: 'green' },
            ],
          },
          {
            hint: 'Greedy pick: A, D, B, F (9 + 8 + 7 + 6 = 30). But no route links all four in a row.',
            tags: scores,
            nodes: { A: 'current', D: 'current', B: 'current', F: 'current', C: 'dim', E: 'dim' },
            tones: { A: 'red', D: 'red', B: 'red', F: 'red' },
            say: { text: 'The top four scores don’t form a tour.', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'The middle road',
      title: 'Every tour has a middle road',
      tone: 'pink',
      body: [
        'Listing every possible four-stop route explodes on a big map: from each stop, the choices multiply three times.',
        'Instead notice: every tour a → u → v → b has a [[orange|middle road]] u–v. So try each road as the middle, then add the best extra stop at **each end**.',
      ],
      note: 'One road → one small question: who is the best neighbour of u, and of v?',
      scene: {
        kind: 'cards',
        headline: 'Two ways to plan',
        cards: [
          {
            title: 'Every route',
            lines: ['start anywhere', 'branch 3 times', 'way too many routes'],
            value: 'slow',
            tone: 'red',
            icon: 'map',
          },
          {
            title: 'Middle road',
            lines: ['pick a road u–v', 'best neighbour of u', 'best neighbour of v'],
            value: 'fast',
            tone: 'green',
            icon: 'car',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'top3',
      label: 'Keep the best 3',
      title: 'Why remember 3 neighbours?',
      tone: 'purple',
      body: [
        'For the end at u, the very best neighbour might be v itself, or the stop already used as b. Skip those two, and the [[purple|third-best]] is still there.',
        'So each sight keeps a short list: its **3 highest-scoring neighbours**, best first. Watch C’s list as the roads are read in order.',
      ],
      note: 'A list never keeps more than 3, so even a busy crossroads stays cheap.',
      scene: {
        ...town,
        headline: 'C’s list: best 3 neighbours',
        frames: [
          {
            hint: 'Road C–F: F (6) joins C’s list.',
            tags: scores,
            nodes: { C: 'current', F: 'frontier' },
            edges: [{ from: 'C', to: 'F', tone: 'purple' }],
            strip: { label: 'C’s list', items: ['F'] },
          },
          {
            hint: 'Road C–D: D (8) beats F (6), so it bubbles in front.',
            tags: scores,
            nodes: { C: 'current', D: 'frontier' },
            edges: [{ from: 'C', to: 'D', tone: 'purple' }],
            strip: { label: 'C’s list', items: ['D', 'F'] },
          },
          {
            hint: 'Road A–C: A (9) bubbles to the very front.',
            tags: scores,
            nodes: { C: 'current', A: 'frontier' },
            edges: [{ from: 'A', to: 'C', tone: 'purple' }],
            strip: { label: 'C’s list', items: ['A', 'D', 'F'] },
          },
          {
            hint: 'Road B–C: B (7) passes F (6). Four is too many — F falls off the end.',
            tags: scores,
            nodes: { C: 'current', B: 'frontier', F: 'dim' },
            edges: [
              { from: 'B', to: 'C', tone: 'purple' },
              { from: 'C', to: 'F', tone: 'faint', style: 'cross' },
            ],
            strip: { label: 'C’s list', items: ['A', 'D', 'B'] },
          },
          {
            hint: 'Road C–E: E (3) is smaller than all three, so it is cut straight away.',
            tags: scores,
            nodes: { C: 'current', E: 'dim' },
            edges: [{ from: 'C', to: 'E', tone: 'faint', style: 'cross' }],
            strip: { label: 'C’s list', items: ['A', 'D', 'B'] },
          },
        ],
      },
    },
    {
      id: 'tours',
      label: 'Try each road',
      title: 'Each road as the middle',
      tone: 'green',
      body: [
        'Roads are tried in the order given. For middle road u–v, pick a from u’s list and b from v’s list, skipping any repeat, and add the four scores.',
        'Lists used: A: B C · B: A C · C: A D B · D: E C · E: D C · F: C.',
      ],
      note: 'A middle road can fail completely when the lists have nothing new to offer.',
      scene: {
        ...town,
        headline: 'Middle road in orange',
        frames: [
          {
            hint: 'C–F: F’s only neighbour is C itself. No tour. Best stays −1.',
            tags: scores,
            nodes: { C: 'current', F: 'current' },
            edges: [{ from: 'C', to: 'F', tone: 'orange' }],
            board: [
              { label: 'middle', value: 'C–F', tone: 'orange' },
              { label: 'best', value: '−1', tone: 'pink' },
            ],
          },
          {
            hint: 'A–B: A’s other neighbour is C, but B’s list (A, C) has only A and C. No tour.',
            tags: scores,
            nodes: { A: 'current', B: 'current' },
            edges: [{ from: 'A', to: 'B', tone: 'orange' }],
            board: [
              { label: 'middle', value: 'A–B', tone: 'orange' },
              { label: 'best', value: '−1', tone: 'pink' },
            ],
          },
          {
            hint: 'C–D: a = A, b = E → A C D E = 9 + 2 + 8 + 3 = 22. (B C D E = 20.) Best 22.',
            tags: scores,
            nodes: { A: 'visited', C: 'current', D: 'current', E: 'visited' },
            edges: [
              { from: 'A', to: 'C', tone: 'green' },
              { from: 'C', to: 'D', tone: 'orange' },
              { from: 'D', to: 'E', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'C–D', tone: 'orange' },
              { label: 'tour', value: 'A C D E = 22', tone: 'green' },
              { label: 'best', value: '22', tone: 'pink' },
            ],
          },
          {
            hint: 'A–C: a = B, b = D → B A C D = 7 + 9 + 2 + 8 = 26. New best!',
            tags: scores,
            nodes: { B: 'visited', A: 'current', C: 'current', D: 'visited' },
            edges: [
              { from: 'A', to: 'B', tone: 'green' },
              { from: 'A', to: 'C', tone: 'orange' },
              { from: 'C', to: 'D', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'A–C', tone: 'orange' },
              { label: 'tour', value: 'B A C D = 26', tone: 'green' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
          },
          {
            hint: 'B–C: a = A, b = D → A B C D = 9 + 7 + 2 + 8 = 26. Same total, not bigger.',
            tags: scores,
            nodes: { A: 'visited', B: 'current', C: 'current', D: 'visited' },
            edges: [
              { from: 'A', to: 'B', tone: 'green' },
              { from: 'B', to: 'C', tone: 'orange' },
              { from: 'C', to: 'D', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'B–C', tone: 'orange' },
              { label: 'tour', value: 'A B C D = 26', tone: 'green' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
          },
          {
            hint: 'D–E: D can add C, but E’s list (D, C) offers only D and C. No tour.',
            tags: scores,
            nodes: { D: 'current', E: 'current' },
            edges: [{ from: 'D', to: 'E', tone: 'orange' }],
            board: [
              { label: 'middle', value: 'D–E', tone: 'orange' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
          },
          {
            hint: 'C–E: a = A, b = D → A C E D = 9 + 2 + 3 + 8 = 22. Less than 26.',
            tags: scores,
            nodes: { A: 'visited', C: 'current', E: 'current', D: 'visited' },
            edges: [
              { from: 'A', to: 'C', tone: 'green' },
              { from: 'C', to: 'E', tone: 'orange' },
              { from: 'D', to: 'E', tone: 'green' },
            ],
            board: [
              { label: 'middle', value: 'C–E', tone: 'orange' },
              { label: 'tour', value: 'A C E D = 22', tone: 'green' },
              { label: 'best', value: '26', tone: 'pink' },
            ],
            say: { text: 'Every road tried: the best tour scores 26.', tone: 'pink' },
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
        'The best tour is B → A → C → D (or the same stops backwards): 7 + 9 + 2 + 8 = [[pink|26]].',
        'Boring crossroads C is in it — it is the only way to link the high scorers together.',
      ],
      note: 'Answer: 26.',
      scene: {
        ...town,
        headline: 'B → A → C → D',
        frames: [
          {
            hint: '7 + 9 + 2 + 8 = 26 along roads B–A, A–C, C–D.',
            tags: scores,
            tones: { A: 'pink', B: 'pink', C: 'pink', D: 'pink' },
            nodes: { E: 'dim', F: 'dim' },
            edges: [
              { from: 'A', to: 'B', tone: 'pink' },
              { from: 'A', to: 'C', tone: 'pink' },
              { from: 'C', to: 'D', tone: 'pink' },
            ],
            board: [{ label: 'answer', value: '26', tone: 'pink' }],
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
        'First every road updates the two short lists at its ends. Then every road takes a turn as the middle, with at most 3 × 3 tries.',
      ],
      note: 'insertTop3 is one step of insertion sort, then a trim to 3.',
      scene: {
        kind: 'code',
        code: 'func maximumScore(scores []int, edges [][]int) int {\n\tn := len(scores)\n\ttop3 := make([][]int, n)\n\tfor _, e := range edges {\n\t\tu, v := e[0], e[1]\n\t\ttop3[u] = insertTop3(top3[u], v, scores)\n\t\ttop3[v] = insertTop3(top3[v], u, scores)\n\t}\n\tres := -1\n\tfor _, e := range edges {\n\t\tu, v := e[0], e[1]\n\t\tfor _, a := range top3[u] {\n\t\t\tif a == v {\n\t\t\t\tcontinue\n\t\t\t}\n\t\t\tfor _, b := range top3[v] {\n\t\t\t\tif b == u || b == a {\n\t\t\t\t\tcontinue\n\t\t\t\t}\n\t\t\t\ts := scores[a] + scores[u] + scores[v] + scores[b]\n\t\t\t\tif s > res {\n\t\t\t\t\tres = s\n\t\t\t\t}\n\t\t\t}\n\t\t}\n\t}\n\treturn res\n}\n\nfunc insertTop3(top []int, node int, scores []int) []int {\n\ttop = append(top, node)\n\tfor i := len(top) - 1; i > 0; i-- {\n\t\tif scores[top[i]] > scores[top[i-1]] {\n\t\t\ttop[i], top[i-1] = top[i-1], top[i]\n\t\t}\n\t}\n\tif len(top) > 3 {\n\t\ttop = top[:3]\n\t}\n\treturn top\n}\n',
        notes: [
          {
            match: 'n := len(scores)',
            note: 'six sights',
            tone: 'blue',
            role: 'setup',
            why: 'One short list per sight.',
          },
          {
            match: 'top3 := make([][]int, n)',
            note: 'each sight’s 3 best neighbours',
            tone: 'purple',
            role: 'setup',
            why: 'Three is enough: even after skipping the middle stop and the other end, one is left.',
          },
          {
            match: 'for _, e := range edges {',
            note: 'read every road',
            tone: 'purple',
            role: 'loop',
            why: 'Each road may add a neighbour to both of its ends.',
          },
          {
            match: 'u, v := e[0], e[1]',
            note: 'the road’s two sights',
            tone: 'purple',
            role: 'setup',
            why: 'A road is listed once but connects both ways.',
          },
          {
            match: 'top3[u] = insertTop3(top3[u], v, scores)',
            note: 'road u–v: v may join u’s list…',
            tone: 'purple',
            role: 'recurse',
            why: 'v joins u’s list if it is among u’s 3 best neighbours.',
          },
          {
            match: 'top3[v] = insertTop3(top3[v], u, scores)',
            note: '…and u may join v’s list',
            tone: 'purple',
            role: 'recurse',
            why: 'C’s list ends as [A, D, B].',
          },
          {
            match: 'res := -1',
            note: 'no tour found yet',
            tone: 'red',
            role: 'setup',
            why: 'If no four-stop tour exists, −1 is the answer.',
          },
          {
            match: 'for _, e := range edges {',
            note: 'each road as the middle',
            tone: 'green',
            role: 'loop',
            why: 'Every tour a → u → v → b has a middle road, so trying each one covers all tours.',
          },
          {
            match: 'u, v := e[0], e[1]',
            note: 'the middle stops',
            tone: 'green',
            role: 'setup',
            why: 'The tour’s two inner stops.',
          },
          {
            match: 'for _, a := range top3[u] {',
            note: 'extra stop before u',
            tone: 'green',
            role: 'loop',
            why: 'Only u’s 3 best neighbours can be the best first stop.',
          },
          {
            match: 'if a == v {',
            note: 'not the middle stop again',
            tone: 'red',
            role: 'compare',
            why: 'a must differ from v, or the tour repeats a sight.',
          },
          {
            match: 'continue',
            note: 'try the next a',
            tone: 'red',
            role: 'guard',
            why: 'Skip this choice.',
          },
          {
            match: 'for _, b := range top3[v] {',
            note: 'extra stop after v',
            tone: 'green',
            role: 'loop',
            why: 'Only v’s 3 best neighbours can be the best last stop.',
          },
          {
            match: 'if b == u || b == a {',
            note: 'all four stops must differ',
            tone: 'red',
            role: 'compare',
            why: 'b can’t be u, or the same sight as a.',
          },
          {
            match: 'continue',
            note: 'try the next b',
            tone: 'red',
            role: 'guard',
            why: 'Skip this choice.',
          },
          {
            match: 's := scores[a] + scores[u] + scores[v] + scores[b]',
            note: 'score the tour a → u → v → b',
            tone: 'orange',
            role: 'setup',
            why: 'For B → A → C → D: 7 + 9 + 2 + 8 = 26.',
          },
          {
            match: 'if s > res {',
            note: 'best tour so far?',
            tone: 'pink',
            role: 'compare',
            why: 'Keep only the highest total.',
          },
          {
            match: 'res = s',
            note: 'remember the new best',
            tone: 'pink',
            role: 'update',
            why: 'Ends at 26.',
          },
          {
            match: 'return res',
            note: 'the best tour’s score',
            tone: 'pink',
            role: 'result',
            why: '26, or −1 if no four-stop tour exists.',
          },
          {
            match: 'top = append(top, node)',
            note: 'new neighbour joins at the back',
            tone: 'purple',
            role: 'push',
            why: 'It starts last and moves up past any lower score.',
          },
          {
            match: 'for i := len(top) - 1; i > 0; i-- {',
            note: 'walk it toward the front',
            tone: 'purple',
            role: 'loop',
            why: 'One insertion-sort pass keeps the list best-first.',
          },
          {
            match: 'if scores[top[i]] > scores[top[i-1]] {',
            note: 'bubble it past smaller scores',
            tone: 'purple',
            role: 'compare',
            why: 'A higher score moves ahead of a lower one.',
          },
          {
            match: 'top[i], top[i-1] = top[i-1], top[i]',
            note: 'swap them',
            tone: 'purple',
            role: 'move',
            why: 'Moves the new neighbour one place up.',
          },
          {
            match: 'if len(top) > 3 {',
            note: 'more than 3?',
            tone: 'purple',
            role: 'compare',
            why: 'A fourth neighbour can never be needed.',
          },
          {
            match: 'top = top[:3]',
            note: 'keep only the best 3',
            tone: 'purple',
            role: 'update',
            why: 'Drops the lowest, keeping each list tiny.',
          },
          {
            match: 'return top',
            note: 'the updated list',
            tone: 'purple',
            role: 'result',
            why: 'The caller stores it back in top3.',
          },
        ],
        cost: {
          time: 'each road: at most 3 × 3 tries → O(V + E)',
          space: 'a 3-item list per sight → O(V)',
        },
      },
    },
  ],
};

export default spec;
