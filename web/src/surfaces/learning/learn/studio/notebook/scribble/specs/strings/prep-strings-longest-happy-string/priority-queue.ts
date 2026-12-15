import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: a = 1, b = 1, c = 7 → "ccaccbcc" (length 8, one c left over), as in the main explainer.
 * Trace from the instrumented Go (heap = the slice as container/heap keeps it; index 0 is the top):
 *   pushes: a1 → [a1], b1 → [a1 b1] (tie: no climb), c7 → [c7 b1 a1]
 *   round 1 pop c7, tail ""   → take c, push c6 → [c6 b1 a1]
 *   round 2 pop c6, tail "c"  → take c, push c5 → [c5 b1 a1]
 *   round 3 pop c5, tail "cc" → blocked; heap [a1 b1]; pop a1, take a (a used up), push c5 → [c5 b1]
 *   round 4 pop c5 → take c, push c4 → [c4 b1]     round 5 pop c4 → take c, push c3 → [c3 b1]
 *   round 6 pop c3, tail "cc" → blocked; heap [b1]; pop b1, take b (b used up), push c3 → [c3]
 *   round 7 pop c3 → take c, push c2 → [c2]        round 8 pop c2 → take c, push c1 → [c1]
 *   round 9 pop c1, tail "cc" → blocked and the heap is empty → stop.
 * After c7 is popped, the tie a1/b1 leaves a1 on top, so a is the first spacer (Python breaks
 * the tie by letter and also picks a; both give "ccaccbcc").
 */

const empty = ['', '', '', '', '', '', '', ''];
const answer = ['c', 'c', 'a', 'c', 'c', 'b', 'c', 'c'];
const upTo = (n: number) => answer.map((value, i) => (i < n ? value : ''));

const spec: ScribbleSpec = {
  itemId: 'prep-strings-longest-happy-string',
  solution: {
    approachId: 'priority-queue',
    label: 'Priority queue',
    file: 'variants/priority-queue.go',
  },
  title: 'Happy String with a heap of jars',
  kicker: 'A heap always hands over the fullest jar; a blocked jar waits one round',
  steps: [
    {
      id: 'story',
      label: 'The bead jars',
      title: 'How long can the necklace get?',
      tone: 'teal',
      body: [
        'Three jars of letter beads: **1** a, **1** b and **7** c. Thread them onto a necklace one at a time.',
        'One rule: never **three equal beads in a row**. Make the necklace as long as you can. You do not have to use every bead.',
      ],
      note: 'If several necklaces tie for longest, any one of them is a fine answer.',
      scene: {
        kind: 'story',
        headline: 'Longest string, no aaa, bbb or ccc',
        props: [
          { icon: 'bottle', label: 'Jar a', sub: '1 bead', tone: 'orange', badge: '1' },
          { icon: 'bottle', label: 'Jar b', sub: '1 bead', tone: 'blue', badge: '1' },
          { icon: 'bottle', label: 'Jar c', sub: '7 beads', tone: 'purple', badge: '7' },
          { icon: 'chain', label: 'Necklace', sub: 'no 3 in a row', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 3, tone: 'faint', dashed: true },
          { from: 2, to: 3, label: 'thread', tone: 'faint', dashed: true },
        ],
        footer: 'This time: a heap hands us the fullest jar each round.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Re-sort the jars, or keep a heap?',
      tone: 'pink',
      body: [
        'The main way **re-sorts all three jars** every round, then takes a bead from the first one that is safe.',
        'This way keeps the jars in a [[green|heap]]: a pile that always has the fullest jar on top. Pop the top jar. If it is blocked, pop the **next** one instead, then put the blocked jar back. Empty jars leave the heap for good.',
      ],
      note: 'With only three jars, both ways do a few steps per bead: O(n) time for n = a + b + c beads, O(n) space with the necklace.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the fullest safe jar',
        cards: [
          {
            title: 'Sort every round',
            lines: ['re-sort the 3 jars', 'take the first safe one', 'the main way'],
            value: 'O(n)',
            tone: 'blue',
            icon: 'bottle',
          },
          {
            title: 'Heap of jars',
            lines: ['fullest jar on top', 'blocked? use the next', 'put jars back after'],
            value: 'O(n)',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
        footer: 'Here we follow the heap.',
      },
    },
    {
      id: 'heap',
      label: 'Fill the heap',
      title: 'The fullest jar climbs to the top',
      tone: 'blue',
      body: [
        'Every jar that has beads goes into the heap, one push at a time. A pushed jar [[blue|climbs]] while it holds **more** beads than the jar above it.',
        'The strip below shows the heap; its first box is the top, the jar the next pop hands over.',
      ],
      note: 'A tie does not climb: b1 is not more than a1, so a1 keeps the top until c7 arrives.',
      scene: {
        kind: 'array',
        headline: 'Three pushes into the heap',
        showIndex: false,
        rows: [
          { label: 'jar', values: ['a', 'b', 'c'] },
          { label: 'beads', values: [1, 1, 7] },
        ],
        frames: [
          {
            hint: 'Jars a 1, b 1, c 7. All three have beads, so all three get pushed.',
            board: [{ label: 'heap', value: 'empty' }],
          },
          {
            hint: 'Push a1. It is alone, so it is the top.',
            marks: [{ row: 0, from: 0, tone: 'orange', style: 'ring' }],
            strip: { label: 'heap', items: ['a1'] },
          },
          {
            hint: 'Push b1. 1 is not more than a1’s 1, so b1 stays below.',
            marks: [{ row: 0, from: 1, tone: 'blue', style: 'ring' }],
            strip: { label: 'heap', items: ['a1', 'b1'] },
          },
          {
            hint: 'Push c7. 7 is more than the top’s 1, so c7 swaps up to the top.',
            marks: [{ row: 0, from: 2, tone: 'purple', style: 'ring' }],
            strip: { label: 'heap', items: ['c7', 'b1', 'a1'] },
            board: [{ label: 'top', value: 'c7', tone: 'purple' }],
            say: { text: 'the fullest jar is always served first', tone: 'blue' },
          },
        ],
      },
    },
    {
      id: 'rounds-1-3',
      label: 'Rounds 1 to 3',
      title: 'Pop the top, or the next one if blocked',
      tone: 'green',
      body: [
        'Each round pops the top jar. If its bead is safe, thread it and push the jar back with one bead fewer.',
        'If the tail already holds **two** of that letter, the jar is [[red|blocked]]: hold it aside, pop the next jar, thread that bead instead, and put the held jar back untouched.',
      ],
      scene: {
        kind: 'array',
        headline: 'The necklace and the heap',
        rows: [{ label: 'necklace', values: empty }],
        frames: [
          {
            hint: 'An empty necklace. The heap has c7 on top.',
            strip: { label: 'heap', items: ['c7', 'b1', 'a1'] },
            board: [{ label: 'length', value: '0' }],
          },
          {
            hint: 'Round 1: pop c7. The necklace is empty, so c is safe. Thread c, push c6 back.',
            values: [upTo(1)],
            pointers: [{ at: 0, label: 'c', tone: 'purple' }],
            strip: { label: 'heap', items: ['c6', 'b1', 'a1'] },
            board: [
              { label: 'popped', value: 'c7', tone: 'purple' },
              { label: 'length', value: '1' },
            ],
          },
          {
            hint: 'Round 2: pop c6. One c at the tail is fine. Thread c, push c5 back.',
            values: [upTo(2)],
            pointers: [{ at: 1, label: 'c', tone: 'purple' }],
            strip: { label: 'heap', items: ['c5', 'b1', 'a1'] },
            board: [
              { label: 'popped', value: 'c6', tone: 'purple' },
              { label: 'length', value: '2' },
            ],
          },
          {
            hint: 'Round 3: pop c5. The tail is cc: blocked! Hold c5 aside. a1 is now on top.',
            marks: [{ from: 0, to: 1, tone: 'red', style: 'bracket' }],
            strip: { label: 'heap', items: ['a1', 'b1'] },
            board: [
              { label: 'popped', value: 'c5', tone: 'purple' },
              { label: 'tail', value: 'cc: blocked', tone: 'red' },
              { label: 'held', value: 'c5', tone: 'red' },
            ],
          },
          {
            hint: 'Pop the next jar, a1. Thread a. Jar a is empty now; c5 goes back untouched.',
            values: [upTo(3)],
            pointers: [{ at: 2, label: 'a', tone: 'green' }],
            marks: [{ from: 2, tone: 'green', style: 'ring' }],
            strip: { label: 'heap', items: ['c5', 'b1'] },
            board: [
              { label: 'popped', value: 'a1', tone: 'green' },
              { label: 'a left', value: '0: not pushed back' },
              { label: 'length', value: '3' },
            ],
          },
        ],
      },
    },
    {
      id: 'rounds-4-9',
      label: 'Rounds 4 to 9',
      title: 'b is the second spacer, then stop',
      tone: 'orange',
      body: [
        'The same moves repeat: c, c, then a blocked c lets **b** in. After that only jar c is left in the heap.',
        'In round 9 the top jar c is blocked and there is [[red|no next jar]] to pop. The loop stops with one c still in its jar.',
      ],
      scene: {
        kind: 'array',
        headline: 'The necklace and the heap',
        rows: [{ label: 'necklace', values: upTo(3) }],
        frames: [
          {
            hint: 'The necklace reads cca. The heap has c5 on top, then b1.',
            strip: { label: 'heap', items: ['c5', 'b1'] },
            board: [{ label: 'length', value: '3' }],
          },
          {
            hint: 'Round 4: pop c5. The tail is a, so c is safe. Thread c, push c4 back.',
            values: [upTo(4)],
            pointers: [{ at: 3, label: 'c', tone: 'purple' }],
            strip: { label: 'heap', items: ['c4', 'b1'] },
            board: [
              { label: 'popped', value: 'c5', tone: 'purple' },
              { label: 'length', value: '4' },
            ],
          },
          {
            hint: 'Round 5: pop c4. Only one c at the tail. Thread c, push c3 back.',
            values: [upTo(5)],
            pointers: [{ at: 4, label: 'c', tone: 'purple' }],
            strip: { label: 'heap', items: ['c3', 'b1'] },
            board: [
              { label: 'popped', value: 'c4', tone: 'purple' },
              { label: 'length', value: '5' },
            ],
          },
          {
            hint: 'Round 6: pop c3. The tail is cc: blocked! Hold c3 aside. b1 is on top.',
            marks: [{ from: 3, to: 4, tone: 'red', style: 'bracket' }],
            strip: { label: 'heap', items: ['b1'] },
            board: [
              { label: 'popped', value: 'c3', tone: 'purple' },
              { label: 'tail', value: 'cc: blocked', tone: 'red' },
              { label: 'held', value: 'c3', tone: 'red' },
            ],
          },
          {
            hint: 'Pop b1 and thread b. Jar b is empty now; c3 goes back untouched.',
            values: [upTo(6)],
            pointers: [{ at: 5, label: 'b', tone: 'green' }],
            marks: [{ from: 5, tone: 'green', style: 'ring' }],
            strip: { label: 'heap', items: ['c3'] },
            board: [
              { label: 'popped', value: 'b1', tone: 'green' },
              { label: 'length', value: '6' },
            ],
          },
          {
            hint: 'Round 7: pop c3. The tail is b. Thread c, push c2 back.',
            values: [upTo(7)],
            pointers: [{ at: 6, label: 'c', tone: 'purple' }],
            strip: { label: 'heap', items: ['c2'] },
            board: [
              { label: 'popped', value: 'c3', tone: 'purple' },
              { label: 'length', value: '7' },
            ],
          },
          {
            hint: 'Round 8: pop c2. One c at the tail. Thread c, push c1 back.',
            values: [answer],
            pointers: [{ at: 7, label: 'c', tone: 'purple' }],
            strip: { label: 'heap', items: ['c1'] },
            board: [
              { label: 'popped', value: 'c2', tone: 'purple' },
              { label: 'length', value: '8' },
            ],
          },
          {
            hint: 'Round 9: pop c1. The tail is cc: blocked, and the heap is empty. Stop.',
            pointers: [{ at: 8, label: 'c?', tone: 'red' }],
            marks: [{ from: 6, to: 7, tone: 'red', style: 'bracket' }],
            board: [
              { label: 'popped', value: 'c1', tone: 'purple' },
              { label: 'heap', value: 'empty', tone: 'red' },
              { label: 'length', value: '8', tone: 'green' },
            ],
            say: { text: 'no next jar to pop → break', tone: 'red' },
          },
        ],
      },
    },
    {
      id: 'answer',
      label: 'The answer',
      title: 'The happy necklace',
      tone: 'pink',
      body: [
        'The necklace reads **ccaccbcc**: 8 beads, never three equal in a row. Every a and b became a spacer, and 6 of the 7 c fit.',
        'The 7th c would have made ccc, and no spacer was left to stand in front of it.',
      ],
      note: 'Answer: "ccaccbcc", the same necklace the main way builds.',
      scene: {
        kind: 'array',
        headline: 'Three pairs of c, two spacers',
        rows: [{ label: 'necklace', values: answer }],
        frames: [
          {
            hint: 'Pairs of c at 0–1, 3–4 and 6–7. Spacers a and b at 2 and 5.',
            marks: [
              { from: 0, to: 1, tone: 'purple', style: 'fill' },
              { from: 3, to: 4, tone: 'purple', style: 'fill' },
              { from: 6, to: 7, tone: 'purple', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            board: [
              { label: 'length', value: '8' },
              { label: 'jar c', value: '1 left' },
              { label: 'answer', value: 'ccaccbcc', tone: 'green' },
            ],
            say: { text: 'no three in a row anywhere ✓', tone: 'green' },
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
        'happyMaxHeap is the heap of jars: Less puts the jar with more beads on top. Each pass of the loop is one round: pop first, and if it is blocked, pop second, thread its bead, and push first back.',
      ],
      note: 'A jar whose count reaches 0 is simply not pushed back, so the heap only ever holds jars with beads.',
      scene: {
        kind: 'code',
        code: "package main\n\nimport \"container/heap\"\n\ntype happyPair struct {\n\tcount int\n\tchar  byte\n}\n\ntype happyMaxHeap []happyPair\n\nfunc (h happyMaxHeap) Len() int {\n\treturn len(h)\n}\n\nfunc (h happyMaxHeap) Less(left int, right int) bool {\n\treturn h[left].count > h[right].count\n}\n\nfunc (h happyMaxHeap) Swap(left int, right int) {\n\th[left], h[right] = h[right], h[left]\n}\n\nfunc (h *happyMaxHeap) Push(value any) {\n\t*h = append(*h, value.(happyPair))\n}\n\nfunc (h *happyMaxHeap) Pop() any {\n\tprevious := *h\n\tlast := len(previous) - 1\n\tvalue := previous[last]\n\t*h = previous[:last]\n\treturn value\n}\n\nfunc longestDiverseString(a int, b int, c int) string {\n\tchoices := &happyMaxHeap{}\n\tif a > 0 {\n\t\theap.Push(choices, happyPair{count: a, char: 'a'})\n\t}\n\tif b > 0 {\n\t\theap.Push(choices, happyPair{count: b, char: 'b'})\n\t}\n\tif c > 0 {\n\t\theap.Push(choices, happyPair{count: c, char: 'c'})\n\t}\n\tresult := make([]byte, 0, a+b+c)\n\tfor choices.Len() > 0 {\n\t\tfirst := heap.Pop(choices).(happyPair)\n\t\tif len(result) >= 2 && result[len(result)-1] == first.char && result[len(result)-2] == first.char {\n\t\t\tif choices.Len() == 0 {\n\t\t\t\tbreak\n\t\t\t}\n\t\t\tsecond := heap.Pop(choices).(happyPair)\n\t\t\tresult = append(result, second.char)\n\t\t\tsecond.count--\n\t\t\tif second.count > 0 {\n\t\t\t\theap.Push(choices, second)\n\t\t\t}\n\t\t\theap.Push(choices, first)\n\t\t\tcontinue\n\t\t}\n\t\tresult = append(result, first.char)\n\t\tfirst.count--\n\t\tif first.count > 0 {\n\t\t\theap.Push(choices, first)\n\t\t}\n\t}\n\treturn string(result)\n}",
        notes: [
          {
            match: 'return len(h)',
            note: 'how many jars are in the heap',
            tone: 'blue',
            role: 'result',
            why: 'container/heap needs Len to know where the heap ends.',
          },
          {
            match: 'return h[left].count > h[right].count',
            note: 'more beads = nearer the top',
            tone: 'blue',
            role: 'compare',
            why: 'Greater-than turns Go’s min-heap into a max-heap, so the fullest jar is always on top.',
          },
          {
            match: 'h[left], h[right] = h[right], h[left]',
            note: 'swap two jars',
            tone: 'blue',
            role: 'move',
            why: 'The heap calls this while it climbs or sinks a jar into place.',
          },
          {
            match: '*h = append(*h, value.(happyPair))',
            note: 'add a jar at the end',
            tone: 'blue',
            role: 'push',
            why: 'heap.Push adds it here, then climbs it up to its right place.',
          },
          {
            match: 'previous := *h',
            note: 'look at the jar list',
            tone: 'blue',
            role: 'setup',
            why: 'heap.Pop has already swapped the top jar to the end; this method just removes it.',
          },
          {
            match: 'last := len(previous) - 1',
            note: 'the last spot',
            tone: 'blue',
            role: 'setup',
            why: 'The jar to hand back sits at the last index.',
          },
          {
            match: 'value := previous[last]',
            note: 'grab the last jar',
            tone: 'blue',
            role: 'lookup',
            why: 'This is the jar that was on top before heap.Pop moved it.',
          },
          {
            match: '*h = previous[:last]',
            note: 'shrink the list by one',
            tone: 'blue',
            role: 'pop',
            why: 'The jar leaves the heap.',
          },
          {
            match: 'return value',
            note: 'hand the jar back',
            tone: 'blue',
            role: 'result',
            why: 'heap.Pop returns it as any, so the caller converts it back to a happyPair.',
          },
          {
            match: 'choices := &happyMaxHeap{}',
            note: 'the heap of jars',
            tone: 'blue',
            role: 'setup',
            why: 'A heap hands back the fullest jar every round. With only three jars, picking by hand would work too.',
          },
          {
            match: 'if a > 0',
            note: 'only jars with beads go in',
            tone: 'teal',
            role: 'guard',
            why: 'An empty jar could never be used, so it never enters the heap.',
          },
          {
            match: "heap.Push(choices, happyPair{count: a, char: 'a'})",
            note: 'jar a: 1 bead',
            tone: 'teal',
            role: 'push',
            why: 'Each jar remembers its letter and how many beads are left.',
          },
          {
            match: 'if b > 0',
            note: 'jar b, if it has beads',
            tone: 'teal',
            role: 'guard',
            why: 'Same check for b.',
          },
          {
            match: "heap.Push(choices, happyPair{count: b, char: 'b'})",
            note: 'jar b: 1 bead',
            tone: 'teal',
            role: 'push',
            why: 'a1 and b1 tie, so b does not climb above a.',
          },
          {
            match: 'if c > 0',
            note: 'jar c, if it has beads',
            tone: 'teal',
            role: 'guard',
            why: 'Same check for c.',
          },
          {
            match: "heap.Push(choices, happyPair{count: c, char: 'c'})",
            note: 'jar c: 7 beads, climbs to the top',
            tone: 'teal',
            role: 'push',
            why: 'c7 has the most beads, so the heap puts it on top: [c7 b1 a1].',
          },
          {
            match: 'result := make([]byte, 0, a+b+c)',
            note: 'the empty string of beads',
            tone: 'green',
            role: 'setup',
            why: 'Room for every bead, though the answer may stop short: one c is left over here.',
          },
          {
            match: 'for choices.Len() > 0',
            note: 'while some jar has beads',
            tone: 'purple',
            role: 'loop',
            why: 'Each round threads exactly one bead, or stops.',
          },
          {
            match: 'first := heap.Pop(choices).(happyPair)',
            note: 'take the fullest jar off the top',
            tone: 'purple',
            role: 'pop',
            why: 'Greedy: using the biggest pile first keeps it from piling up at the end.',
          },
          {
            match:
              'if len(result) >= 2 && result[len(result)-1] == first.char && result[len(result)-2] == first.char',
            note: 'tail holds two of it: blocked',
            tone: 'red',
            role: 'compare',
            why: 'Three in a row is not allowed, so after cc the c jar must wait.',
          },
          {
            match: 'if choices.Len() == 0',
            note: 'no next jar: stop',
            tone: 'red',
            role: 'guard',
            why: 'Round 9: c is blocked and no other jar is left, so the string cannot grow.',
          },
          {
            match: 'break',
            note: 'the string is done',
            tone: 'red',
            role: 'guard',
            why: 'The blocked jar is not pushed back; its last bead is simply left over.',
          },
          {
            match: 'second := heap.Pop(choices).(happyPair)',
            note: 'use the next-fullest jar instead',
            tone: 'green',
            role: 'pop',
            why: 'The next jar on top becomes the spacer: a in round 3, b in round 6.',
          },
          {
            match: 'result = append(result, second.char)',
            note: 'thread the spacer bead',
            tone: 'green',
            role: 'push',
            why: 'One different bead breaks the c run so c can be used again.',
          },
          {
            match: 'second.count--',
            note: 'one bead fewer in it',
            tone: 'green',
            role: 'update',
            why: 'a and b each have only one bead, so they run out here.',
          },
          {
            match: 'if second.count > 0',
            note: 'still beads? back on the heap',
            tone: 'green',
            role: 'branch',
            why: 'An empty jar is dropped instead of pushed back.',
          },
          {
            match: 'heap.Push(choices, second)',
            note: 'the spacer jar goes back',
            tone: 'green',
            role: 'push',
            why: 'It climbs to its place by its new count.',
          },
          {
            match: 'heap.Push(choices, first)',
            note: 'blocked jar goes back untouched',
            tone: 'orange',
            role: 'push',
            why: 'c was not used this round, so it returns with all its beads and is first again next round.',
          },
          {
            match: 'continue',
            note: 'next round',
            tone: 'orange',
            role: 'guard',
            why: 'This round already threaded the spacer.',
          },
          {
            match: 'result = append(result, first.char)',
            note: 'thread the top jar’s bead',
            tone: 'green',
            role: 'push',
            why: 'Not blocked, so the fullest jar gives a bead: c, c, then c again after each spacer.',
          },
          {
            match: 'first.count--',
            note: 'one bead fewer',
            tone: 'green',
            role: 'update',
            why: 'c goes 7 → 6 → 5 … as it is used.',
          },
          {
            match: 'if first.count > 0',
            note: 'still beads? back on the heap',
            tone: 'green',
            role: 'branch',
            why: 'Only jars with beads left go back.',
          },
          {
            match: 'heap.Push(choices, first)',
            note: 'back on the heap',
            tone: 'green',
            role: 'push',
            why: 'It sinks or stays on top by its new count.',
          },
          {
            match: 'return string(result)',
            note: 'ccaccbcc',
            tone: 'pink',
            role: 'result',
            why: 'Eight beads, no three in a row; one c could not be placed.',
          },
        ],
        cost: {
          time: 'one round per bead, a heap of ≤ 3 jars → O(n)',
          space: 'the necklace plus three jars → O(n) with output',
        },
      },
    },
  ],
};

export default spec;
