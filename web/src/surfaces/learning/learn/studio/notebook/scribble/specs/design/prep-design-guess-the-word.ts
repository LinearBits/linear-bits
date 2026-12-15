import type { ScribbleSpec, SpecCell } from '../../spec/scribbleSpec';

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
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'cands is the list of words that could still be the password. groups are the piles. Each coloured line is something you already drew.',
      ],
      note: 'FakeMaster is a pretend robot, so the plan can be tested without a real door.',
      scene: {
        kind: 'code',
        code: 'type Master interface {\n\tGuess(word string) int\n}\n\ntype FakeMaster struct {\n\tsecret string\n\tcalls  int\n}\n\nfunc (fm *FakeMaster) Guess(word string) int {\n\tfm.calls++\n\tc := 0\n\tfor i := range word {\n\t\tif word[i] == fm.secret[i] {\n\t\t\tc++\n\t\t}\n\t}\n\treturn c\n}\n\nfunc findSecretWord(words []string, master Master) {\n\tmatch := func(a, b string) int {\n\t\tc := 0\n\t\tfor i := range a {\n\t\t\tif a[i] == b[i] {\n\t\t\t\tc++\n\t\t\t}\n\t\t}\n\t\treturn c\n\t}\n\tcands := append([]string{}, words...)\n\tfor i := 0; i < 10 && len(cands) > 0; i++ {\n\t\tguess, fewest := cands[0], len(cands)+1\n\t\tfor _, option := range cands {\n\t\t\tgroups := make([]int, len(option)+1)\n\t\t\tlargest := 0\n\t\t\tfor _, w := range cands {\n\t\t\t\tg := match(option, w)\n\t\t\t\tgroups[g]++\n\t\t\t\tif groups[g] > largest {\n\t\t\t\t\tlargest = groups[g]\n\t\t\t\t}\n\t\t\t}\n\t\t\tif largest < fewest {\n\t\t\t\tguess, fewest = option, largest\n\t\t\t}\n\t\t}\n\t\tm := master.Guess(guess)\n\t\tif m == len(guess) {\n\t\t\treturn\n\t\t}\n\t\tvar next []string\n\t\tfor _, w := range cands {\n\t\t\tif w != guess && match(w, guess) == m {\n\t\t\t\tnext = append(next, w)\n\t\t\t}\n\t\t}\n\t\tcands = next\n\t}\n}\n',
        notes: [
          {
            match: 'type Master interface',
            note: 'the robot guard',
            tone: 'purple',
            role: 'setup',
            why: 'We can only talk to the password through this one button.',
          },
          {
            match: 'Guess(word string) int',
            note: 'its one button: how many match?',
            tone: 'purple',
            role: 'setup',
            why: 'The robot only tells a count of same-spot letters, never which ones.',
          },
          {
            match: 'type FakeMaster struct',
            note: 'a pretend robot for testing',
            tone: 'purple',
            role: 'setup',
            why: 'Lets us run the plan on packet and count its button presses.',
          },
          {
            match: 'fm.calls++',
            note: 'count the button press',
            tone: 'purple',
            role: 'update',
            why: 'The test checks we used at most 10 tries; we use 3.',
          },
          {
            match: 'c := 0',
            note: 'no matches yet',
            tone: 'green',
            role: 'setup',
            why: 'The robot counts letters in the same spot.',
          },
          {
            match: 'for i := range word {',
            note: 'spot by spot',
            tone: 'green',
            role: 'loop',
            why: 'All words are 6 letters, so we compare spots 1 to 6.',
          },
          {
            match: 'if word[i] == fm.secret[i] {',
            note: 'same letter in the same spot?',
            tone: 'green',
            role: 'compare',
            why: 'pocket vs packet: p, c, k, e, t match, o and a do not.',
          },
          {
            match: 'c++',
            note: 'one more match',
            tone: 'green',
            role: 'update',
            why: 'pocket vs packet ends at 5.',
          },
          {
            match: 'return c',
            note: 'the robot’s answer',
            tone: 'green',
            role: 'result',
            why: 'This number is the only clue we get.',
          },
          {
            match: 'match := func(a, b string) int {',
            note: 'count the matches of two words',
            tone: 'green',
            role: 'setup',
            why: 'Our own copy of the robot’s rule, to imagine its answers without pressing.',
          },
          {
            match: 'c := 0',
            note: 'no matches yet',
            tone: 'green',
            role: 'setup',
            why: 'Same counting as the robot.',
          },
          {
            match: 'for i := range a {',
            note: 'spot by spot',
            tone: 'green',
            role: 'loop',
            why: 'Compares the two words letter by letter.',
          },
          {
            match: 'if a[i] == b[i] {',
            note: 'same letter, same spot?',
            tone: 'green',
            role: 'compare',
            why: 'Only same-spot letters count, exactly like the robot.',
          },
          {
            match: 'c++',
            note: 'one more match',
            tone: 'green',
            role: 'update',
            why: 'Adds up the matching spots.',
          },
          {
            match: 'return c',
            note: 'how alike the two words are',
            tone: 'green',
            role: 'result',
            why: 'If a were the password, the robot would say this for b.',
          },
          {
            match: 'cands := append([]string{}, words...)',
            note: 'every word could be the password',
            tone: 'teal',
            role: 'setup',
            why: 'A copy, so crossing words out never changes the caller’s list.',
          },
          {
            match: 'for i := 0; i < 10 && len(cands) > 0; i++ {',
            note: 'at most 10 tries',
            tone: 'orange',
            role: 'loop',
            why: 'The robot only allows 10 guesses.',
          },
          {
            match: 'guess, fewest := cands[0], len(cands)+1',
            note: 'best guess so far, worst pile so far',
            tone: 'green',
            role: 'setup',
            why: 'fewest starts too big, so the first option always takes the lead.',
          },
          {
            match: 'for _, option := range cands {',
            note: 'imagine guessing each word',
            tone: 'purple',
            role: 'loop',
            why: 'We pick the guess whose worst answer leaves the fewest words.',
          },
          {
            match: 'groups := make([]int, len(option)+1)',
            note: 'piles for robot answers 0 to 6',
            tone: 'orange',
            role: 'setup',
            why: 'Each possible answer is one pile of words still possible after it.',
          },
          {
            match: 'largest := 0',
            note: 'biggest pile so far',
            tone: 'orange',
            role: 'setup',
            why: 'The worst case is the biggest pile.',
          },
          {
            match: 'for _, w := range cands {',
            note: 'each word that could be the password',
            tone: 'orange',
            role: 'loop',
            why: 'Where would each word land if we guessed option?',
          },
          {
            match: 'g := match(option, w)',
            note: 'what the robot would say',
            tone: 'green',
            role: 'lookup',
            why: 'If w were the password, guessing option would give g.',
          },
          {
            match: 'groups[g]++',
            note: 'drop word w on pile g',
            tone: 'orange',
            role: 'update',
            why: 'For pocket: 3 words on pile 5, 3 on pile 4, 1 on pile 3, and pocket itself on 6.',
          },
          {
            match: 'if groups[g] > largest {',
            note: 'is this pile the biggest?',
            tone: 'orange',
            role: 'compare',
            why: 'We track the worst pile while filling them.',
          },
          {
            match: 'largest = groups[g]',
            note: 'remember the biggest pile',
            tone: 'orange',
            role: 'update',
            why: 'bucket gives a pile of 7 — a bad guess.',
          },
          {
            match: 'if largest < fewest {',
            note: 'smaller worst pile wins (ties: keep first)',
            tone: 'green',
            role: 'compare',
            why: 'Strict < keeps the first of a tie, so rocket beats locket in round 2.',
          },
          {
            match: 'guess, fewest = option, largest',
            note: 'the new best guess',
            tone: 'green',
            role: 'update',
            why: 'Round 1 settles on pocket, worst pile 3.',
          },
          {
            match: 'm := master.Guess(guess)',
            note: 'press the robot’s button',
            tone: 'purple',
            role: 'lookup',
            why: 'One real try: pocket gets 5.',
          },
          {
            match: 'if m == len(guess) {',
            note: 'all 6 match: the door opens!',
            tone: 'green',
            role: 'guard',
            why: 'packet on try 3 gets 6, so we stop.',
          },
          {
            match: 'return',
            note: 'found it — stop guessing',
            tone: 'green',
            role: 'result',
            why: 'No need to use more tries.',
          },
          {
            match: 'var next []string',
            note: 'words still possible',
            tone: 'orange',
            role: 'setup',
            why: 'Built fresh from the robot’s answer.',
          },
          {
            match: 'for _, w := range cands {',
            note: 'check every word left',
            tone: 'orange',
            role: 'loop',
            why: 'Each word must agree with what the robot said.',
          },
          {
            match: 'if w != guess && match(w, guess) == m {',
            note: 'keep only words in the robot’s pile',
            tone: 'orange',
            role: 'compare',
            why: 'The password must match pocket in exactly 5 spots, like rocket, locket, packet.',
          },
          {
            match: 'next = append(next, w)',
            note: 'this one could still be it',
            tone: 'orange',
            role: 'push',
            why: 'It survives to the next round.',
          },
          {
            match: 'cands = next',
            note: 'everything else is crossed out',
            tone: 'orange',
            role: 'update',
            why: '8 words shrink to 3, then to 1.',
          },
        ],
        cost: {
          time: '≤ 10 tries × n options × n words × 6 letters → O(n²)',
          space: 'the words that are still possible → O(n)',
        },
      },
    },
  ],
};

export default spec;
