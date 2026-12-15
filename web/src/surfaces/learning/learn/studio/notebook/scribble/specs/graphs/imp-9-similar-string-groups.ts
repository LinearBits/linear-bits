import type { GraphFrame, GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: strs = ["tars", "rats", "arts", "star"] → 2.
 * Pairs in loop order (traced): tars·rats 2 ✓, tars·arts 3 (stop), tars·star 3
 * (stop), rats·arts 2 ✓, rats·star 3, arts·star 3. Unions: rats→tars, arts→tars.
 */

const words: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  nodes: [
    { id: 'tars', x: 8, y: 84 },
    { id: 'rats', x: 50, y: 8 },
    { id: 'arts', x: 92, y: 84 },
    { id: 'star', x: 50, y: 62 },
  ],
  edges: [
    { from: 'tars', to: 'rats', weight: '2' },
    { from: 'tars', to: 'arts', weight: '3+' },
    { from: 'tars', to: 'star', weight: '3+' },
    { from: 'rats', to: 'arts', weight: '2' },
    { from: 'rats', to: 'star', weight: '3+' },
    { from: 'arts', to: 'star', weight: '3+' },
  ],
};

/**
 * The parent arrows (child → parent), hidden until a frame draws them. A mark
 * drawn child → parent picks the arrow; each line runs from the parent's end,
 * so it bows aside from an arrow on the same pair.
 */
const withArrows: Omit<GraphScene, 'frames' | 'headline'> = {
  ...words,
  edges: [
    { from: 'rats', to: 'tars', hidden: true, directed: true },
    { from: 'arts', to: 'tars', hidden: true, directed: true },
    ...words.edges,
  ],
};

type Mark = NonNullable<GraphFrame['edges']>[number];
const arrow = (from: string): Mark => ({ from, to: 'tars', tone: 'purple' });

const spec: ScribbleSpec = {
  itemId: 'imp-9-similar-string-groups',
  title: 'How Similar String Groups works',
  kicker: 'Four letter-tile words, one swap at a time, and word families',
  steps: [
    {
      id: 'story',
      label: 'The tiles',
      title: 'How many word families?',
      tone: 'teal',
      body: [
        'Four words made of the same letter tiles: **tars, rats, arts, star**. Two words are [[teal|cousins]] if swapping two tiles in one gives the other.',
        'A cousin of a cousin is family too. How many separate [[pink|families]] are there?',
      ],
      note: 'A word is also a cousin of an identical copy of itself (0 tiles differ).',
      scene: {
        kind: 'story',
        headline: 'Swap two tiles → cousins',
        props: [
          { icon: 'letters', label: 'Four words', sub: 'same 4 tiles', tone: 'teal' },
          { icon: 'cards', label: 'Swap two tiles', sub: '= cousins', tone: 'orange' },
          { icon: 'puzzle', label: 'Families?', sub: 'count the groups', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'tars, rats, arts, star',
      },
    },
    {
      id: 'cousins',
      label: 'Cousin test',
      title: 'Are two words cousins?',
      tone: 'orange',
      body: [
        'Line the words up and count the positions where the tiles **differ**. Exactly [[green|2]] differences means one swap fixes it. 0 means the words are the same.',
        'Since all the words use the same tiles, 1 difference is impossible. And [[red|3 or more]] means one swap can never be enough — so stop counting at 3.',
      ],
      note: 'Cousins: 0 or 2 differences. Anything else: not cousins.',
      scene: {
        kind: 'array',
        headline: 'Count the positions that differ',
        rows: [
          { label: 'word 1', values: ['t', 'a', 'r', 's'] },
          { label: 'word 2', values: ['r', 'a', 't', 's'] },
        ],
        frames: [
          {
            hint: 'tars vs rats: positions 0 and 2 differ. Swap the t and r → cousins!',
            marks: [
              { row: 0, from: 0, tone: 'green', style: 'ring' },
              { row: 0, from: 2, tone: 'green', style: 'ring' },
              { row: 1, from: 0, tone: 'green', style: 'ring' },
              { row: 1, from: 2, tone: 'green', style: 'ring' },
            ],
            hops: [{ row: 0, from: 0, to: 2, tone: 'green', label: 'swap', both: true }],
            board: [{ label: 'differ', value: '2 → cousins', tone: 'green' }],
          },
          {
            hint: 'tars vs arts: positions 0, 1, 2 all differ. At 3 we stop — not cousins.',
            fresh: true,
            values: [
              ['t', 'a', 'r', 's'],
              ['a', 'r', 't', 's'],
            ],
            marks: [
              { row: 0, from: 0, to: 2, tone: 'red', style: 'cross' },
              { row: 1, from: 0, to: 2, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'differ', value: '3 → stop', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'chains',
      label: 'Families chain up',
      title: 'Cousins of cousins',
      tone: 'blue',
      body: [
        'tars and arts are **not** cousins. But tars ↔ rats and rats ↔ arts are, so all three are one [[blue|family]] through rats.',
        'So we can’t just count pairs: we must merge families as we find links, then count what’s left.',
      ],
      note: 'Draw each word as a node. Every pair gets a line; the number is how many positions differ (3+ = we stopped at 3).',
      scene: {
        ...words,
        headline: 'Lines show how many tiles differ',
        frames: [
          {
            hint: 'Only two lines say 2: tars–rats and rats–arts. They chain into one family.',
            tones: { tars: 'blue', rats: 'blue', arts: 'blue' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'blue' },
              { from: 'rats', to: 'arts', tone: 'blue' },
            ],
            say: { text: 'tars and arts: family through rats', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'two-ways',
      label: 'Merging families',
      title: 'How to merge families fast',
      tone: 'pink',
      body: [
        'Repainting every member when two families merge works, but a big family gets repainted again and again.',
        'Union-Find is faster: each family has a [[purple|captain]], every word points toward its captain, and a merge just points one captain at the other.',
      ],
      note: 'Start with 4 families (one per word). Every real merge makes one fewer.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to merge',
        cards: [
          {
            title: 'Repaint all',
            lines: ['recolour every member', 'big families: slow', 'again and again'],
            value: 'slow',
            tone: 'red',
            icon: 'magnifier',
          },
          {
            title: 'Captains',
            lines: ['point to a captain', 'merge = move 1 arrow', 'count goes down by 1'],
            value: 'fast',
            tone: 'purple',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'pairs',
      label: 'Check every pair',
      title: 'Test every pair, merge cousins',
      tone: 'green',
      body: [
        'Go through every pair once, in order. Cousins? Find both captains — if they differ, the [[green|smaller family joins the bigger]] and the family count drops by 1.',
        'A word that joins a family points an [[purple|arrow]] at its captain: **rats → tars** means “my captain is tars”.',
      ],
      note: '4 words → 6 pairs to test.',
      scene: {
        ...withArrows,
        headline: 'Every pair, one at a time',
        frames: [
          {
            hint: 'Start: 4 words, 4 families, everyone is their own captain.',
            tags: { tars: 'cap', rats: 'cap', arts: 'cap', star: 'cap' },
            board: [{ label: 'families', value: '4', tone: 'pink' }],
          },
          {
            hint: 'tars · rats: 2 differ → cousins. Different captains, so rats joins tars.',
            tones: { tars: 'green', rats: 'green' },
            tags: { tars: 'cap', arts: 'cap', star: 'cap' },
            edges: [{ from: 'tars', to: 'rats', tone: 'green' }, arrow('rats')],
            board: [
              { label: 'pair', value: 'tars · rats', tone: 'orange' },
              { label: 'families', value: '4 − 1 = 3', tone: 'pink' },
            ],
          },
          {
            hint: 'tars · arts: 3 differ → stop counting. Not cousins.',
            tones: { tars: 'green', rats: 'green' },
            tags: { tars: 'cap', arts: 'cap', star: 'cap' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              arrow('rats'),
              { from: 'tars', to: 'arts', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'tars · arts', tone: 'orange' },
              { label: 'families', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'tars · star: 3 differ → not cousins.',
            tones: { tars: 'green', rats: 'green' },
            tags: { tars: 'cap', arts: 'cap', star: 'cap' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              arrow('rats'),
              { from: 'tars', to: 'star', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'tars · star', tone: 'orange' },
              { label: 'families', value: '3', tone: 'pink' },
            ],
          },
          {
            hint: 'rats · arts: 2 differ → cousins. rats’ captain is tars (size 2), so arts joins tars.',
            tones: { tars: 'green', rats: 'green', arts: 'green' },
            tags: { tars: 'cap', star: 'cap' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
              arrow('rats'),
              arrow('arts'),
            ],
            board: [
              { label: 'pair', value: 'rats · arts', tone: 'orange' },
              { label: 'families', value: '3 − 1 = 2', tone: 'pink' },
            ],
          },
          {
            hint: 'rats · star: 3 differ → not cousins.',
            tones: { tars: 'green', rats: 'green', arts: 'green' },
            tags: { tars: 'cap', star: 'cap' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
              arrow('rats'),
              arrow('arts'),
              { from: 'rats', to: 'star', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'rats · star', tone: 'orange' },
              { label: 'families', value: '2', tone: 'pink' },
            ],
          },
          {
            hint: 'arts · star: 3 differ → not cousins. All 6 pairs done.',
            tones: { tars: 'green', rats: 'green', arts: 'green' },
            tags: { tars: 'cap', star: 'cap' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
              arrow('rats'),
              arrow('arts'),
              { from: 'arts', to: 'star', tone: 'red', style: 'cross' },
            ],
            board: [
              { label: 'pair', value: 'arts · star', tone: 'orange' },
              { label: 'families', value: '2', tone: 'pink' },
            ],
            say: { text: 'star never found a cousin', tone: 'faint' },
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
        'Family one: [[green|tars, rats, arts]] (captain tars). Family two: [[purple|star]], all alone. That makes [[pink|2]] families.',
      ],
      note: 'Answer: 2',
      scene: {
        ...words,
        headline: 'Two families',
        frames: [
          {
            hint: '{tars, rats, arts} and {star}.',
            tones: { tars: 'green', rats: 'green', arts: 'green', star: 'purple' },
            edges: [
              { from: 'tars', to: 'rats', tone: 'green' },
              { from: 'rats', to: 'arts', tone: 'green' },
            ],
            board: [{ label: 'families', value: '2', tone: 'pink' }],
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
        'Two loops test every pair; the inner loop is the cousin test. parent and size are the captains, and groups is the family count.',
      ],
      note: 'n words make n × (n − 1) ÷ 2 pairs, each checked in up to L letters.',
      scene: {
        kind: 'code',
        code: 'func numSimilarGroups(strs []string) int {\n\tn := len(strs)\n\tparent := make([]int, n)\n\tsize := make([]int, n)\n\tfor i := range parent {\n\t\tparent[i] = i\n\t\tsize[i] = 1\n\t}\n\tgroups := n\n\tfor i := 0; i < n; i++ {\n\t\tfor j := i + 1; j < n; j++ {\n\t\t\tdiffs := 0\n\t\t\tfor k := 0; k < len(strs[i]); k++ {\n\t\t\t\tif strs[i][k] != strs[j][k] {\n\t\t\t\t\tdiffs++\n\t\t\t\t\tif diffs > 2 {\n\t\t\t\t\t\tbreak\n\t\t\t\t\t}\n\t\t\t\t}\n\t\t\t}\n\t\t\tif diffs == 0 || diffs == 2 {\n\t\t\t\tsimilarGroupsUnion(parent, size, &groups, i, j)\n\t\t\t}\n\t\t}\n\t}\n\treturn groups\n}\n\nfunc similarGroupsFind(parent []int, x int) int {\n\tif parent[x] != x {\n\t\tparent[x] = similarGroupsFind(parent, parent[x])\n\t}\n\treturn parent[x]\n}\n\nfunc similarGroupsUnion(parent, size []int, groups *int, x, y int) {\n\trx, ry := similarGroupsFind(parent, x), similarGroupsFind(parent, y)\n\tif rx == ry {\n\t\treturn\n\t}\n\tif size[rx] < size[ry] {\n\t\trx, ry = ry, rx\n\t}\n\tparent[ry] = rx\n\tsize[rx] += size[ry]\n\t*groups--\n}\n',
        notes: [
          {
            match: 'n := len(strs)',
            note: 'four words',
            tone: 'teal',
            role: 'setup',
            why: 'One captain slot per word.',
          },
          {
            match: 'parent := make([]int, n)',
            note: 'who each word points to',
            tone: 'purple',
            role: 'setup',
            why: 'Following arrows up to a captain names a word’s family.',
          },
          {
            match: 'size := make([]int, n)',
            note: 'each family’s size',
            tone: 'purple',
            role: 'setup',
            why: 'Lets the smaller family join the bigger one.',
          },
          {
            match: 'for i := range parent {',
            note: 'every word',
            tone: 'purple',
            role: 'loop',
            why: 'Every word starts alone.',
          },
          {
            match: 'parent[i] = i',
            note: 'every word is its own captain',
            tone: 'purple',
            role: 'store',
            why: 'Pointing at yourself marks a captain.',
          },
          {
            match: 'size[i] = 1',
            note: 'a family of one',
            tone: 'purple',
            role: 'store',
            why: 'Sizes grow as families merge.',
          },
          {
            match: 'groups := n',
            note: 'n words → n families to start',
            tone: 'pink',
            role: 'setup',
            why: 'Each merge drops it by one; what is left is the answer.',
          },
          {
            match: 'for i := 0; i < n; i++ {',
            note: 'first word of the pair',
            tone: 'green',
            role: 'loop',
            why: 'Together with j > i, every pair is tested once.',
          },
          {
            match: 'for j := i + 1; j < n; j++ {',
            note: 'every pair, once',
            tone: 'green',
            role: 'loop',
            why: 'tars·rats, tars·arts, tars·star, rats·arts…',
          },
          {
            match: 'diffs := 0',
            note: 'differing tiles so far',
            tone: 'orange',
            role: 'setup',
            why: 'The cousin test counts positions that differ.',
          },
          {
            match: 'for k := 0; k < len(strs[i]); k++ {',
            note: 'line the tiles up',
            tone: 'orange',
            role: 'loop',
            why: 'All words are the same length, so compare position by position.',
          },
          {
            match: 'if strs[i][k] != strs[j][k] {',
            note: 'a tile that differs',
            tone: 'orange',
            role: 'compare',
            why: 'tars vs rats differ at positions 0 and 2.',
          },
          {
            match: 'diffs++',
            note: 'one more difference',
            tone: 'orange',
            role: 'update',
            why: 'Exactly 2 means one swap fixes it.',
          },
          {
            match: 'if diffs > 2 {',
            note: '3 is too many: stop counting',
            tone: 'red',
            role: 'compare',
            why: 'One swap can fix at most 2 positions, so the exact count no longer matters.',
          },
          {
            match: 'break',
            note: 'stop comparing',
            tone: 'red',
            role: 'guard',
            why: 'Saves time on long words that are clearly not cousins.',
          },
          {
            match: 'if diffs == 0 || diffs == 2 {',
            note: 'same word, or one swap apart',
            tone: 'green',
            role: 'compare',
            why: 'Same word or one swap apart: either way, the same family.',
          },
          {
            match: 'similarGroupsUnion(parent, size, &groups, i, j)',
            note: 'merge their families',
            tone: 'green',
            role: 'recurse',
            why: 'rats joins tars, then arts joins tars too.',
          },
          {
            match: 'return groups',
            note: 'the number of families',
            tone: 'pink',
            role: 'result',
            why: '2: {tars, rats, arts} and {star}.',
          },
          {
            match: 'if parent[x] != x {',
            note: 'not the captain yet?',
            tone: 'purple',
            role: 'compare',
            why: 'Only a captain points at itself.',
          },
          {
            match: 'parent[x] = similarGroupsFind(parent, parent[x])',
            note: 'shortcut straight to the captain',
            tone: 'purple',
            role: 'recurse',
            why: 'Pointing straight at the captain makes later finds one hop.',
          },
          {
            match: 'return parent[x]',
            note: 'the captain',
            tone: 'purple',
            role: 'result',
            why: 'Words share a family exactly when they share a captain.',
          },
          {
            match: 'rx, ry := similarGroupsFind(parent, x), similarGroupsFind(parent, y)',
            note: 'both captains',
            tone: 'purple',
            role: 'lookup',
            why: 'Families merge through their captains.',
          },
          {
            match: 'if rx == ry {',
            note: 'already one family',
            tone: 'blue',
            role: 'compare',
            why: 'Two cousins already linked through another word share a captain, so there is nothing to merge.',
          },
          {
            match: 'return',
            note: 'nothing to merge',
            tone: 'blue',
            role: 'guard',
            why: 'The family count must not drop.',
          },
          {
            match: 'if size[rx] < size[ry] {',
            note: 'keep the bigger family’s captain',
            tone: 'purple',
            role: 'compare',
            why: 'The smaller family joins, keeping arrow chains short.',
          },
          {
            match: 'rx, ry = ry, rx',
            note: 'swap so rx is bigger',
            tone: 'purple',
            role: 'move',
            why: 'rx is always the captain that stays.',
          },
          {
            match: 'parent[ry] = rx',
            note: 'smaller family joins the bigger',
            tone: 'purple',
            role: 'store',
            why: 'rats → tars: “my captain is tars”.',
          },
          {
            match: 'size[rx] += size[ry]',
            note: 'the family grows',
            tone: 'purple',
            role: 'update',
            why: 'tars’s family reaches 3.',
          },
          {
            match: '*groups--',
            note: 'two families became one',
            tone: 'pink',
            role: 'update',
            why: '4 → 3 → 2.',
          },
        ],
        cost: {
          time: 'every pair, tile by tile → O(n² · L)',
          space: 'one arrow and one size per word → O(n)',
        },
      },
    },
  ],
};

export default spec;
