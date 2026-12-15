import type { GraphScene, ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: 4 → 5 → 1 → 9, we are handed the node holding 5 (target = 1) → 4 → 1 → 9.
 * Instrumented catalog solution:
 *   node.val = node.next.val → values read 4, 1, 1, 9 (5 is gone, 1 appears twice)
 *   node.next = node.next.next → the list reads 4 → 1 → 9
 *   the skipped node still holds 1 and still points at 9, but nothing points at it.
 *
 * Node ids a b c d are the four boxes; labels show the value inside each one.
 * c sits below the row so the skip arrow b → d does not pass through it.
 */

const chain: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'a', x: 4, y: 30 },
    { id: 'b', x: 32, y: 30 },
    { id: 'c', x: 60, y: 82 },
    { id: 'd', x: 88, y: 30 },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
    { from: 'c', to: 'd' },
    { from: 'b', to: 'd', hidden: true },
  ],
};

const start = { a: '4', b: '5', c: '1', d: '9' };
const copied = { a: '4', b: '1', c: '1', d: '9' };
/** After the skip, with the thrown-away card c off the page. */
const after = { a: '4', b: '1', d: '9' };

/** The chain before any skip arrow exists. */
const unskipped: Omit<GraphScene, 'frames' | 'headline'> = {
  ...chain,
  edges: chain.edges.filter((edge) => !edge.hidden),
};

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-delete-node',
  title: 'How Delete Node works',
  kicker: 'You stand on card 5 of a paper chain and cannot see behind you. Make 5 vanish',
  steps: [
    {
      id: 'story',
      label: 'The paper chain',
      title: 'Remove the card you are standing on',
      tone: 'teal',
      body: [
        'A paper chain of number cards reads 4 → 5 → 1 → 9. Each card knows only the **next** card. You are dropped onto card 5 — nobody tells you where the chain starts.',
        'Make the chain read [[teal|4 → 1 → 9]], as if 5 was never there.',
      ],
      note: 'You get a pointer to the node, never the head. The node is promised not to be the last one.',
      scene: {
        kind: 'story',
        headline: 'You only hold card 5',
        props: [
          { icon: 'scroll', label: 'Card 4', sub: 'behind you', tone: 'blue' },
          { icon: 'person', label: 'Card 5', sub: 'you are here', tone: 'pink', badge: '5' },
          { icon: 'scroll', label: 'Cards 1, 9', sub: 'ahead of you', tone: 'teal' },
        ],
        arrows: [
          { from: 0, to: 1, tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint' },
        ],
        footer: 'Goal: the chain reads 4 → 1 → 9.',
      },
    },
    {
      id: 'two-ways',
      label: 'Unhook or swap?',
      title: 'The normal way needs card 4',
      tone: 'blue',
      body: [
        'Normally you remove a card by making the card **before** it skip over it: 4 would point straight at 1.',
        'But arrows only go forward. From card 5 there is no way back to card 4, so you cannot change its arrow. Instead, [[green|copy the next card]] into yours and skip the next card.',
      ],
      note: 'The chain only has to **read** right. Which paper card is thrown away does not matter.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make 5 disappear',
        cards: [
          {
            title: 'Unhook card 5',
            lines: ['make 4 point at 1', 'needs card 4', 'card 4 is out of reach'],
            value: 'stuck',
            tone: 'red',
            icon: 'lock',
          },
          {
            title: 'Copy and skip',
            lines: ['write 1 on card 5', 'skip the old card 1', 'only needs cards ahead'],
            value: '2 moves',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'trap',
      label: 'No way back',
      title: 'Arrows only point forward',
      tone: 'red',
      body: [
        'Look from card 5: its arrow leads to 1, and 1’s arrow leads to 9. Nothing on our side leads back to 4.',
        'So card 5 itself must stay in the chain. What can change is the [[orange|number written on it]] and where **its** arrow points.',
      ],
      note: 'We can edit card 5 and anything after it, but not card 4.',
      scene: {
        ...unskipped,
        headline: 'From card 5 we can only look forward',
        frames: [
          {
            hint: 'We hold card 5. Card 4 is faded: no arrow leads us back to it.',
            labels: start,
            nodes: { a: 'dim', b: 'current', c: 'frontier', d: 'frontier' },
            tags: { b: 'node' },
            say: { text: 'card 4 can’t be reached from here', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Copy, then skip',
      title: 'Steal the next number, then skip it',
      tone: 'green',
      body: [
        'Move 1: copy the next card’s number onto our card. Move 2: point our card past the next card, at the one after it.',
        'Watch the numbers: for one moment [[orange|1 appears twice]]. The skip removes the extra one.',
      ],
      note: 'The card we skip is the one that really leaves the chain, not the card we stand on.',
      scene: {
        ...chain,
        headline: 'Each box shows the number written on it',
        frames: [
          {
            hint: 'Start: the chain reads 4 → 5 → 1 → 9. We stand on 5.',
            labels: start,
            nodes: { a: 'dim', b: 'current' },
            tags: { b: 'node' },
            board: [{ label: 'chain', value: '4 → 5 → 1 → 9' }],
          },
          {
            hint: 'Copy: node.Val = node.Next.Val. Our card now says 1, like the next card.',
            labels: copied,
            nodes: { a: 'dim', b: 'current', c: 'frontier' },
            tones: { b: 'orange', c: 'orange' },
            tags: { b: 'node', c: 'next' },
            edges: [{ from: 'b', to: 'c', tone: 'orange' }],
            board: [{ label: 'chain', value: '4 → 1 → 1 → 9', tone: 'orange' }],
          },
          {
            hint: 'Skip: node.Next = node.Next.Next. Our card points at 9; the old 1 is left out.',
            labels: copied,
            nodes: { a: 'dim', b: 'current', c: 'dim' },
            tags: { b: 'node' },
            edges: [
              { from: 'b', to: 'c', tone: 'red', style: 'cross' },
              { from: 'b', to: 'd', tone: 'pink' },
              { from: 'c', to: 'd', tone: 'faint' },
            ],
            board: [{ label: 'chain', value: '4 → 1 → 9', tone: 'green' }],
            say: { text: 'the old 1 still points at 9, but nobody points at it', tone: 'faint' },
          },
          {
            hint: 'Nothing reaches the old card, so it is gone. The chain reads 4 → 1 → 9.',
            labels: after,
            hide: ['c'],
            nodes: { a: 'done', b: 'done', d: 'done' },
            edges: [{ from: 'b', to: 'd', tone: 'green' }],
            board: [{ label: 'chain', value: '4 → 1 → 9', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The chain reads as if 5 was never there',
      tone: 'pink',
      body: [
        'Start at 4 and follow the arrows: [[pink|4 → 1 → 9]]. Exactly the old chain with 5 removed.',
        'Card 4 was never touched. Our card stayed in the chain, now holding 1, and the old card 1 was skipped.',
      ],
      note: 'The function returns nothing: the change happens right inside the chain.',
      scene: {
        ...chain,
        headline: 'Read the chain from card 4',
        frames: [
          {
            hint: 'From the head: 4 → 1 → 9.',
            labels: after,
            hide: ['c'],
            nodes: { a: 'done', b: 'done', d: 'done' },
            tags: { a: 'head' },
            edges: [
              { from: 'a', to: 'b', tone: 'pink' },
              { from: 'b', to: 'd', tone: 'pink' },
            ],
            board: [
              { label: 'before', value: '4 → 5 → 1 → 9' },
              { label: 'after', value: '4 → 1 → 9', tone: 'pink' },
            ],
          },
        ],
      },
    },
    {
      id: 'tail',
      label: 'Why not the last',
      title: 'Why the last card is not allowed',
      tone: 'purple',
      body: [
        'The trick copies from the **next** card. Card 9 has no next card — there is nothing to copy and nothing to skip.',
        'That is why the problem promises we are [[purple|never handed the last card]]. Removing it would need card 1’s arrow, which we cannot reach.',
      ],
      note: 'In Go, node.Next would be nil on the last card, and reading nil’s Val would crash.',
      scene: {
        kind: 'cards',
        headline: 'Copy-and-skip needs a card ahead',
        cards: [
          {
            title: 'A middle card',
            lines: ['there is a next card', 'copy its number', 'skip it'],
            value: 'works',
            tone: 'green',
            icon: 'scroll',
            wins: true,
          },
          {
            title: 'The last card',
            lines: ['next is nil', 'nothing to copy', 'not allowed here'],
            value: 'crash',
            tone: 'red',
            icon: 'bomb',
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
        'Two lines, two moves: copy the next number onto our node, then point our node past the next one.',
      ],
      note: 'Two moves however long the chain is.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc deleteNode(node *ListNode) {\n\tnode.Val = node.Next.Val\n\tnode.Next = node.Next.Next\n}\n',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'each card knows only the next',
            tone: 'teal',
            role: 'setup',
            why: "There is no arrow back to card 4, which is why we can't remove card 5 the normal way.",
          },
          {
            match: 'func deleteNode(node *ListNode) {',
            note: 'we get the node, never the head',
            tone: 'pink',
            role: 'setup',
            why: 'We are dropped onto card 5 with no idea where the chain starts, so all the work happens from here.',
          },
          {
            match: 'node.Val = node.Next.Val',
            note: 'copy: our card now says 1',
            tone: 'orange',
            role: 'store',
            why: 'Our card must stay in the chain, but its number can change: for a moment the chain reads 4, 1, 1, 9.',
          },
          {
            match: 'node.Next = node.Next.Next',
            note: 'skip: point past the old 1',
            tone: 'green',
            role: 'move',
            why: 'The extra 1 is skipped, so the chain reads 4 → 1 → 9. Card 4 was never touched.',
          },
        ],
        cost: {
          time: 'two moves → O(1)',
          space: 'no extra cards → O(1)',
        },
      },
    },
  ],
};

export default spec;
