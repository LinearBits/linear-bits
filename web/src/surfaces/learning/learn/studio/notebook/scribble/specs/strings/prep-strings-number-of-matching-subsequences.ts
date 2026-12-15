import type { ScribbleSpec } from '../../spec/scribbleSpec';

/*
 * Example: s = "abcde", words = ["a", "bb", "acd", "ace"] → 3.
 * Trace from the catalog solution (buckets keyed by the next letter a word waits for):
 *   start: a: [a, acd, ace]   b: [bb]
 *   s[0]=a: a finishes (cnt 1); acd → c, ace → c.   b: [bb]  c: [acd, ace]
 *   s[1]=b: bb takes its first b, waits for b again. b: [bb]  c: [acd, ace]
 *   s[2]=c: acd → d, ace → e.   b: [bb]  d: [acd]  e: [ace]
 *   s[3]=d: acd finishes (cnt 2).   s[4]=e: ace finishes (cnt 3).
 *   end: bb still waits in bucket b → 3.
 */

const empty = ['', '', ''];

const spec: ScribbleSpec = {
  itemId: 'prep-strings-number-of-matching-subsequences',
  title: 'How Matching Subsequences works',
  kicker: 'One long ribbon of letters, a pile of word cards, and five waiting jars',
  steps: [
    {
      id: 'story',
      label: 'The letter ribbon',
      title: 'Which words hide inside the ribbon?',
      tone: 'teal',
      body: [
        'A ribbon reads [[teal|a b c d e]]. You hold four word cards: **a**, **bb**, **acd** and **ace**.',
        'A word hides in the ribbon if you can find its letters **in order**, left to right, skipping any letters you like. How many cards hide in it?',
      ],
      note: 'Skipping is fine. Going back to the left is not, and each ribbon letter is used once.',
      scene: {
        kind: 'story',
        headline: 'How many cards can you trace in order?',
        props: [
          { icon: 'scroll', label: 'Ribbon', sub: 'a b c d e', tone: 'teal', badge: '5' },
          {
            icon: 'cards',
            label: 'Word cards',
            sub: 'a  bb  acd  ace',
            tone: 'orange',
            badge: '4',
          },
          { icon: 'trophy', label: 'Count', sub: 'cards that fit', tone: 'pink' },
        ],
        arrows: [
          { from: 1, to: 0, label: 'trace', tone: 'faint', dashed: true },
          { from: 0, to: 2, label: 'count', tone: 'faint', dashed: true },
        ],
        footer: 'Such a hidden word is called a subsequence.',
      },
    },
    {
      id: 'trace-one',
      label: 'Tracing one word',
      title: 'Find the letters in order',
      tone: 'orange',
      body: [
        'To check **ace**, look for an a, then a c after it, then an e after that. Found all three: it fits.',
        'To check **bb**, find a b, then look for a second b to its right. There is none, so [[red|bb does not fit]].',
      ],
      note: 'One b on the ribbon can only be used once.',
      scene: {
        kind: 'array',
        headline: 'The ribbon',
        rows: [{ label: 's', values: ['a', 'b', 'c', 'd', 'e'] }],
        frames: [
          {
            hint: 'The ribbon: a b c d e.',
          },
          {
            hint: 'ace: a at 0, c at 2, e at 4. In order, so ace fits.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 4, tone: 'green', style: 'fill' },
            ],
            hops: [
              { from: 0, to: 2, tone: 'green' },
              { from: 2, to: 4, tone: 'green' },
            ],
            board: [{ label: 'ace', value: 'fits', tone: 'green' }],
          },
          {
            hint: 'bb: the b at 1, then no second b to its right. bb does not fit.',
            marks: [
              { from: 1, tone: 'orange', style: 'fill' },
              { from: 2, to: 4, tone: 'red', style: 'bracket' },
            ],
            board: [{ label: 'bb', value: 'no 2nd b', tone: 'red' }],
          },
        ],
      },
    },
    {
      id: 'one-pass',
      label: 'One card at a time?',
      title: 'Read the ribbon once, not once per card',
      tone: 'pink',
      body: [
        'The easy way traces each card separately: four cards, four trips down the ribbon. With thousands of cards that is thousands of trips.',
        'Better: read the ribbon **once**. Every card waits in a jar labelled with the [[purple|next letter it needs]]. Each ribbon letter only wakes the cards in its own jar.',
      ],
      note: 'A card waiting for e does not care when the ribbon shows a b.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to check many words',
        cards: [
          {
            title: 'Card by card',
            lines: [
              'trace word 1 on the ribbon',
              'trace word 2 on the ribbon',
              'one trip per word',
            ],
            value: 'many trips',
            tone: 'red',
            icon: 'cards',
          },
          {
            title: 'Waiting jars',
            lines: ['card waits for next letter', 'ribbon read once', 'letter wakes its jar'],
            value: 'one trip',
            tone: 'green',
            icon: 'box',
            wins: true,
          },
        ],
        footer: 'Each card moves jars once per letter it has.',
      },
    },
    {
      id: 'buckets',
      label: 'Fill the jars',
      title: 'Every card waits for its first letter',
      tone: 'purple',
      body: [
        'Make one jar per letter. Drop each card into the jar of its **first** letter: a, acd and ace go in jar [[purple|a]], bb goes in jar **b**.',
        'Each card also keeps a little cursor: how many of its letters are found so far. At the start, zero.',
      ],
      note: 'Jars c, d and e start empty. Nobody needs those letters yet.',
      scene: {
        kind: 'grid',
        headline: 'Jars by next needed letter',
        rowLabels: ['a', 'b', 'c', 'd', 'e'],
        cells: [empty, empty, empty, empty, empty],
        frames: [
          {
            hint: 'Five empty jars, one for each letter of the ribbon.',
          },
          {
            hint: 'Card a starts with a: into jar a.',
            values: [['a', '', ''], empty, empty, empty, empty],
            marks: [{ r: 0, c: 0, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Card bb starts with b: into jar b.',
            values: [['a', '', ''], ['bb', '', ''], empty, empty, empty],
            marks: [{ r: 1, c: 0, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Card acd starts with a: into jar a, behind card a.',
            values: [['a', 'acd', ''], ['bb', '', ''], empty, empty, empty],
            marks: [{ r: 0, c: 1, tone: 'purple', style: 'ring' }],
          },
          {
            hint: 'Card ace starts with a too: jar a now holds three cards.',
            values: [['a', 'acd', 'ace'], ['bb', '', ''], empty, empty, empty],
            marks: [{ r: 0, c: 2, tone: 'purple', style: 'ring' }],
            board: [{ label: 'jar a', value: '3 cards' }],
          },
        ],
      },
    },
    {
      id: 'scan',
      label: 'Read the ribbon',
      title: 'Each letter empties one jar',
      tone: 'blue',
      body: [
        'Read the ribbon left to right. For letter [[blue|s[i]]], tip out its jar. Each card in it has found one more letter.',
        'A card with no letters left is [[green|done]]: count it. Any other card drops into the jar of the letter it needs next.',
      ],
      note: 'The jar is emptied first, so a card like bb that needs the same letter again waits for the next b.',
      scene: {
        kind: 'grid',
        headline: 'Jars by next needed letter',
        rowLabels: ['a', 'b', 'c', 'd', 'e'],
        cells: [['a', 'acd', 'ace'], ['bb', '', ''], empty, empty, empty],
        frames: [
          {
            hint: 'Before reading: three cards wait for a, one waits for b.',
            strip: { label: 'done', items: [] },
            board: [{ label: 'count', value: '0' }],
          },
          {
            hint: 's[0] = a. Tip jar a: card a is done. acd and ace now need c.',
            values: [empty, ['bb', '', ''], ['acd', 'ace', ''], empty, empty],
            marks: [{ r: 0, c: 0, c2: 2, tone: 'blue', style: 'fill' }],
            strip: { label: 'done', items: ['a'] },
            board: [
              { label: 'read', value: 's[0] = a', tone: 'blue' },
              { label: 'count', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 's[1] = b. Tip jar b: bb found one b. It needs another b, so back into jar b.',
            marks: [{ r: 1, c: 0, tone: 'blue', style: 'ring' }],
            strip: { label: 'done', items: ['a'] },
            board: [
              { label: 'read', value: 's[1] = b', tone: 'blue' },
              { label: 'count', value: '1' },
            ],
          },
          {
            hint: 's[2] = c. Tip jar c: acd now needs d, ace now needs e.',
            values: [empty, ['bb', '', ''], empty, ['acd', '', ''], ['ace', '', '']],
            marks: [{ r: 2, c: 0, c2: 1, tone: 'blue', style: 'fill' }],
            strip: { label: 'done', items: ['a'] },
            board: [
              { label: 'read', value: 's[2] = c', tone: 'blue' },
              { label: 'count', value: '1' },
            ],
          },
          {
            hint: 's[3] = d. Tip jar d: acd has no letters left. Done!',
            values: [empty, ['bb', '', ''], empty, empty, ['ace', '', '']],
            marks: [{ r: 3, c: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'done', items: ['a', 'acd'] },
            board: [
              { label: 'read', value: 's[3] = d', tone: 'blue' },
              { label: 'count', value: '2', tone: 'green' },
            ],
          },
          {
            hint: 's[4] = e. Tip jar e: ace has no letters left. Done!',
            values: [empty, ['bb', '', ''], empty, empty, empty],
            marks: [{ r: 4, c: 0, tone: 'blue', style: 'fill' }],
            strip: { label: 'done', items: ['a', 'acd', 'ace'] },
            board: [
              { label: 'read', value: 's[4] = e', tone: 'blue' },
              { label: 'count', value: '3', tone: 'green' },
            ],
          },
          {
            hint: 'The ribbon is over. bb is still waiting for a second b that never came.',
            marks: [{ r: 1, c: 0, tone: 'red', style: 'cross' }],
            strip: { label: 'done', items: ['a', 'acd', 'ace'] },
            board: [{ label: 'count', value: '3', tone: 'green' }],
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three cards hide in the ribbon',
      tone: 'pink',
      body: [
        'Cards **a**, **acd** and **ace** each found all their letters in order. Card **bb** got stuck waiting in jar b.',
        'So the answer is [[pink|3]].',
      ],
      note: 'Answer: 3. A word listed twice would be counted twice: each copy is its own card.',
      scene: {
        kind: 'array',
        headline: 'Which cards made it',
        showIndex: false,
        rows: [
          { label: 'card', values: ['a', 'bb', 'acd', 'ace'] },
          { label: 'fits?', values: ['yes', 'no', 'yes', 'yes'] },
        ],
        frames: [
          {
            hint: 'Three yes, one no: the answer is 3.',
            marks: [
              { row: 1, from: 0, tone: 'green', style: 'done' },
              { row: 1, from: 1, tone: 'red', style: 'cross' },
              { row: 1, from: 2, to: 3, tone: 'green', style: 'done' },
            ],
            board: [{ label: 'answer', value: '3', tone: 'pink' }],
            say: { text: 'one read of the ribbon checked all four ✓', tone: 'green' },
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
        'buckets is the row of jars. A wordNode is one card with its cursor idx. The big loop reads the ribbon; the inner loop tips out one jar.',
      ],
      note: 'delete before re-filling is what keeps bb from using the same b twice.',
      scene: {
        kind: 'code',
        code: 'type wordNode struct {\n\tword string\n\tidx  int\n}\n\nfunc numMatchingSubseq(s string, words []string) int {\n\tbuckets := map[byte][]wordNode{}\n\tfor _, w := range words {\n\t\tbuckets[w[0]] = append(buckets[w[0]], wordNode{w, 0})\n\t}\n\tcnt := 0\n\tfor i := 0; i < len(s); i++ {\n\t\tnodes := buckets[s[i]]\n\t\tdelete(buckets, s[i])\n\t\tfor _, nd := range nodes {\n\t\t\tnd.idx++\n\t\t\tif nd.idx == len(nd.word) {\n\t\t\t\tcnt++\n\t\t\t} else {\n\t\t\t\tbuckets[nd.word[nd.idx]] = append(buckets[nd.word[nd.idx]], nd)\n\t\t\t}\n\t\t}\n\t}\n\treturn cnt\n}\n',
        notes: [
          {
            match: 'idx  int',
            note: 'the card’s cursor: letters found so far',
            tone: 'purple',
            role: 'setup',
            why: 'Each card remembers how far it got, so it knows which letter to wait for next.',
          },
          {
            match: 'buckets := map',
            note: 'one jar per letter',
            tone: 'purple',
            role: 'setup',
            why: 'Jars keyed by the next needed letter let one ribbon letter wake only the cards that want it.',
          },
          {
            match: 'for _, w := range words {',
            note: 'put every card in a jar',
            tone: 'purple',
            role: 'loop',
            why: 'Every card must be waiting somewhere before the ribbon is read.',
          },
          {
            match: 'buckets[w[0]] = append',
            note: 'each card waits for its first letter',
            tone: 'purple',
            role: 'push',
            why: 'a, acd and ace go in jar a; bb goes in jar b. Every cursor starts at 0.',
          },
          {
            match: 'cnt := 0',
            note: 'no cards finished yet',
            tone: 'green',
            role: 'setup',
            why: 'cnt counts cards that found all their letters; it ends at 3.',
          },
          {
            match: 'for i := 0; i < len(s); i++ {',
            note: 'read the ribbon once',
            tone: 'blue',
            role: 'loop',
            why: 'One trip down a b c d e serves all four cards at once.',
          },
          {
            match: 'nodes := buckets[s[i]]',
            note: 'grab the jar for this letter',
            tone: 'blue',
            role: 'lookup',
            why: 'At s[0] = a this is a, acd and ace; jars for other letters are left alone.',
          },
          {
            match: 'delete(buckets, s[i])',
            note: 'tip the jar out empty',
            tone: 'blue',
            role: 'pop',
            why: 'Emptying first means bb, which needs b again, waits for the **next** b, not this one.',
          },
          {
            match: 'for _, nd := range nodes {',
            note: 'wake each card from the jar',
            tone: 'blue',
            role: 'loop',
            why: 'Every card in this jar has just found the letter it was waiting for.',
          },
          {
            match: 'nd.idx++',
            note: 'this card found one more letter',
            tone: 'blue',
            role: 'update',
            why: 'The cursor moves past the matched letter: acd goes from 1 found to 2 found at c.',
          },
          {
            match: 'if nd.idx == len(nd.word) {',
            note: 'cursor at the end: all letters found?',
            tone: 'green',
            role: 'compare',
            why: "A cursor at the word's end means every letter was found in order.",
          },
          {
            match: 'cnt++',
            note: 'no letters left: a done card',
            tone: 'green',
            role: 'update',
            why: 'a finishes at s[0], acd at s[3], ace at s[4]: three cards.',
          },
          {
            match: 'buckets[nd.word[nd.idx]] = append',
            note: 'drop it in its next letter’s jar',
            tone: 'orange',
            role: 'push',
            why: 'After a, acd and ace both move to jar c; bb goes back to jar b.',
          },
          {
            match: 'return cnt',
            note: 'cards hidden in the ribbon: 3',
            tone: 'pink',
            role: 'result',
            why: 'bb is still stuck in jar b, so the answer is 3.',
          },
        ],
        cost: {
          time: 'ribbon once + each card letter once → O(|s| + letters)',
          space: 'one card per word in the jars → O(number of words)',
        },
      },
    },
  ],
};

export default spec;
