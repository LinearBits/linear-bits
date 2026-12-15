import type { ArrayScene, ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: coins [1, 3, 4], amount 6 → 2 coins (3 + 3), the reference example.
 * Instrumented trace of btCoinChange (f = fewest coins for what is left):
 *   f(6) → f(5) → f(4) → f(3) → f(2) → f(1) → f(0) = 0   (the 1-coin first, each time)
 *   f(1) = 1 (only the 1-coin fits)          memo {1:1}
 *   f(2) = f(1) + 1 = 2                      memo {1:1 2:2}
 *   f(3): 1-coin 2 + 1 = 3, 3-coin f(0) + 1 = 1 → 1
 *   f(4): 1-coin f(3)+1 = 2, 3-coin memo f(1)+1 = 2, 4-coin f(0)+1 = 1 → 1
 *   f(5): 1-coin f(4)+1 = 2, 3-coin memo f(2)+1 = 3, 4-coin memo f(1)+1 = 2 → 2
 *   f(6): 1-coin f(5)+1 = 3, 3-coin memo f(3)+1 = 2, 4-coin memo f(2)+1 = 3 → 2
 * Five notebook reads in all. Side case: coins [2], amount 3 → f(3) asks f(1);
 * f(1) = ∞ (2 is too big), f(3) = ∞ → −1. Box 2 is never asked.
 */

const inf = '∞';
const e = '';

const notebook = (values: (number | string)[]): Omit<ArrayScene, 'frames' | 'headline'> => ({
  kind: 'array',
  rows: [{ label: 'notebook', values }],
});

const spec: ScribbleSpec = {
  itemId: 'imp-59-coin-change',
  solution: {
    approachId: 'top-down-memoization',
    label: 'Top-down memoization',
    file: 'variants/top-down-dp.go',
  },
  title: 'Coin Change by asking and remembering',
  kicker: 'Start at the fare of 6, ask about smaller fares, and write every answer down',
  steps: [
    {
      id: 'story',
      label: 'The bus fare',
      title: 'Pay the fare with fewest coins',
      tone: 'teal',
      body: [
        'In Coinland the coins are worth [[teal|1, 3 and 4]], and you can use as many of each as you like.',
        'The bus costs exactly [[orange|6]] and the driver gives no change. Your pocket is tiny, so: what is the **fewest coins** that make exactly 6?',
      ],
      note: 'If no mix of coins makes the amount, the answer is −1.',
      scene: {
        kind: 'story',
        headline: 'Fewest coins that make exactly 6?',
        props: [
          { icon: 'coin', label: 'Coins', sub: 'worth 1, 3, 4', tone: 'teal' },
          { icon: 'ticket', label: 'Bus fare', sub: 'exactly 6', tone: 'orange', badge: '6' },
          { icon: 'backpack', label: 'Tiny pocket', sub: 'fewest coins', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'pay', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: start at 6 and ask about the smaller fares.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Fill up from 0, or ask down from 6?',
      tone: 'pink',
      body: [
        'The main way fills a chart from 0 up to 6, and each box looks one coin back.',
        'This way starts at the **top**. To pay 6, it [[pink|asks]] for the fewest coins for 5, 3 and 2 — and those ask about smaller fares in turn. Every answer goes in a [[green|notebook]], so no fare is worked out twice.',
      ],
      note: 'Same checks, same answer. The cost: a pile of questions waiting for answers, up to one per fare.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the fewest coins',
        cards: [
          {
            title: 'Fill the chart',
            lines: ['fares 1, 2, … up to 6', 'each looks one coin back', 'the main way'],
            value: 'O(A·C)',
            tone: 'blue',
            icon: 'chart',
          },
          {
            title: 'Ask, remember',
            lines: [
              'start at 6, ask smaller',
              'write each answer down',
              'asked again? just read it',
            ],
            value: 'O(A·C)',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'A = the fare, C = kinds of coin. We follow the asking.',
      },
    },
    {
      id: 'ask',
      label: 'Ask smaller',
      title: 'Pay one coin, ask about the rest',
      tone: 'orange',
      body: [
        'Put down one coin, and a smaller fare is left. Paying 6 with a [[blue|1]] leaves 5, with a [[orange|3]] leaves 3, with a [[purple|4]] leaves 2.',
        'So fewest(6) = 1 + the smallest of fewest(5), fewest(3) and fewest(2). Each of those is the same kind of question, just smaller.',
      ],
      note: 'The same small fare gets asked by many bigger ones. The notebook answers it once.',
      scene: {
        ...notebook([0, e, e, e, e, e, '?']),
        headline: 'To answer 6, ask 5, 3 and 2',
        frames: [
          {
            hint: 'Pay a 1, a 3 or a 4 first: 5, 3 or 2 is left to pay.',
            marks: [
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 0, tone: 'green', style: 'fill' },
            ],
            hops: [
              { from: 6, to: 5, tone: 'blue', label: '−1' },
              { from: 6, to: 3, tone: 'orange', label: '−3' },
              { from: 6, to: 2, tone: 'purple', label: '−4' },
            ],
            say: { text: 'fewest(6) = 1 + smallest of the three', tone: 'orange' },
          },
          {
            hint: 'Fare 2 will be asked by 3, by 5 and by 6. Work it out once, then just read it.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 2, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 3, to: 2, tone: 'pink' },
              { from: 5, to: 2, tone: 'pink' },
              { from: 6, to: 2, tone: 'pink' },
            ],
            board: [
              { label: 'asked by', value: '3, 5 and 6', tone: 'pink' },
              { label: 'worked out', value: 'once', tone: 'green' },
            ],
          },
        ],
      },
    },
    {
      id: 'dive',
      label: 'The dive',
      title: 'Questions pile up',
      tone: 'blue',
      body: [
        'The code asks f(6) first. f stands for **fewest**. The notebook is empty, so f(6) has to work. It tries the [[blue|1-coin]] first and asks f(5) — and then waits.',
        'f(5) does the same, and so on down. The [[yellow|stack]] holds every question still waiting for an answer.',
      ],
      note: 'Box 0 is a rule, not a notebook entry: nothing left to pay means 0 coins.',
      scene: {
        ...notebook([0, e, e, e, e, e, e]),
        headline: 'Every fare tries the 1-coin first',
        frames: [
          {
            hint: 'f(6) is asked. The notebook has no answer for 6 yet, so it gets to work.',
            pointers: [{ at: 6, label: 'ask', tone: 'pink' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            strip: { label: 'stack', items: ['f(6)'] },
          },
          {
            hint: 'The 1-coin first: 6 − 1 = 5 is left. f(6) waits while f(5) works.',
            pointers: [{ at: 5, label: 'ask', tone: 'pink' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [{ from: 6, to: 5, tone: 'blue', label: '−1' }],
            strip: { label: 'stack', items: ['f(6)', 'f(5)'] },
          },
          {
            hint: 'f(5), f(4), f(3) and f(2) each try the 1-coin first too. Down to f(1).',
            pointers: [{ at: 1, label: 'ask', tone: 'pink' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [
              { from: 5, to: 4, tone: 'blue' },
              { from: 4, to: 3, tone: 'blue' },
              { from: 3, to: 2, tone: 'blue' },
              { from: 2, to: 1, tone: 'blue' },
            ],
            strip: { label: 'stack', items: ['f(6)', 'f(5)', 'f(4)', 'f(3)', 'f(2)', 'f(1)'] },
            board: [{ label: 'waiting', value: '5 questions', tone: 'yellow' }],
          },
          {
            hint: 'f(1) pays a 1-coin: 0 is left. f(0) needs no work at all: 0 coins.',
            pointers: [{ at: 0, label: 'ask', tone: 'pink' }],
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 0, tone: 'green', style: 'ring' },
            ],
            hops: [{ from: 1, to: 0, tone: 'blue', label: '−1' }],
            strip: {
              label: 'stack',
              items: ['f(6)', 'f(5)', 'f(4)', 'f(3)', 'f(2)', 'f(1)', 'f(0)'],
            },
            say: { text: 'f(0) = 0: nothing left to pay', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'climb',
      label: 'Answers come back',
      title: 'Answers climb back up',
      tone: 'green',
      body: [
        'Now the answers flow back up the stack. Each waiting fare tries its **other** coins too, keeps the smallest count, and [[green|writes it in the notebook]] before it hands the answer up.',
      ],
      note: 'Once its box is written, a fare hands its answer up and leaves the stack.',
      scene: {
        ...notebook([0, e, e, e, e, e, e]),
        headline: 'Each fare writes its box, then answers',
        frames: [
          {
            hint: 'f(1): the 1-coin gives f(0) + 1 = 1. 3 and 4 are too big. Write 1.',
            values: [[0, 1, e, e, e, e, e]],
            pointers: [{ at: 1, label: 'write', tone: 'green' }],
            marks: [{ from: 1, tone: 'green', style: 'fill' }],
            hops: [{ from: 0, to: 1, tone: 'blue', label: '+1' }],
            strip: { label: 'stack', items: ['f(6)', 'f(5)', 'f(4)', 'f(3)', 'f(2)', 'f(1)'] },
            board: [
              { label: 'coin 1', value: '0 + 1 = 1', tone: 'blue' },
              { label: 'coin 3, 4', value: 'too big' },
            ],
          },
          {
            hint: 'f(2): the 1-coin gives f(1) + 1 = 2. Nothing else fits. Write 2.',
            values: [[0, 1, 2, e, e, e, e]],
            pointers: [{ at: 2, label: 'write', tone: 'green' }],
            marks: [{ from: 2, tone: 'green', style: 'fill' }],
            hops: [{ from: 1, to: 2, tone: 'blue', label: '+1' }],
            strip: { label: 'stack', items: ['f(6)', 'f(5)', 'f(4)', 'f(3)', 'f(2)'] },
            board: [
              { label: 'coin 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'coin 3, 4', value: 'too big' },
            ],
          },
          {
            hint: 'f(3): the 1-coin gives 2 + 1 = 3, but the 3-coin asks f(0): 0 + 1 = 1. Write 1.',
            values: [[0, 1, 2, 1, e, e, e]],
            pointers: [{ at: 3, label: 'write', tone: 'green' }],
            marks: [{ from: 3, tone: 'green', style: 'fill' }],
            hops: [
              { from: 2, to: 3, tone: 'blue', label: '+1' },
              { from: 0, to: 3, tone: 'orange', label: '+3' },
            ],
            strip: { label: 'stack', items: ['f(6)', 'f(5)', 'f(4)', 'f(3)'] },
            board: [
              { label: 'coin 1', value: '2 + 1 = 3', tone: 'blue' },
              { label: 'coin 3', value: '0 + 1 = 1', tone: 'orange' },
              { label: 'coin 4', value: 'too big' },
            ],
          },
        ],
      },
    },
    {
      id: 'payoff',
      label: 'The notebook pays off',
      title: 'Asked again? Just read it',
      tone: 'purple',
      body: [
        'From fare 4 on, the other coins ask about fares that are [[purple|already in the notebook]]. Those answers are read in one look — no new questions, no new stack.',
        'That is the whole trick: without the notebook, f(2) alone would be worked out again and again.',
      ],
      note: 'Purple rings are notebook reads. There are five of them.',
      scene: {
        ...notebook([0, 1, 2, 1, e, e, e]),
        headline: 'Purple ring = read from the notebook',
        frames: [
          {
            hint: 'f(4): coin 1 → f(3) + 1 = 2. Coin 3 reads box 1: 1 + 1 = 2. Coin 4 → f(0) + 1 = 1.',
            values: [[0, 1, 2, 1, 1, e, e]],
            pointers: [{ at: 4, label: 'write', tone: 'green' }],
            marks: [
              { from: 4, tone: 'green', style: 'fill' },
              { from: 1, tone: 'purple', style: 'ring' },
            ],
            hops: [
              { from: 3, to: 4, tone: 'blue', label: '+1' },
              { from: 1, to: 4, tone: 'orange', label: '+3' },
              { from: 0, to: 4, tone: 'purple', label: '+4' },
            ],
            strip: { label: 'stack', items: ['f(6)', 'f(5)', 'f(4)'] },
            board: [
              { label: 'coin 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'coin 3', value: '1 + 1 = 2', tone: 'orange' },
              { label: 'coin 4', value: '0 + 1 = 1', tone: 'purple' },
            ],
          },
          {
            hint: 'f(5): coin 1 → f(4) + 1 = 2. Coin 3 reads box 2 → 3. Coin 4 reads box 1 → 2.',
            values: [[0, 1, 2, 1, 1, 2, e]],
            pointers: [{ at: 5, label: 'write', tone: 'green' }],
            marks: [
              { from: 5, tone: 'green', style: 'fill' },
              { from: 1, to: 2, tone: 'purple', style: 'ring' },
            ],
            hops: [
              { from: 4, to: 5, tone: 'blue', label: '+1' },
              { from: 2, to: 5, tone: 'orange', label: '+3' },
              { from: 1, to: 5, tone: 'purple', label: '+4' },
            ],
            strip: { label: 'stack', items: ['f(6)', 'f(5)'] },
            board: [
              { label: 'coin 1', value: '1 + 1 = 2', tone: 'blue' },
              { label: 'coin 3', value: '2 + 1 = 3', tone: 'orange' },
              { label: 'coin 4', value: '1 + 1 = 2', tone: 'purple' },
            ],
          },
          {
            hint: 'f(6): coin 1 → f(5) + 1 = 3. Coin 3 reads box 3 → 2. Coin 4 reads box 2 → 3. Keep 2!',
            values: [[0, 1, 2, 1, 1, 2, 2]],
            pointers: [{ at: 6, label: 'write', tone: 'green' }],
            marks: [
              { from: 6, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
              { from: 2, to: 3, tone: 'purple', style: 'ring' },
            ],
            hops: [
              { from: 5, to: 6, tone: 'blue', label: '+1' },
              { from: 3, to: 6, tone: 'orange', label: '+3' },
              { from: 2, to: 6, tone: 'purple', label: '+4' },
            ],
            strip: { label: 'stack', items: ['f(6)'] },
            board: [
              { label: 'coin 1', value: '2 + 1 = 3', tone: 'blue' },
              { label: 'coin 3', value: '1 + 1 = 2', tone: 'orange' },
              { label: 'coin 4', value: '2 + 1 = 3', tone: 'purple' },
            ],
            say: { text: 'The first question gets its answer: 2', tone: 'pink' },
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
        'The very first question, f(6), comes back with [[pink|2]]. Its best coin was a 3, which left fare 3 — and fare 3 was best paid with one more 3.',
        'So the 2 coins are **3 + 3**, the same answer the chart gives.',
      ],
      note: 'Answer: 2 coins (3 + 3). The code only keeps the counts; we followed the coins by hand.',
      scene: {
        ...notebook([0, 1, 2, 1, 1, 2, 2]),
        headline: 'Pay a 3, then another 3',
        frames: [
          {
            hint: '6 − 3 = 3, then 3 − 3 = 0. Nothing left to pay after two coins.',
            marks: [
              { from: 0, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 6, tone: 'pink', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            hops: [
              { from: 6, to: 3, tone: 'orange', label: '−3' },
              { from: 3, to: 0, tone: 'orange', label: '−3' },
            ],
            board: [
              { label: 'answer', value: '2 coins', tone: 'pink' },
              { label: 'coins', value: '3 + 3', tone: 'orange' },
            ],
          },
        ],
      },
    },
    {
      id: 'impossible',
      label: 'When it can’t be done',
      title: 'When no mix works',
      tone: 'red',
      body: [
        'Now only [[orange|2-coins]] exist and the fare is 3. f(3) pays a 2 and asks f(1). But a 2 is too big for 1, so f(1) finds nothing and writes [[red|∞]].',
        'Back in f(3), ∞ is no answer at all, so f(3) is ∞ too. Fare 2 is never even asked.',
      ],
      note: 'The code keeps ∞ as a huge number and checks for it before adding 1. ∞ at the top → −1.',
      scene: {
        ...notebook([0, e, e, e]),
        headline: 'Coins [2], fare 3',
        frames: [
          {
            hint: 'f(3) is asked. Only the 2-coin fits: 3 − 2 = 1 is left. Ask f(1).',
            pointers: [{ at: 1, label: 'ask', tone: 'pink' }],
            marks: [{ from: 0, tone: 'green', style: 'fill' }],
            hops: [{ from: 3, to: 1, tone: 'orange', label: '−2' }],
            strip: { label: 'stack', items: ['f(3)', 'f(1)'] },
          },
          {
            hint: 'f(1): the 2-coin is too big. No coin fits, so box 1 gets ∞.',
            values: [[0, inf, e, e]],
            pointers: [{ at: 1, label: 'write', tone: 'red' }],
            marks: [{ from: 1, tone: 'red', style: 'fill' }],
            strip: { label: 'stack', items: ['f(3)', 'f(1)'] },
            board: [{ label: 'coin 2', value: 'too big' }],
          },
          {
            hint: 'Back in f(3): f(1) is ∞, so the 2-coin found no way. Box 3 gets ∞ too.',
            values: [[0, inf, e, inf]],
            pointers: [{ at: 3, label: 'write', tone: 'red' }],
            marks: [
              { from: 1, tone: 'red', style: 'ring' },
              { from: 3, tone: 'red', style: 'fill' },
            ],
            strip: { label: 'stack', items: ['f(3)'] },
            board: [{ label: 'coin 2', value: 'f(1) is ∞', tone: 'red' }],
          },
          {
            hint: 'The first question came back ∞, so the code returns −1. Box 2 stayed blank.',
            marks: [
              { from: 3, tone: 'red', style: 'ring' },
              { from: 2, tone: 'faint', style: 'cross' },
            ],
            board: [{ label: 'answer', value: '−1', tone: 'red' }],
            say: { text: '∞ at the top → no mix works → −1', tone: 'red' },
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
        'The notebook is a map called memo. btCoinChange is one question: the fewest coins for a. It calls itself for the fare left after each coin, and the stack you drew is Go’s own call stack.',
      ],
      note: 'Every fare is worked out once and then only read. That is what “memoization” means.',
      scene: {
        kind: 'code',
        code: 'func coinChangeMemo(coins []int, amount int) int {\n\tconst inf = 1 << 30\n\tmemo := map[int]int{}\n\tans := btCoinChange(amount, coins, inf, memo)\n\tif ans == inf {\n\t\treturn -1\n\t}\n\treturn ans\n}\n\nfunc btCoinChange(a int, coins []int, inf int, memo map[int]int) int {\n\tif a == 0 {\n\t\treturn 0\n\t}\n\tif v, ok := memo[a]; ok {\n\t\treturn v\n\t}\n\tbest := inf\n\tfor _, c := range coins {\n\t\tif c <= a {\n\t\t\tsub := btCoinChange(a-c, coins, inf, memo)\n\t\t\tif sub != inf && sub+1 < best {\n\t\t\t\tbest = sub + 1\n\t\t\t}\n\t\t}\n\t}\n\tmemo[a] = best\n\treturn best\n}\n',
        notes: [
          {
            match: 'const inf = 1 << 30',
            note: '∞: a huge number for “no way”',
            tone: 'red',
            role: 'setup',
            why: 'A fare no coin mix can pay still needs a number; one bigger than any real count loses every "fewer coins?" test.',
          },
          {
            match: 'memo := map[int]int{}',
            note: 'the notebook: fare → fewest coins',
            tone: 'green',
            role: 'setup',
            why: 'f(1), f(2) and f(3) get asked again by bigger fares; the notebook answers those five repeat asks without recomputing.',
          },
          {
            match: 'ans := btCoinChange(amount, coins, inf, memo)',
            note: 'ask the big question first',
            tone: 'pink',
            role: 'recurse',
            why: 'Top-down starts at fare 6 and only visits the fares it needs, instead of filling every box from 0 up.',
          },
          {
            match: 'if ans == inf',
            note: 'still ∞ at the top → −1',
            tone: 'red',
            role: 'compare',
            why: 'With coins [2] and fare 3 every path dead-ends, so the answer stays ∞ and the problem wants −1 instead.',
          },
          {
            match: 'return -1',
            note: 'no mix of coins pays it',
            tone: 'red',
            role: 'result',
            why: '−1 is the problem’s way to say "impossible", so ∞ never leaks out to the caller.',
          },
          {
            match: 'return ans',
            note: 'a real count: the fewest coins',
            tone: 'pink',
            role: 'result',
            why: 'ans is not ∞, so some mix pays the fare; for fare 6 with coins [1, 3, 4] that is [[pink|2]] coins (3 + 3).',
          },
          {
            match: 'if a == 0',
            note: 'nothing left to pay: 0 coins',
            tone: 'green',
            role: 'guard',
            why: 'Every chain of asks ends at fare 0, which needs no coins — this is the floor the counts are built on.',
          },
          {
            match: 'return 0',
            note: 'fare 0 needs 0 coins',
            tone: 'green',
            role: 'result',
            why: 'Every chain of asks bottoms out here — f(6) → … → f(0) — and each fare above adds one coin to this 0 on the way back.',
          },
          {
            match: 'if v, ok := memo[a]',
            note: 'in the notebook already? read it',
            tone: 'purple',
            role: 'lookup',
            why: 'When f(4) asks f(1) with the 3-coin, f(1) = 1 is already written, so that whole branch costs one read.',
          },
          {
            match: 'return v',
            note: 'hand back the written count',
            tone: 'purple',
            role: 'result',
            why: 'A hit returns at once: f(4)’s 3-coin ask gets f(1) = 1 without trying any coins again — five such reads in all.',
          },
          {
            match: 'best := inf',
            note: 'no way found yet',
            tone: 'red',
            role: 'setup',
            why: 'Start at ∞ so the first real way always wins, and a fare no coin fits stays ∞.',
          },
          {
            match: 'for _, c := range coins',
            note: 'try each coin…',
            tone: 'blue',
            role: 'loop',
            why: 'The last coin paid could be any of 1, 3 or 4, so each choice is tried as the coin paid now.',
          },
          {
            match: 'if c <= a',
            note: '…that fits',
            tone: 'blue',
            role: 'guard',
            why: 'A coin bigger than the fare left would overpay, so f(2) never tries the 3 or 4.',
          },
          {
            match: 'sub := btCoinChange(a-c, coins, inf, memo)',
            note: 'ask about the fare that is left',
            tone: 'orange',
            role: 'recurse',
            why: 'After paying c, the rest is the same question on a smaller fare — the call stack holds the waiting fares.',
          },
          {
            match: 'if sub != inf && sub+1 < best',
            note: 'a real way, and fewer coins?',
            tone: 'orange',
            role: 'compare',
            why: 'Skip dead ends (∞), and keep this coin only if it beats the best so far — for 6, the 3-coin gives 1 + 1 = 2.',
          },
          {
            match: 'best = sub + 1',
            note: 'keep it: the rest + this coin',
            tone: 'orange',
            role: 'update',
            why: 'The coin just paid counts as one more on top of the fewest for the rest.',
          },
          {
            match: 'memo[a] = best',
            note: 'write the answer down',
            tone: 'green',
            role: 'store',
            why: 'Saving f(a), even when it is ∞, means no later fare ever repeats this work.',
          },
          {
            match: 'return best',
            note: 'hand the fewest coins back up',
            tone: 'green',
            role: 'result',
            why: 'The waiting caller adds its own coin to this; f(6) hands 2 back to the top — or ∞ when no mix of coins pays the fare.',
          },
        ],
        cost: {
          time: 'each fare tries each coin, once → O(A·C)',
          space: 'the notebook + waiting questions → O(A)',
        },
      },
    },
  ],
};

export default spec;
