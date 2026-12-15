import type { QuizQuestion } from '@linear-anim/runtime';
import type { CodePiece } from '@linear-anim/runtime';

export const quiz: QuizQuestion[] = [
  {
    id: 'easy-pattern',
    difficulty: 'Easy',
    prompt: `After inserting "cat", "car", and "card", how is their shared "ca" prefix stored?`,
    choices: [
      {
        label: 'Three separate c→a chains, one per word.',
      },
      {
        label: 'One c→a chain shared before the words branch.',
        correct: true,
      },
      {
        label: 'One ca node that stores the whole prefix as a single edge.',
      },
      {
        label: 'Only three terminal nodes, with no prefix path.',
      },
    ],
    explain: `All three words reuse root→c→a. The paths branch below a, and "card" extends the existing path for "car".`,
  },
  {
    id: 'easy-goal',
    difficulty: 'Easy',
    prompt: `Only "cat" was inserted. What should searching for "ca" return?`,
    choices: [
      {
        label: 'Found, because c→a exists.',
      },
      {
        label: 'Found, because every prefix is stored as a word.',
      },
      {
        label: 'An error, because the search ended early.',
      },
      {
        label: 'Not found, because the a node is not a word ending.',
        correct: true,
      },
    ],
    explain: `A path proves a prefix exists. Exact-word search also needs the terminal flag, which is set on t for "cat" but not on a for "ca".`,
  },
  {
    id: 'medium-core',
    difficulty: 'Medium',
    prompt: `After inserting "in" and "inn", why does searching for "in" succeed?`,
    choices: [
      {
        label: 'The first n node is terminal even though it has a child.',
        correct: true,
      },
      {
        label: 'Search stops at the shortest word without checking a flag.',
      },
      {
        label: `The second n node is removed when "in" is inserted.`,
      },
      {
        label: 'Both words must end at the same leaf.',
      },
    ],
    explain: `The first n node marks the end of "in"; the next n extends the path for "inn". Terminal nodes can also have children.`,
  },
  {
    id: 'hard-pitfall',
    difficulty: 'Hard',
    prompt: `A search walks every character in "car" after only "card" was inserted. What check remains?`,
    choices: [
      {
        label: 'Check that the current node has no children.',
      },
      {
        label: 'Return true because the whole path was traversed.',
      },
      {
        label: 'Check the current node’s terminal flag.',
        correct: true,
      },
      {
        label: 'Check that this path has the depth of a leaf.',
      },
    ],
    explain: `The path for "car" exists as a prefix of "card", but no word ends at r. Exact-word search succeeds only when the final node is terminal.`,
  },
];

export const goSolution = `type node struct {
	children map[rune]*node
	isEnd    bool
}

func newNode() *node {
	return &node{children: make(map[rune]*node)}
}

type Trie struct{ root *node }

func NewTrie() *Trie { return &Trie{root: newNode()} }

func (t *Trie) Insert(word string) {
	cur := t.root
	for _, ch := range word {
		next, ok := cur.children[ch]
		if !ok {
			next = newNode()
			cur.children[ch] = next
		}
		cur = next
	}
	cur.isEnd = true
}

func (t *Trie) Search(word string) bool {
	cur := t.root
	for _, ch := range word {
		next, ok := cur.children[ch]
		if !ok {
			return false
		}
		cur = next
	}
	return cur.isEnd
}

func trieSearch(insert []string, search string) bool {
	t := NewTrie()
	for _, word := range insert {
		t.Insert(word)
	}
	return t.Search(search)
}
`;

const stages = [
  [
    'trie-nodes',
    'type node struct',
    'func (t *Trie) Insert(word string)',
    'define nodes and a trie root',
  ],
  [
    'create-children',
    'func (t *Trie) Insert(word string)',
    '\t\tcur = next',
    'create missing character links',
  ],
  [
    'mark-word',
    '\t\tcur = next',
    'func (t *Trie) Search(word string)',
    'mark the terminal word node',
  ],
  [
    'search-start',
    'func (t *Trie) Search(word string)',
    '\tfor _, ch := range word {\n\t\tnext, ok := cur.children[ch]\n\t\tif !ok {\n\t\t\treturn false',
    'start walking an existing path',
  ],
  [
    'search-terminal',
    '\tfor _, ch := range word {\n\t\tnext, ok := cur.children[ch]\n\t\tif !ok {\n\t\t\treturn false',
    'func trieSearch(insert []string',
    'require a complete word, not just a prefix',
  ],
  ['query-words', 'func trieSearch(insert []string', '', 'insert words and query the trie'],
] as const;

export const codePieces: CodePiece[] = stages.map(([id, start, end, role]) => {
  const begin = goSolution.indexOf(start);
  const finish = end ? goSolution.indexOf(end, begin + start.length) : goSolution.length;
  if (begin < 0 || finish < 0) throw new Error('Missing trie code stage: ' + id);
  return { id, code: goSolution.slice(begin, finish).trimEnd(), role };
});
