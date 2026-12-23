import type { ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';
import { stepsPart2 } from './_parts/prep-design-guess-the-word/stepsPart2';

/*
 * Example (catalog Python, checked against the Go reference): words
 * rocket pocket locket jacket packet ticket bucket basket, secret packet.
 *   Round 1: worst piles rocket 4, pocket 3, locket 4, jacket 6, packet 5,
 *            ticket 6, bucket 7, basket 4 → guess pocket → 5 → rocket locket packet.
 *   Round 2: rocket 1, locket 1, packet 2 → guess rocket (first of the tie) → 4 → packet.
 *   Round 3: guess packet → 6. Three calls.
 * Matches vs pocket: 5 6 5 4 5 4 4 3. vs bucket: 4 4 4 4 4 4 6 4.
 */

const _ = '';
const WORDS = ['rocket', 'pocket', 'locket', 'jacket', 'packet', 'ticket', 'bucket', 'basket'];
const SPOTS = ['1', '2', '3', '4', '5', '6'];

/** One grid row per word: its six letters, then the m (matches) box. */
const rows = (words: string[], m: SpecCell[]): SpecCell[][] =>
  words.map((word, r) => [...word.split(''), m[r] ?? _]);

const LEFT = ['rocket', 'locket', 'packet'];

const spec: ScribbleSpec = {
  itemId: 'prep-design-guess-the-word',
  title: 'How Guess the Word works',
  kicker: 'A robot guard, eight password suspects, and only ten tries',
  steps: [
    {
      id: 'story',
      label: 'The robot guard',
      title: 'Ten tries to open the door',
      tone: 'teal',
      body: [
        'A robot guards a treasure door. Its password is one of eight words: [[teal|rocket, pocket, locket, jacket, packet, ticket, bucket, basket]].',
        'Say a word, and the robot answers with one number: how many letters are [[green|the same letter in the same spot]] as the password. You get 10 tries.',
      ],
      note: 'Psst, only you get to peek: the password is packet. Use it to check every robot answer.',
      scene: {
        kind: 'story',
        headline: 'Find the password in 10 tries',
        props: [
          { icon: 'letters', label: '8 words', sub: 'one is the secret', tone: 'teal', badge: '8' },
          { icon: 'robot', label: 'Robot guard', sub: 'knows the password', tone: 'purple' },
          { icon: 'lock', label: 'Treasure door', sub: 'only 10 tries', tone: 'orange' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'say a word', tone: 'faint' },
          { from: 1, to: 2, label: 'all 6 = open', tone: 'faint', dashed: true },
        ],
        footer: 'The robot never says which letters were right.',
      },
    },
    {
      id: 'buttons',
      label: 'The buttons',
      title: 'One robot button, one plan',
      tone: 'blue',
      body: [
        'The robot has one button: [[purple|guess(word)]]. It answers a number from 0 to 6: how many letters sit in exactly the right spot.',
        'We write [[green|findSecretWord(words, master)]]: a plan that presses guess at most 10 times, and one of those presses must be the password.',
      ],
      note: 'master in the code is the robot. In Go its button is Guess. When it answers 6, the door opens.',
      scene: {
        kind: 'cards',
        headline: 'The robot’s button and our plan',
        cards: [
          {
            title: 'guess(word)',
            lines: ['say a 6-letter word', 'the robot counts the', 'same-spot letters'],
            value: '0 to 6',
            tone: 'purple',
            icon: 'robot',
          },
          {
            title: 'findSecretWord',
            lines: ['our plan', 'presses guess ≤ 10 times', 'one press must hit all 6'],
            tone: 'green',
            icon: 'map',
          },
        ],
        footer: 'Every robot answer is a clue. Don’t waste it.',
      },
    },
    {
      id: 'matches',
      label: 'Same letter, same spot',
      title: 'How the robot counts',
      tone: 'green',
      body: [
        'Write the guess on top of the password and compare spot by spot. pocket against packet: p = p, but o ≠ a. Then c, k, e, t all match.',
        'That’s [[green|5 matches]]. The robot only says “5”. It never tells you that spot 2 was the wrong one.',
      ],
      note: 'We call this number the **matches**. In the code it’s m.',
      scene: {
        kind: 'grid',
        headline: 'Guess pocket, password packet',
        colLabels: SPOTS,
        cells: [
          ['p', 'o', 'c', 'k', 'e', 't'],
          ['p', 'a', 'c', 'k', 'e', 't'],
        ],
        frames: [
          {
            hint: 'Top: the guess, pocket. Bottom: the password, packet. Spot 1: p and p match!',
            marks: [{ r: 0, c: 0, r2: 1, tone: 'green', style: 'fill' }],
            board: [{ label: 'matches', value: '1 so far', tone: 'green' }],
          },
          {
            hint: 'Spot 2: o and a are different. No match there.',
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 1, r2: 1, tone: 'red', style: 'ring' },
            ],
            board: [{ label: 'matches', value: '1 so far', tone: 'green' }],
          },
          {
            hint: 'Spots 3 to 6: c, k, e, t match. 1 + 4 = 5 matches in all.',
            marks: [
              { r: 0, c: 0, r2: 1, tone: 'green', style: 'fill' },
              { r: 0, c: 1, r2: 1, tone: 'red', style: 'ring' },
              { r: 0, c: 2, r2: 1, c2: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'call', value: 'guess(pocket)', tone: 'purple' },
              { label: 'gives', value: '5', tone: 'green' },
            ],
            say: { text: 'the robot says 5, not which 5', tone: 'purple' },
          },
        ],
      },
    },
    {
      id: 'one-by-one',
      label: 'One by one?',
      title: 'Try every word in turn?',
      tone: 'pink',
      body: [
        'Easiest plan: say the words in order: rocket, pocket, locket… For packet that takes 5 tries. For basket, all 8.',
        'Bigger lists break it. With 100 words, one by one could take [[red|100 tries]], and we only have 10.',
      ],
      note: 'Each clue can cross out lots of words at once. That’s how we win.',
      scene: {
        kind: 'growth',
        headline: 'Tries needed, one word at a time',
        rows: [
          { left: '8 words', right: 'up to 8 tries' },
          { left: '30 words', right: 'up to 30 tries' },
          { left: '100 words', right: 'up to 100 tries' },
        ],
        mood: 'worried',
        footer: 'Only 10 tries allowed!',
      },
    },
    {
      id: 'piles',
      label: 'Sort into piles',
      title: 'Pick the smallest worst pile',
      tone: 'orange',
      body: [
        'Before you guess a word, imagine the robot’s answer. Sort the other words into [[orange|piles]] by how many matches each has with your guess.',
        'The robot’s number tells you which pile the password is in. So the biggest pile is your **worst case**. Choose the guess whose biggest pile is smallest.',
      ],
      note: 'Making the worst case as small as possible has a name: **minimax**.',
      scene: {
        kind: 'cards',
        headline: 'Which guess leaves the fewest words?',
        cards: [
          {
            title: 'Guess bucket',
            lines: ['all 7 others match it', 'in 4 spots: one pile', 'robot says 4: 7 left'],
            value: 'worst 7',
            tone: 'red',
            icon: 'box',
          },
          {
            title: 'Guess pocket',
            lines: [
              'pile 5: rocket locket packet',
              'pile 4: jacket ticket bucket',
              'pile 3: basket',
            ],
            value: 'worst 3',
            tone: 'green',
            icon: 'magnifier',
            wins: true,
          },
        ],
        footer: 'Of all 8 words, pocket has the smallest worst pile.',
      },
    },
    {
      id: 'round-1',
      label: 'Round 1',
      title: 'Try 1: guess pocket',
      tone: 'green',
      body: [
        'The **m** column holds each word’s matches with the word we’re thinking of guessing. Same number = same pile.',
        'The plan scores all 8 words this way. Here are two of them: bucket, the worst, and pocket, the best.',
      ],
      note: 'One try took us from 8 words down to 3.',
      scene: {
        kind: 'grid',
        headline: 'Eight words, any could be the password',
        colLabels: [...SPOTS, 'm'],
        cells: rows(WORDS, []),
        frames: [
          {
            hint: 'What if we guessed bucket? Every other word has m = 4: one pile of 7.',
            values: rows(WORDS, [4, 4, 4, 4, 4, 4, 6, 4]),
            fresh: true,
            marks: [
              { r: 6, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 5, tone: 'red', style: 'fill' },
              { r: 7, c: 6, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'bucket', tone: 'purple' },
              { label: 'worst pile', value: '7 words', tone: 'red' },
            ],
          },
          {
            hint: 'What if we guessed pocket? Piles: m = 5 (3 words), m = 4 (3 words), m = 3 (1).',
            values: rows(WORDS, [5, 6, 5, 4, 5, 4, 4, 3]),
            fresh: true,
            marks: [
              { r: 1, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, tone: 'orange', style: 'fill' },
              { r: 2, c: 6, tone: 'orange', style: 'fill' },
              { r: 4, c: 6, tone: 'orange', style: 'fill' },
              { r: 3, c: 6, tone: 'blue', style: 'fill' },
              { r: 5, c: 6, r2: 6, tone: 'blue', style: 'fill' },
              { r: 7, c: 6, tone: 'teal', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'pocket', tone: 'purple' },
              { label: 'worst pile', value: '3 words', tone: 'green' },
            ],
          },
          {
            hint: 'guess(pocket): the robot says 5. So the password is in the m = 5 pile.',
            marks: [
              { r: 0, c: 0, c2: 6, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, c2: 6, tone: 'orange', style: 'ring' },
              { r: 4, c: 0, c2: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'guess(pocket)', tone: 'purple' },
              { label: 'gives', value: '5', tone: 'orange' },
            ],
          },
          {
            hint: 'Cross out every word whose m isn’t 5, and pocket too. Left: rocket, locket, packet.',
            marks: [
              { r: 1, c: 0, c2: 6, tone: 'faint', style: 'cross' },
              { r: 3, c: 0, c2: 6, tone: 'faint', style: 'cross' },
              { r: 5, c: 0, r2: 7, c2: 6, tone: 'faint', style: 'cross' },
              { r: 0, c: 0, c2: 6, tone: 'orange', style: 'ring' },
              { r: 2, c: 0, c2: 6, tone: 'orange', style: 'ring' },
              { r: 4, c: 0, c2: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'guess(pocket)', tone: 'purple' },
              { label: 'gives', value: '5', tone: 'orange' },
              { label: 'words left', value: '3', tone: 'green' },
            ],
            say: { text: '8 words → 3 words with one try', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'round-2',
      label: 'Rounds 2 and 3',
      title: 'Try 2: rocket. Try 3: packet',
      tone: 'purple',
      body: [
        'Three words left, so score them again. [[purple|rocket]] splits them into three piles of 1: whatever the robot says, we’ll know the password.',
        'locket also makes three piles of 1. On a tie the code keeps the first word it scored: rocket. packet would leave a pile of 2 (rocket and locket both match it in 4 spots).',
      ],
      note: 'Smallest worst pile wins. On a tie, the earlier word stays.',
      scene: {
        kind: 'grid',
        headline: 'Three words left',
        colLabels: [...SPOTS, 'm'],
        cells: rows(LEFT, []),
        frames: [
          {
            hint: 'Option rocket: m = 6, 5, 4. Three piles of 1 word each. Worst pile: 1.',
            values: rows(LEFT, [6, 5, 4]),
            fresh: true,
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'rocket', tone: 'purple' },
              { label: 'worst pile', value: '1 word', tone: 'green' },
            ],
          },
          {
            hint: 'Option locket: m = 5, 6, 4. Also three piles of 1: a tie! rocket came first, so it stays.',
            values: rows(LEFT, [5, 6, 4]),
            fresh: true,
            marks: [
              { r: 1, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 2, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'locket', tone: 'purple' },
              { label: 'worst pile', value: '1 word (a tie)', tone: 'green' },
              { label: 'best so far', value: 'rocket', tone: 'green' },
            ],
          },
          {
            hint: 'Option packet: m = 4, 4, 6. rocket and locket share pile 4. Worst pile: 2.',
            values: rows(LEFT, [4, 4, 6]),
            fresh: true,
            marks: [
              { r: 2, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 1, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'packet', tone: 'purple' },
              { label: 'worst pile', value: '2 words', tone: 'red' },
            ],
          },
          {
            hint: 'guess(rocket): the robot says 4. Only packet has m = 4 with rocket. Cross out the rest.',
            values: rows(LEFT, [6, 5, 4]),
            fresh: true,
            marks: [
              { r: 0, c: 0, r2: 1, c2: 6, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'guess(rocket)', tone: 'purple' },
              { label: 'gives', value: '4', tone: 'orange' },
              { label: 'words left', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'guess(packet): the robot says 6. All six letters in the right spot. The door opens!',
            values: rows(LEFT, [_, _, 6]),
            fresh: true,
            marks: [
              { r: 0, c: 0, r2: 1, c2: 6, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 6, tone: 'green', style: 'done' },
            ],
            board: [
              { label: 'call', value: 'guess(packet)', tone: 'purple' },
              { label: 'gives', value: '6', tone: 'green' },
              { label: 'tries', value: '3 of 10', tone: 'green' },
            ],
            say: { text: 'the door swings open on try 3', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'Three tries, door open',
      tone: 'pink',
      body: [
        'The plan pressed guess three times: pocket (5), rocket (4), packet (6). The third try matched all six letters.',
        'You peeked, so you can see which letters matched the password. The robot never showed them, only the numbers.',
      ],
      note: 'Each try was picked so that whatever the robot said, as few words as possible were left.',
      scene: {
        kind: 'grid',
        headline: 'Our three guesses',
        rowLabels: ['1st', '2nd', '3rd'],
        colLabels: [...SPOTS, 'm'],
        cells: rows(['pocket', 'rocket', 'packet'], [5, 4, 6]),
        frames: [
          {
            hint: 'Green letters match packet in the same spot. Count them: 5, then 4, then 6.',
            marks: [
              { r: 0, c: 0, tone: 'green', style: 'fill' },
              { r: 0, c: 2, c2: 5, tone: 'green', style: 'fill' },
              { r: 1, c: 2, c2: 5, tone: 'green', style: 'fill' },
              { r: 2, c: 0, c2: 5, tone: 'green', style: 'fill' },
              { r: 2, c: 6, tone: 'green', style: 'ring' },
            ],
            board: [
              { label: 'password', value: 'packet', tone: 'green' },
              { label: 'tries', value: '3 of 10', tone: 'green' },
            ],
          },
        ],
      },
    },
    ...stepsPart2,
  ],
};

export default spec;
