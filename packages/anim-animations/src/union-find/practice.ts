import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt:
      'Kruskal accepts edges (0,1,1) and (1,2,2). What does union(0,2) report for the remaining edge?',
    choices: [
      {
        label: 'True: every weighted edge belongs in an MST.',
      },
      {
        label: 'True: different endpoint numbers mean different components.',
      },
      {
        label: 'False: 0 and 2 share a root; this edge creates a cycle.',
        correct: true,
      },
      {
        label: 'False only when the edge weight is negative.',
      },
    ],
    explain:
      'The first two unions connect all three vertices. find(0) and find(2) now return the same root; accepting (0,2) would create a cycle.',
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: 'How many edges does a spanning tree of five connected vertices contain?',
    choices: [
      {
        label: 'Four, connecting every vertex without a cycle.',
        correct: true,
      },
      {
        label: 'Five, one for each vertex.',
      },
      {
        label: 'Six, including one edge to test for a cycle.',
      },
      {
        label: 'Any number; a spanning tree has no fixed edge count.',
      },
    ],
    explain:
      'Every tree with V vertices has V-1 edges. Kruskal can stop after four accepted edges when all five vertices are connected.',
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt:
      'For edges (0,1,2), (0,3,6), (1,2,3), (1,3,8), (1,4,5), (2,4,7), (3,4,9), what total weight does Kruskal accept?',
    choices: [
      {
        label: '17: accept weights 2, 3, 5, and 7.',
      },
      {
        label: '16: accept weights 2, 3, 5, and 6.',
        correct: true,
      },
      {
        label: '18: accept weights 2, 3, 5, and 8.',
      },
      {
        label: '31: add every edge that touches vertex 1.',
      },
    ],
    explain:
      'Sorted edges first join 0-1 (2), 1-2 (3), 1-4 (5), then 0-3 (6). Four accepted edges connect all five vertices, for total weight 16.',
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: 'A four-vertex graph has only edges (0,1,1) and (2,3,2). What should Kruskal report?',
    choices: [
      {
        label: 'A spanning tree of weight 3 because both edges were accepted.',
      },
      {
        label: 'A spanning tree of weight 2 after dropping the heavier edge.',
      },
      {
        label: 'A cycle, because the graph has two components.',
      },
      {
        label: 'A two-edge forest; no spanning tree exists.',
        correct: true,
      },
    ],
    explain:
      'The two unions leave {0,1} and {2,3} disconnected. A four-vertex spanning tree needs three accepted edges; Kruskal must distinguish this forest from a full MST.',
  },
];

export const goSolution = `import "sort"

type DSU struct {
	parent []int
	rank   []int
}

func newDSU(n int) *DSU {
	p := make([]int, n)
	for i := range p {
		p[i] = i
	}
	return &DSU{parent: p, rank: make([]int, n)}
}

func (d *DSU) find(x int) int {
	for d.parent[x] != x {
		d.parent[x] = d.parent[d.parent[x]] // path compression
		x = d.parent[x]
	}
	return x
}

func (d *DSU) union(a, b int) bool {
	ra, rb := d.find(a), d.find(b)
	if ra == rb {
		return false // same set -> would form a cycle
	}
	if d.rank[ra] < d.rank[rb] {
		ra, rb = rb, ra
	}
	d.parent[rb] = ra
	if d.rank[ra] == d.rank[rb] {
		d.rank[ra]++
	}
	return true
}

func kruskal(n int, edges [][3]int) (mst [][3]int, total int) {
	mst = [][3]int{} // an edgeless graph returns an empty list, not nil
	// Stable: equal weights keep input order, so the tree and its order are deterministic.
	sort.SliceStable(edges, func(i, j int) bool { return edges[i][2] < edges[j][2] })
	dsu := newDSU(n)
	for _, e := range edges {
		if len(mst) == n-1 {
			break
		}
		if dsu.union(e[0], e[1]) {
			mst = append(mst, e)
			total += e[2]
		}
	}
	return mst, total
}
`;

const stages = [
  ['dsu-state', 'type DSU struct', 'func (d *DSU) find(x int)', 'initialize disjoint sets'],
  [
    'find-root',
    'func (d *DSU) find(x int)',
    'func (d *DSU) union(a, b int)',
    'find a root with path compression',
  ],
  [
    'reject-cycle',
    'func (d *DSU) union(a, b int)',
    '\td.parent[rb] = ra',
    'reject an edge within one component',
  ],
  ['join-sets', '\td.parent[rb] = ra', 'func kruskal(n int', 'join roots by rank'],
  [
    'ordered-edges',
    'func kruskal(n int',
    '\tfor _, e := range edges {',
    'sort edges stably and initialize the tree',
  ],
  ['choose-edges', '\tfor _, e := range edges {', '', 'accept only cycle-free edges'],
] as const;

export const codePieces: CodePiece[] = stages.map(([id, start, end, role]) => {
  const begin = goSolution.indexOf(start);
  const finish = end ? goSolution.indexOf(end, begin + start.length) : goSolution.length;
  if (begin < 0 || finish < 0) throw new Error('Missing Kruskal code stage: ' + id);
  return { id, code: goSolution.slice(begin, finish).trimEnd(), role };
});
