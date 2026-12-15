import type { ScribbleSpec, SpecCell } from '../../../spec/scribbleSpec';

/*
 * Example (same as the reference): words rocket pocket locket jacket packet
 * ticket bucket basket, secret packet.
 * Fewest expected survivors, from the Go run (weight = sum of pile sizes squared):
 *   Round 1: rocket 22, pocket 20, locket 22, jacket 38, packet 30, ticket 38,
 *            bucket 50, basket 26 → guess pocket (piles 1 3 3 1) → 5 → rocket locket packet.
 *   Round 2: rocket 3, locket 3, packet 5 → guess rocket (first of the tie) → 4 → packet.
 *   Round 3: packet 1 → guess packet → 6. Three calls — the same guesses as the main way.
 * Matches vs pocket: 5 6 5 4 5 4 4 3. vs bucket: 4 4 4 4 4 4 6 4.
 */

const _ = '';
const WORDS = ['rocket', 'pocket', 'locket', 'jacket', 'packet', 'ticket', 'bucket', 'basket'];
const SPOTS = ['1', '2', '3', '4', '5', '6'];

/** One grid row per word: its six letters, then the m (matches) and wt (weight) boxes. */
const rows = (words: string[], m: SpecCell[], wt: SpecCell[] = []): SpecCell[][] =>
  words.map((word, r) => [...word.split(''), m[r] ?? _, wt[r] ?? _]);

const LEFT = ['rocket', 'locket', 'packet'];

const spec: ScribbleSpec = {
  itemId: 'prep-design-guess-the-word',
  solution: {
    approachId: 'expected-survivors-guessing',
    label: 'Fewest expected survivors (average-case pick)',
    file: 'variants/expected-survivors-guessing.go',
  },
  title: 'Guess the Word by the best average',
  kicker: 'Weigh every possible guess by how many words it leaves on average',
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
        footer: 'This time: guess the word that leaves fewest, on average.',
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
      note: 'We call this number the **matches**. In the code it’s the score the robot gives back.',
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
      id: 'another-way',
      label: 'Another way',
      title: 'The worst pile, or the average?',
      tone: 'pink',
      body: [
        'Both ways imagine a guess and sort the words into **piles** by their matches with it. The robot’s answer will name one pile. The main way judges a guess by its [[red|biggest pile]]: the unlucky case.',
        'This way judges it by how many words are left [[green|on average]], as if the password could be any word. Here both pick the same guesses. On a nasty list the average pick can be unlucky and need more tries.',
      ],
      note: 'The main way promises the smallest worst case. This one bets on the usual case.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to judge one guess',
        cards: [
          {
            title: 'Smallest worst',
            lines: ['sort the words into piles', 'judge by the biggest pile', 'the main way'],
            tone: 'blue',
            icon: 'box',
          },
          {
            title: 'Best average',
            lines: [
              'sort the words into piles',
              'weight = sizes squared, added',
              'lightest weight wins',
            ],
            tone: 'green',
            icon: 'scale',
            wins: true,
          },
        ],
        footer: 'For pocket: biggest pile 3, 2.5 words left on average.',
      },
    },
    {
      id: 'key-idea',
      label: 'Weigh the piles',
      title: 'Why square each pile?',
      tone: 'orange',
      body: [
        'Imagine guessing pocket. Its piles hold 1, 3, 3 and 1 words. A pile of 3 is what the robot points to for **3** possible passwords, and each time it leaves **3** words: so it adds [[orange|3 × 3 = 9]].',
        'Add every pile’s size × size and you get the guess’s **weight**. Weight ÷ 8 words = how many words are left on average. Lighter is better.',
      ],
      note: 'The m = 6 pile is pocket itself: if pocket were the password, the door would open with 1 word left.',
      scene: {
        kind: 'array',
        headline: 'The piles of one guess, weighed',
        showIndex: false,
        rows: [
          { label: 'pile m', values: [3, 4, 5, 6] },
          { label: 'words', values: [1, 3, 3, 1] },
          { label: 'squared', values: [_, _, _, _] },
        ],
        frames: [
          {
            hint: 'Option pocket: basket has m = 3, jacket ticket bucket m = 4, rocket locket packet m = 5.',
            marks: [{ row: 1, from: 0, to: 3, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'option', value: 'pocket', tone: 'purple' },
              { label: 'words', value: '1 + 3 + 3 + 1 = 8' },
            ],
          },
          {
            hint: 'Square each pile: 1 × 1, 3 × 3, 3 × 3, 1 × 1. Big piles count much more.',
            values: [
              [3, 4, 5, 6],
              [1, 3, 3, 1],
              [1, 9, 9, 1],
            ],
            marks: [{ row: 2, from: 1, to: 2, tone: 'orange', style: 'ring' }],
            links: [
              { from: [1, 1], to: [2, 1], tone: 'orange', label: '3 × 3' },
              { from: [1, 2], to: [2, 2], tone: 'orange', label: '3 × 3' },
            ],
            board: [{ label: 'option', value: 'pocket', tone: 'purple' }],
          },
          {
            hint: 'Add them: 1 + 9 + 9 + 1 = 20. Shared by 8 passwords, that is 2.5 words left on average.',
            marks: [{ row: 2, from: 0, to: 3, tone: 'green', style: 'bracket' }],
            board: [
              { label: 'option', value: 'pocket', tone: 'purple' },
              { label: 'weight', value: '20', tone: 'green' },
              { label: 'average', value: '20 ÷ 8 = 2.5 words', tone: 'green' },
            ],
          },
          {
            hint: 'Option bucket: one pile of 7, plus bucket itself. 7 × 7 + 1 × 1 = 50. Much heavier!',
            values: [
              [4, 6, _, _],
              [7, 1, _, _],
              [49, 1, _, _],
            ],
            fresh: true,
            marks: [{ row: 2, from: 0, tone: 'red', style: 'ring' }],
            board: [
              { label: 'option', value: 'bucket', tone: 'purple' },
              { label: 'weight', value: '50', tone: 'red' },
              { label: 'average', value: '50 ÷ 8 ≈ 6 words', tone: 'red' },
            ],
            say: { text: 'lightest weight = fewest words left on average', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'round-1',
      label: 'Round 1',
      title: 'Try 1: weigh all eight, guess pocket',
      tone: 'green',
      body: [
        'The **m** column holds each word’s matches with the option we are weighing; same number = same pile. The **wt** column collects each option’s weight.',
        'The plan weighs all 8 words, keeps the lightest, and presses guess.',
      ],
      note: 'One try took us from 8 words down to 3.',
      scene: {
        kind: 'grid',
        headline: 'Eight words, any could be the password',
        colLabels: [...SPOTS, 'm', 'wt'],
        cells: rows(WORDS, []),
        frames: [
          {
            hint: 'Option bucket: every other word has m = 4. Piles of 7 and 1: weight 49 + 1 = 50.',
            values: rows(WORDS, [4, 4, 4, 4, 4, 4, 6, 4], [_, _, _, _, _, _, 50, _]),
            fresh: true,
            marks: [
              { r: 6, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 5, tone: 'red', style: 'fill' },
              { r: 7, c: 6, tone: 'red', style: 'fill' },
              { r: 6, c: 7, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'bucket', tone: 'purple' },
              { label: 'piles', value: '7 and 1', tone: 'red' },
              { label: 'weight', value: '49 + 1 = 50', tone: 'red' },
            ],
          },
          {
            hint: 'Option pocket: piles m = 3 (1 word), m = 4 (3), m = 5 (3), m = 6 (pocket). Weight 20.',
            values: rows(WORDS, [5, 6, 5, 4, 5, 4, 4, 3], [_, 20, _, _, _, _, 50, _]),
            fresh: true,
            marks: [
              { r: 1, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, tone: 'orange', style: 'fill' },
              { r: 2, c: 6, tone: 'orange', style: 'fill' },
              { r: 4, c: 6, tone: 'orange', style: 'fill' },
              { r: 3, c: 6, tone: 'blue', style: 'fill' },
              { r: 5, c: 6, r2: 6, tone: 'blue', style: 'fill' },
              { r: 7, c: 6, tone: 'teal', style: 'fill' },
              { r: 1, c: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'pocket', tone: 'purple' },
              { label: 'piles', value: '1, 3, 3, 1', tone: 'orange' },
              { label: 'weight', value: '1 + 9 + 9 + 1 = 20', tone: 'green' },
            ],
          },
          {
            hint: 'Weigh all 8 the same way. pocket is the lightest, 20. Next come rocket and locket, 22.',
            values: rows(WORDS, [5, 6, 5, 4, 5, 4, 4, 3], [22, 20, 22, 38, 30, 38, 50, 26]),
            fresh: true,
            marks: [
              { r: 0, c: 7, r2: 7, tone: 'faint', style: 'fill' },
              { r: 1, c: 7, tone: 'green', style: 'ring' },
              { r: 1, c: 0, c2: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'lightest', value: 'pocket, 20', tone: 'green' },
              { label: 'heaviest', value: 'bucket, 50', tone: 'red' },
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
            hint: 'Keep only words with m = 5 (pocket itself has m = 6). Left: rocket, locket, packet.',
            marks: [
              { r: 1, c: 0, c2: 7, tone: 'faint', style: 'cross' },
              { r: 3, c: 0, c2: 7, tone: 'faint', style: 'cross' },
              { r: 5, c: 0, r2: 7, c2: 7, tone: 'faint', style: 'cross' },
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
        'Three words left, so weigh them again. [[purple|rocket]] splits them into three piles of 1: weight 1 + 1 + 1 = 3. locket ties at 3, and packet weighs 2 × 2 + 1 = 5.',
        'On a tie the code keeps the word it weighed first, rocket, because only a **lighter** weight replaces the best so far.',
      ],
      note: 'With one word left its weight is 1 × 1 = 1, and the plan simply guesses it.',
      scene: {
        kind: 'grid',
        headline: 'Three words left',
        colLabels: [...SPOTS, 'm', 'wt'],
        cells: rows(LEFT, []),
        frames: [
          {
            hint: 'Option rocket: m = 6, 5, 4. Three piles of 1 word each: weight 1 + 1 + 1 = 3.',
            values: rows(LEFT, [6, 5, 4], [3]),
            fresh: true,
            marks: [
              { r: 0, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 2, tone: 'green', style: 'fill' },
              { r: 0, c: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'rocket', tone: 'purple' },
              { label: 'weight', value: '1 + 1 + 1 = 3', tone: 'green' },
            ],
          },
          {
            hint: 'Option locket: m = 5, 6, 4. Also weight 3: a tie! Not lighter, so rocket stays best.',
            values: rows(LEFT, [5, 6, 4], [3, 3]),
            fresh: true,
            marks: [
              { r: 1, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 2, tone: 'green', style: 'fill' },
              { r: 1, c: 7, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'locket', tone: 'purple' },
              { label: 'weight', value: '3 (a tie)', tone: 'green' },
              { label: 'best so far', value: 'rocket', tone: 'green' },
            ],
          },
          {
            hint: 'Option packet: m = 4, 4, 6. rocket and locket share pile 4: weight 2 × 2 + 1 = 5.',
            values: rows(LEFT, [4, 4, 6], [3, 3, 5]),
            fresh: true,
            marks: [
              { r: 2, c: 0, c2: 5, tone: 'purple', style: 'ring' },
              { r: 0, c: 6, r2: 1, tone: 'red', style: 'fill' },
              { r: 2, c: 7, tone: 'red', style: 'fill' },
            ],
            board: [
              { label: 'option', value: 'packet', tone: 'purple' },
              { label: 'weight', value: '2 × 2 + 1 = 5', tone: 'red' },
            ],
          },
          {
            hint: 'guess(rocket): the robot says 4. Only packet has m = 4 with rocket. Cross out the rest.',
            values: rows(LEFT, [6, 5, 4], [3, 3, 5]),
            fresh: true,
            marks: [
              { r: 0, c: 0, r2: 1, c2: 7, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 6, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'call', value: 'guess(rocket)', tone: 'purple' },
              { label: 'gives', value: '4', tone: 'orange' },
              { label: 'words left', value: '1', tone: 'green' },
            ],
          },
          {
            hint: 'Only packet is left (weight 1). guess(packet): the robot says 6. The door opens!',
            values: rows(LEFT, [_, _, 6], [_, _, 1]),
            fresh: true,
            marks: [
              { r: 0, c: 0, r2: 1, c2: 7, tone: 'faint', style: 'cross' },
              { r: 2, c: 0, c2: 7, tone: 'green', style: 'done' },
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
        'On this list the best-average plan and the smallest-worst plan pick exactly the same words. They only part ways when a guess is good on average but bad in its unlucky case.',
      ],
      note: 'Each try was the guess that left the fewest words on average.',
      scene: {
        kind: 'grid',
        headline: 'Our three guesses',
        rowLabels: ['1st', '2nd', '3rd'],
        colLabels: [...SPOTS, 'm'],
        cells: [
          ['p', 'o', 'c', 'k', 'e', 't', 5],
          ['r', 'o', 'c', 'k', 'e', 't', 4],
          ['p', 'a', 'c', 'k', 'e', 't', 6],
        ],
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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'candidates is the list of words that could still be the password. groups are the piles, and weight adds up each pile’s size × size. score is the robot’s answer, our m.',
      ],
      note: 'fewest starts at N × N + 1, heavier than any guess can weigh, so the first option always takes the lead.',
      scene: {
        kind: 'code',
        code: 'type Master interface {\n\tGuess(word string) int\n}\n\ntype FakeMaster struct {\n\tsecret string\n\tcalls  int\n}\n\nfunc (m *FakeMaster) Guess(word string) int {\n\tm.calls++\n\treturn matchingPositions(word, m.secret)\n}\n\nfunc matchingPositions(first string, second string) int {\n\tcount := 0\n\tfor index := range first {\n\t\tif first[index] == second[index] {\n\t\t\tcount++\n\t\t}\n\t}\n\treturn count\n}\n\n// findSecretWord guesses the candidate whose match-count groups have the\n// smallest sum of squared sizes: the fewest survivors on average when the\n// secret could be any remaining candidate.\nfunc findSecretWord(words []string, master Master) {\n\tcandidates := append([]string(nil), words...)\n\tfor turn := 0; turn < 10 && len(candidates) > 0; turn++ {\n\t\tguess, fewest := candidates[0], len(candidates)*len(candidates)+1\n\t\tfor _, option := range candidates {\n\t\t\tgroups := make([]int, len(option)+1)\n\t\t\tfor _, candidate := range candidates {\n\t\t\t\tgroups[matchingPositions(option, candidate)]++\n\t\t\t}\n\t\t\tweight := 0\n\t\t\tfor _, size := range groups {\n\t\t\t\tweight += size * size\n\t\t\t}\n\t\t\tif weight < fewest {\n\t\t\t\tguess, fewest = option, weight\n\t\t\t}\n\t\t}\n\t\tscore := master.Guess(guess)\n\t\tif score == len(guess) {\n\t\t\treturn\n\t\t}\n\t\tnext := make([]string, 0)\n\t\tfor _, candidate := range candidates {\n\t\t\tif matchingPositions(candidate, guess) == score {\n\t\t\t\tnext = append(next, candidate)\n\t\t\t}\n\t\t}\n\t\tcandidates = next\n\t}\n}\n',
        notes: [
          {
            match: 'type Master interface {',
            note: 'the robot guard',
            tone: 'purple',
            role: 'setup',
            why: 'The plan only sees the robot through its one button, so any robot — real or pretend — can be plugged in.',
          },
          {
            match: 'Guess(word string) int',
            note: 'its one button: guess(word)',
            tone: 'purple',
            role: 'setup',
            why: 'The robot only ever answers a match count, never which spots were right.',
          },
          {
            match: 'type FakeMaster struct {',
            note: 'a pretend robot for testing',
            tone: 'purple',
            role: 'setup',
            why: 'A pretend robot that knows the password lets the plan be tested without the real door.',
          },
          {
            match: 'm.calls++',
            note: 'count the button presses',
            tone: 'purple',
            role: 'update',
            why: 'The test can check the plan stayed within 10 tries.',
          },
          {
            match: 'return matchingPositions(word, m.secret)',
            note: 'answer: matches with the password',
            tone: 'purple',
            role: 'result',
            why: 'The pretend robot counts exactly like the real one, spot by spot.',
          },
          {
            match: 'count := 0',
            note: 'matches so far',
            tone: 'green',
            role: 'setup',
            why: 'Each spot with the same letter adds one.',
          },
          {
            match: 'for index := range first {',
            note: 'compare spot by spot',
            tone: 'green',
            role: 'loop',
            why: 'All words are the same length, so one walk covers both.',
          },
          {
            match: 'if first[index] == second[index] {',
            note: 'same letter in the same spot?',
            tone: 'green',
            role: 'compare',
            why: 'pocket against packet: p = p but o ≠ a — only same-spot letters count.',
          },
          {
            match: 'count++',
            note: 'one more match',
            tone: 'green',
            role: 'update',
            why: 'After all spots, pocket vs packet gives 5.',
          },
          {
            match: 'return count',
            note: 'how many spots match',
            tone: 'green',
            role: 'result',
            why: "This number is both the robot's answer and how the plan sorts words into piles.",
          },
          {
            match: 'candidates := append([]string(nil), words...)',
            note: 'every word could be the password',
            tone: 'teal',
            role: 'setup',
            why: "A copy is crossed down after each answer without touching the caller's list.",
          },
          {
            match: 'for turn := 0; turn < 10 && len(candidates) > 0; turn++ {',
            note: 'at most 10 tries',
            tone: 'orange',
            role: 'loop',
            why: 'The robot allows 10 presses, so the plan never presses an 11th.',
          },
          {
            match: 'guess, fewest := candidates[0], len(candidates)*len(candidates)+1',
            note: 'start heavier than any weight',
            tone: 'red',
            role: 'setup',
            why: 'No pile set can weigh more than n × n, so the first option weighed always becomes the best so far.',
          },
          {
            match: 'for _, option := range candidates {',
            note: 'imagine guessing each word',
            tone: 'purple',
            role: 'loop',
            why: 'Every remaining word is weighed as a possible guess before one is pressed.',
          },
          {
            match: 'groups := make([]int, len(option)+1)',
            note: 'piles for robot answers 0 to 6',
            tone: 'orange',
            role: 'setup',
            why: 'A 6-letter word can match 0 to 6 spots, so 7 piles cover every answer.',
          },
          {
            match: 'for _, candidate := range candidates {',
            note: 'each word that could be the password',
            tone: 'orange',
            role: 'loop',
            why: 'Each possible password would make the robot give one answer, putting it in one pile.',
          },
          {
            match: 'groups[matchingPositions(option, candidate)]++',
            note: 'drop each word on its pile',
            tone: 'orange',
            role: 'update',
            why: "Words in the same pile can't be told apart if the robot gives that answer.",
          },
          {
            match: 'weight := 0',
            note: "this guess's weight",
            tone: 'orange',
            role: 'setup',
            why: 'The weight adds up how many words each answer would leave, over every possible password.',
          },
          {
            match: 'for _, size := range groups {',
            note: 'read every pile',
            tone: 'orange',
            role: 'loop',
            why: 'Each pile counts toward the average, not just the biggest one like the main way.',
          },
          {
            match: 'weight += size * size',
            note: 'each pile adds size × size',
            tone: 'orange',
            role: 'update',
            why: 'A pile of 3 is hit by 3 passwords and leaves 3 words each time: 3 × 3 = 9.',
          },
          {
            match: 'if weight < fewest {',
            note: 'lighter wins (ties: keep the first)',
            tone: 'green',
            role: 'compare',
            why: 'A lighter weight means fewer words left on average; only strictly lighter replaces, so rocket beats locket.',
          },
          {
            match: 'guess, fewest = option, weight',
            note: 'new best guess',
            tone: 'green',
            role: 'update',
            why: 'Remember the lightest word and its weight.',
          },
          {
            match: 'score := master.Guess(guess)',
            note: 'press the button: m matches',
            tone: 'purple',
            role: 'lookup',
            why: "The robot's answer names which pile holds the password.",
          },
          {
            match: 'if score == len(guess) {',
            note: 'all 6 match: the door opens!',
            tone: 'green',
            role: 'guard',
            why: 'Every letter in the right spot means this guess was the password — packet on try 3.',
          },
          {
            match: 'return',
            note: 'done: stop pressing',
            tone: 'green',
            role: 'result',
            why: 'Nothing more to find once the door opens.',
          },
          {
            match: 'next := make([]string, 0)',
            note: 'the words still possible',
            tone: 'orange',
            role: 'setup',
            why: "Only words in the robot's pile can still be the password.",
          },
          {
            match: 'for _, candidate := range candidates {',
            note: 'check every remaining word',
            tone: 'orange',
            role: 'loop',
            why: 'Each word is tested against the answer just heard.',
          },
          {
            match: 'if matchingPositions(candidate, guess) == score {',
            note: "keep only words in the robot's pile",
            tone: 'orange',
            role: 'compare',
            why: "A word that would have made the robot say a different number can't be the password.",
          },
          {
            match: 'next = append(next, candidate)',
            note: 'it survives',
            tone: 'orange',
            role: 'push',
            why: 'After pocket said 5, only 3 words survived.',
          },
          {
            match: 'candidates = next',
            note: 'everything else is crossed out',
            tone: 'orange',
            role: 'update',
            why: 'The next try weighs only the survivors.',
          },
        ],
        cost: {
          time: '≤ 10 tries × N options × N words × L letters: O(10·N²·L)',
          space: 'the words still possible + 7 piles → O(N + L)',
        },
      },
    },
  ],
};

export default spec;
