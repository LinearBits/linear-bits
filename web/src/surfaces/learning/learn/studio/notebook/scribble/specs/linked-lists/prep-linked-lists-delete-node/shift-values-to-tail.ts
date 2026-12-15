import type { GraphScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: 4 → 5 → 1 → 9, we are handed the node holding 5 (target = 1) → 4 → 1 → 9.
 * Instrumented shift-values solution (boxes a b c d hold 4 5 1 9):
 *   node = b: b.next.next = d, not nil → b.val = 1 (values 4 1 1 9), node = c
 *   node = c: c.next.next = nil → loop ends
 *   c.val = d.val = 9 (values 4 1 9 9), then c.next = nil
 *   the list reads 4 → 1 → 9; the old tail d (still 9) is cut off.
 * The card that leaves is the tail, not the card after ours (as in copy-and-skip).
 */

const chain: Omit<GraphScene, 'frames' | 'headline'> = {
  kind: 'graph',
  directed: true,
  nodes: [
    { id: 'a', x: 4, y: 50 },
    { id: 'b', x: 32, y: 50 },
    { id: 'c', x: 60, y: 50 },
    { id: 'd', x: 88, y: 50 },
  ],
  edges: [
    { from: 'a', to: 'b' },
    { from: 'b', to: 'c' },
    { from: 'c', to: 'd' },
  ],
};

const cards = [4, 5, 1, 9];

const spec: ScribbleSpec = {
  itemId: 'prep-linked-lists-delete-node',
  solution: {
    approachId: 'shift-values-to-tail',
    label: 'Shift values to tail',
    file: 'variants/shift-values-to-tail.go',
  },
  title: 'Delete Node by shifting numbers back',
  kicker: 'Slide every number after yours back one card, then cut off the last card',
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
        footer: 'This time: every number ahead slides back one card.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Copy one number, or shift them all?',
      tone: 'pink',
      body: [
        'The main way copies the **next** card’s number onto ours and skips that next card: two moves, done.',
        'This way slides [[orange|every number]] after ours back by one card, all the way to the end, and then cuts off the [[red|last card]]. It reads the same afterwards — but it touches every card ahead.',
      ],
      note: 'Both only change cards from ours onward, so neither needs card 4. Shifting just does more work.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to make 5 disappear',
        cards: [
          {
            title: 'Copy and skip',
            lines: ['copy the next number', 'skip the next card', 'the main way'],
            value: 'O(1)',
            tone: 'blue',
            icon: 'scroll',
          },
          {
            title: 'Shift to tail',
            lines: ['copy each next number back', 'walk to the end', 'cut off the last card'],
            value: 'O(t)',
            tone: 'green',
            icon: 'stairs',
            wins: true,
          },
        ],
        footer: 'Here we follow the shift. t = cards after ours.',
      },
    },
    {
      id: 'idea',
      label: 'Slide back',
      title: 'Like people moving up one seat',
      tone: 'orange',
      body: [
        'Think of a row of seats. When one person leaves, everyone behind them moves up **one seat towards the front**. The last seat is then empty.',
        'Here the numbers move instead of people: 1 slides onto our card, 9 slides onto the card after it, and the empty last card is [[red|cut off]].',
      ],
      note: 'Card 4 is never touched — we only ever look forward.',
      scene: {
        kind: 'array',
        headline: 'The chain as a row of cards',
        rows: [{ label: 'card', values: cards }],
        showIndex: false,
        frames: [
          {
            hint: 'Each number after 5 slides back one card; the last card will be cut off.',
            pointers: [{ at: 1, label: 'node', tone: 'pink' }],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 3, tone: 'red', style: 'ring' },
            ],
            hops: [
              { from: 2, to: 1, tone: 'orange' },
              { from: 3, to: 2, tone: 'orange' },
            ],
            say: { text: 'numbers slide back, the last card goes', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Shift, then cut',
      title: 'Copy back card by card, then cut',
      tone: 'green',
      body: [
        'The loop runs while the card after ours is **not** the tail (node.Next.Next is not nil): copy the next number back, then step forward.',
        'When the next card is the tail, copy its number one last time and [[red|cut it off]].',
      ],
      note: 'Crossed-out numbers are the ones just written over.',
      scene: {
        kind: 'array',
        headline: 'Each box shows the number written on it',
        rows: [{ label: 'card', values: cards }],
        showIndex: false,
        frames: [
          {
            hint: 'Start: the chain reads 4 → 5 → 1 → 9. We stand on 5; card 4 is out of reach.',
            pointers: [{ at: 1, label: 'node', tone: 'pink' }],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
            board: [
              { label: 'chain', value: '4 → 5 → 1 → 9' },
              { label: 'next.next', value: 'card 9: go on', tone: 'blue' },
            ],
          },
          {
            hint: 'Not the tail yet, so copy the next number back: our card now says 1.',
            values: [[4, 1, 1, 9]],
            pointers: [{ at: 1, label: 'node', tone: 'pink' }],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
            hops: [{ from: 2, to: 1, tone: 'orange', label: 'copy' }],
            board: [{ label: 'chain', value: '4 → 1 → 1 → 9', tone: 'orange' }],
          },
          {
            hint: 'Step onto the next card (still 1). Its next.next is nil: the loop stops.',
            pointers: [{ at: 2, label: 'node', tone: 'pink' }],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 3, tone: 'blue', style: 'ring' },
            ],
            board: [
              { label: 'chain', value: '4 → 1 → 1 → 9', tone: 'orange' },
              { label: 'next.next', value: 'nil: stop', tone: 'red' },
            ],
            say: { text: 'the card after us is the tail', tone: 'blue' },
          },
          {
            hint: 'Last copy: this card takes the tail’s 9. For a moment, 9 is written twice.',
            values: [[4, 1, 9, 9]],
            pointers: [{ at: 2, label: 'node', tone: 'pink' }],
            marks: [{ from: 0, tone: 'faint', style: 'fill' }],
            hops: [{ from: 3, to: 2, tone: 'orange', label: 'copy' }],
            board: [{ label: 'chain', value: '4 → 1 → 9 → 9', tone: 'orange' }],
          },
          {
            hint: 'Cut: node.Next = nil. The old tail card falls off the end of the chain.',
            pointers: [{ at: 2, label: 'node', tone: 'pink' }],
            marks: [
              { from: 0, tone: 'faint', style: 'fill' },
              { from: 3, tone: 'red', style: 'cross' },
            ],
            board: [{ label: 'chain', value: '4 → 1 → 9', tone: 'green' }],
            say: { text: 'the card that leaves is the tail', tone: 'red' },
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
        'Our card now holds 1, the next card holds 9, and the old tail card — the one really thrown away — is no longer reached.',
      ],
      note: 'The function returns nothing: the change happens right inside the chain.',
      scene: {
        ...chain,
        headline: 'Each box shows the number written on it',
        frames: [
          {
            hint: 'After the cut, the first 9 points at nothing, so the old tail is never reached.',
            labels: { a: '4', b: '1', c: '9', d: '9' },
            nodes: { a: 'done', b: 'done', c: 'done', d: 'dim' },
            tags: { d: 'gone' },
            edges: [{ from: 'c', to: 'd', tone: 'red', style: 'cross' }],
            board: [{ label: 'cut off', value: 'the old tail', tone: 'red' }],
          },
          {
            hint: 'From the head: 4 → 1 → 9.',
            labels: { a: '4', b: '1', c: '9' },
            hide: ['d'],
            nodes: { a: 'done', b: 'done', c: 'done' },
            tags: { a: 'head' },
            edges: [
              { from: 'a', to: 'b', tone: 'pink' },
              { from: 'b', to: 'c', tone: 'pink' },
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
      id: 'cost',
      label: 'How many moves',
      title: 'One copy for every card ahead',
      tone: 'purple',
      body: [
        'With **t** cards after ours, the shift makes t copies and one cut. Our card had t = 2 cards after it: 2 copies, 1 cut.',
        'Copy-and-skip always needs just one copy and one skip, so it wins as soon as the chain ahead is long.',
      ],
      note: 'With t = 1 both ways do the same two moves.',
      scene: {
        kind: 'growth',
        headline: 'Moves when t cards come after ours',
        rows: [
          { left: 't = 1', right: '1 copy + 1 cut' },
          { left: 't = 2 (ours)', right: '2 copies + 1 cut' },
          { left: 't = 1,000', right: '1,000 copies + 1 cut' },
        ],
        mood: 'worried',
        footer: 'Copy-and-skip: 1 copy + 1 skip, every time.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The loop shifts numbers back while the next card is not the tail. After it, one last copy takes the tail’s number and node.Next = nil cuts the tail off.',
      ],
      note: 'Unlike the main way, this code quietly does nothing if it is handed the tail.',
      scene: {
        kind: 'code',
        code: 'type ListNode struct {\n\tVal  int\n\tNext *ListNode\n}\n\nfunc deleteNode(node *ListNode) {\n\tif node == nil || node.Next == nil {\n\t\treturn\n\t}\n\tfor node.Next.Next != nil {\n\t\tnode.Val = node.Next.Val\n\t\tnode = node.Next\n\t}\n\tnode.Val = node.Next.Val\n\tnode.Next = nil\n}\n',
        notes: [
          {
            match: 'Next *ListNode',
            note: 'each card knows only the next',
            tone: 'teal',
            role: 'setup',
            why: 'Without the card before ours, we can’t reroute its arrow, so numbers move instead of cards.',
          },
          {
            match: 'if node == nil || node.Next == nil',
            note: 'no card, or the tail: do nothing',
            tone: 'yellow',
            role: 'guard',
            why: 'With no next card, there is no number to copy back and no card to cut.',
          },
          {
            match: 'return',
            note: 'nothing to do',
            tone: 'yellow',
            role: 'guard',
            why: 'Leaves the list as it is.',
          },
          {
            match: 'for node.Next.Next != nil',
            note: 'until the next card is the tail',
            tone: 'blue',
            role: 'loop',
            why: 'Stops on the second-last card, which must stay to cut off the tail.',
          },
          {
            match: 'node.Val = node.Next.Val',
            note: 'copy the next number back',
            tone: 'orange',
            role: 'store',
            why: '5 becomes 1: the list now reads 4 1 1 9.',
          },
          {
            match: 'node = node.Next',
            note: 'step onto the next card',
            tone: 'pink',
            role: 'move',
            why: 'Walks on, so every later number shifts back too. This costs a step per card, unlike copy-and-skip.',
          },
          {
            match: 'node.Val = node.Next.Val',
            note: 'last copy: take the tail’s number',
            tone: 'orange',
            role: 'store',
            why: 'The second-last card takes 9: the list reads 4 1 9 9.',
          },
          {
            match: 'node.Next = nil',
            note: 'cut off the old tail',
            tone: 'red',
            role: 'store',
            why: 'The old tail’s 9 is now a copy, so cutting it off gives 4 → 1 → 9.',
          },
        ],
        cost: {
          time: 'one copy per card ahead → O(t)',
          space: 'no extra cards → O(1)',
        },
      },
    },
  ],
};

export default spec;
