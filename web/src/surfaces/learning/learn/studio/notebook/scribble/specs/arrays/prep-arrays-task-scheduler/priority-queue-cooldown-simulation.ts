import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: tasks = [A, A, A, B, B, C], n = 2 → 7 (A B C A B idle A).
 * Counts A3 B2 C1 go into a max-heap. Each minute: time++, pop the biggest count and cook it;
 * if orders remain it cools until time + n; then cooled pans (readyAt <= time) rejoin the heap.
 *   t1 cook A 3→2, cool till 3 · t2 cook B 2→1, cool till 4
 *   t3 cook C 1→0, A2 rejoins · t4 cook A 2→1, cool till 6, B1 rejoins
 *   t5 cook B 1→0 · t6 heap empty → idle, A1 rejoins · t7 cook A 1→0 → stop, return 7
 * The heap stores only counts; the letters beside them are for the reader (counts are distinct
 * here, so each count is one dish).
 */

const orders = ['A', 'A', 'A', 'B', 'B', 'C'];
const empty = '';

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-task-scheduler',
  solution: {
    approachId: 'priority-queue-cooldown-simulation',
    label: 'Priority-queue cooldown simulation',
    file: 'variants/priority-queue-cooldown-simulation.go',
  },
  title: 'Task scheduler, minute by minute',
  kicker: 'Play the kitchen out: cook the busiest ready dish, cool its pan, repeat',
  steps: [
    {
      id: 'story',
      label: 'The kitchen',
      title: 'Cook every order, fast',
      tone: 'teal',
      body: [
        'A cook makes one dish per minute. The orders: [[orange|A]] pancakes ×3, [[blue|B]] burgers ×2 and [[green|C]] corn ×1.',
        'After a dish, its pan must cool for **n = 2 minutes** before the same dish again. The cook may stand idle. What is the fewest minutes to finish everything?',
      ],
      note: 'Different dishes can go back to back — only the same dish has to wait.',
      scene: {
        kind: 'story',
        headline: 'Same dish? Wait 2 minutes in between',
        props: [
          { icon: 'person', label: 'One cook', sub: '1 dish a minute', tone: 'teal' },
          { icon: 'cards', label: 'Orders', sub: 'A A A B B C', tone: 'orange', badge: '6' },
          { icon: 'clock', label: 'Pan cooldown', sub: 'n = 2 minutes', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'cooks', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: play the kitchen out, minute by minute.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'Count and compute, or play it out?',
      tone: 'pink',
      body: [
        'The main way never builds a schedule: it counts each dish and plugs the busiest count into **one formula**.',
        'This way really runs the kitchen. Every minute it cooks the ready dish with the [[orange|most orders left]], and puts its pan on a [[blue|cooling queue]]. It is slower — it plays every minute, idle ones too — but you can watch the real schedule appear.',
      ],
      note: 'T = the minutes the schedule takes. A = how many different dishes there are.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to run the kitchen',
        cards: [
          {
            title: 'Count + formula',
            lines: ['count each dish', 'busiest sets the frame', 'no schedule built'],
            value: 'O(tasks)',
            tone: 'blue',
            icon: 'bulb',
          },
          {
            title: 'Play it out',
            lines: [
              'each minute: cook the dish',
              'with the most orders left',
              'used pans wait in a queue',
            ],
            value: 'O(T log A)',
            tone: 'green',
            icon: 'clock',
            wins: true,
          },
        ],
        footer: 'Here we follow the minute-by-minute kitchen.',
      },
    },
    {
      id: 'count',
      label: 'Count, then pile up',
      title: 'Count each dish, pile the counts',
      tone: 'green',
      body: [
        'First count the orders: A 3, B 2, C 1. Those counts go into a [[orange|heap]] — a pile that always hands you the **biggest count first**.',
        'The code’s heap keeps only the numbers. We write the dish letter next to each one so you can follow along.',
      ],
      note: 'Busiest first, because the busiest dish is the one most likely to cause idle minutes later.',
      scene: {
        kind: 'array',
        headline: 'Tally the tickets, then heap the counts',
        rows: [{ label: 'orders', values: orders }],
        frames: [
          {
            hint: 'Count every ticket: A has 3, B has 2, C has 1.',
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            board: [{ label: 'counts', value: 'A3 B2 C1', tone: 'green' }],
          },
          {
            hint: 'The counts go on the heap. The biggest, A’s 3, sits on top, ready to be served.',
            marks: [
              { from: 0, to: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'heap', items: ['A3', 'B2', 'C1'] },
            board: [{ label: 'on top', value: 'A, 3 orders', tone: 'orange' }],
            say: { text: 'the heap always serves the biggest count', tone: 'orange' },
          },
        ],
      },
    },
    {
      id: 'idea',
      label: 'Cook, cool, return',
      title: 'Cook, cool, come back',
      tone: 'orange',
      body: [
        'Each minute the cook takes the dish on top of the heap and cooks one order. If that dish still has orders, its pan goes on the [[blue|cooling queue]] with a time: “ready again at minute **now + n**”.',
        'At the end of the minute, every pan whose time has come goes back on the heap.',
      ],
      note: 'Pans join the queue in the order they were used, so the front pan is always the first to be ready.',
      scene: {
        kind: 'story',
        headline: 'One minute in the kitchen',
        props: [
          { icon: 'box', label: 'Heap', sub: 'biggest on top', tone: 'orange' },
          { icon: 'person', label: 'Cook', sub: 'one order a minute', tone: 'teal' },
          { icon: 'clock', label: 'Cooling queue', sub: 'ready at now + n', tone: 'blue' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'take the top', tone: 'orange' },
          { from: 1, to: 2, label: 'orders left?', tone: 'blue' },
          { from: 2, to: 0, label: 'ready → back', tone: 'green', dashed: true },
        ],
        footer: 'Nothing on the heap but pans still cooling? The cook idles.',
      },
    },
    {
      id: 'walk',
      label: 'Play the minutes',
      title: 'Seven minutes in the kitchen',
      tone: 'blue',
      body: [
        'Press play: each move is one minute. The [[orange|heap]] is under the row; the board shows what was cooked and which pans are [[blue|cooling]].',
        '“A2 @3” means: dish A, 2 orders left, back on the heap at minute 3.',
      ],
      note: 'Cook first, then bring back the cooled pans — so a pan used at minute 1 can cook again at minute 4.',
      scene: {
        kind: 'array',
        headline: 'Busiest ready dish, every minute',
        showIndex: false,
        rows: [{ label: 'minute', values: [empty, empty, empty, empty, empty, empty, empty] }],
        frames: [
          {
            hint: 'Minute 0: the heap holds A3 B2 C1 and nothing is cooling.',
            strip: { label: 'heap', items: ['A3', 'B2', 'C1'] },
            board: [
              { label: 'time', value: '0', tone: 'teal' },
              { label: 'cooling', value: 'nothing', tone: 'blue' },
            ],
          },
          {
            hint: 'Minute 1: the heap hands over A. Cook it (3 → 2 left); its pan cools until minute 3.',
            values: [['A', empty, empty, empty, empty, empty, empty]],
            pointers: [{ at: 0, label: 'now', tone: 'teal' }],
            marks: [{ from: 0, tone: 'orange', style: 'fill' }],
            strip: { label: 'heap', items: ['B2', 'C1'] },
            board: [
              { label: 'cook', value: 'A: 3 → 2', tone: 'orange' },
              { label: 'cooling', value: 'A2 @3', tone: 'blue' },
            ],
          },
          {
            hint: 'Minute 2: B is on top. Cook it (2 → 1 left); its pan cools until minute 4.',
            values: [['A', 'B', empty, empty, empty, empty, empty]],
            pointers: [{ at: 1, label: 'now', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'heap', items: ['C1'] },
            board: [
              { label: 'cook', value: 'B: 2 → 1', tone: 'blue' },
              { label: 'cooling', value: 'A2 @3, B1 @4', tone: 'blue' },
            ],
          },
          {
            hint: 'Minute 3: cook C, its only order. Then A’s pan is ready (@3), so A2 rejoins the heap.',
            values: [['A', 'B', 'C', empty, empty, empty, empty]],
            pointers: [{ at: 2, label: 'now', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
            ],
            strip: { label: 'heap', items: ['A2'] },
            board: [
              { label: 'cook', value: 'C: 1 → 0', tone: 'green' },
              { label: 'cooling', value: 'B1 @4', tone: 'blue' },
            ],
          },
          {
            hint: 'Minute 4: cook A (2 → 1), cooling until 6. B’s pan is ready (@4): B1 rejoins.',
            values: [['A', 'B', 'C', 'A', empty, empty, empty]],
            pointers: [{ at: 3, label: 'now', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'heap', items: ['B1'] },
            board: [
              { label: 'cook', value: 'A: 2 → 1', tone: 'orange' },
              { label: 'cooling', value: 'A1 @6', tone: 'blue' },
            ],
          },
          {
            hint: 'Minute 5: cook B, its last order. A’s pan is still cooling until minute 6.',
            values: [['A', 'B', 'C', 'A', 'B', empty, empty]],
            pointers: [{ at: 4, label: 'now', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
            ],
            strip: { label: 'heap', items: [] },
            board: [
              { label: 'cook', value: 'B: 1 → 0', tone: 'blue' },
              { label: 'cooling', value: 'A1 @6', tone: 'blue' },
            ],
          },
          {
            hint: 'Minute 6: the heap is empty but A still cools — the cook idles. Then A1 rejoins.',
            values: [['A', 'B', 'C', 'A', 'B', 'idle', empty]],
            pointers: [{ at: 5, label: 'now', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            strip: { label: 'heap', items: ['A1'] },
            board: [
              { label: 'cook', value: 'nothing: idle', tone: 'red' },
              { label: 'cooling', value: 'nothing', tone: 'blue' },
            ],
          },
          {
            hint: 'Minute 7: cook A’s last order. Heap and queue are both empty, so the loop stops.',
            values: [['A', 'B', 'C', 'A', 'B', 'idle', 'A']],
            pointers: [{ at: 6, label: 'now', tone: 'teal' }],
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 5, tone: 'red', style: 'ring' },
              { from: 6, tone: 'orange', style: 'fill' },
            ],
            strip: { label: 'heap', items: [] },
            board: [
              { label: 'cook', value: 'A: 1 → 0', tone: 'orange' },
              { label: 'cooling', value: 'nothing', tone: 'blue' },
            ],
            say: { text: 'nothing left anywhere → return time = 7', tone: 'pink' },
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
        'The kitchen ran for [[pink|7 minutes]]: A B C A B idle A — the same 7 the formula gives.',
        'Check the gaps: between two As there are 2 other minutes, and the same for the Bs. Every pan got its 2 minutes to cool.',
      ],
      note: 'Answer: 7.',
      scene: {
        kind: 'array',
        headline: 'A B C A B idle A',
        rows: [{ label: 'minute', values: ['A', 'B', 'C', 'A', 'B', 'idle', 'A'] }],
        frames: [
          {
            hint: 'Two minutes between the As, and between the Bs. 7 minutes in all.',
            marks: [
              { from: 0, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'orange', style: 'fill' },
              { from: 6, tone: 'orange', style: 'fill' },
              { from: 1, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'green', style: 'fill' },
              { from: 5, tone: 'red', style: 'ring' },
            ],
            hops: [
              { from: 0, to: 3, tone: 'orange', label: 'gap 2' },
              { from: 3, to: 6, tone: 'orange', label: 'gap 2' },
            ],
            board: [{ label: 'answer', value: '7', tone: 'pink' }],
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'Every minute counts',
      title: 'Idle minutes cost work too',
      tone: 'purple',
      body: [
        'The loop runs once per minute of the schedule — including every idle minute. With one dish and a long cooldown, almost every minute is idle.',
        '100 As with n = 100 is only 100 orders, but the kitchen plays out [[purple|10,000 minutes]].',
      ],
      note: 'Each heap step costs about log A, and A is at most 26 letters — the minutes are what add up.',
      scene: {
        kind: 'growth',
        headline: 'Loop turns the simulation plays',
        rows: [
          { left: 'A A A B B C', right: '7 loop turns' },
          { left: '20 A, n = 20', right: '400 loop turns' },
          { left: '100 A, n = 100', right: '10,000 turns' },
        ],
        mood: 'worried',
        footer: 'Count + formula: one pass over the orders, every time.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'The top half teaches Go’s heap package to serve the biggest count first. The loop at the bottom is the kitchen you just played.',
      ],
      note: 'The heap holds plain counts: the code never needs to know which letter a count belongs to.',
      scene: {
        kind: 'code',
        code: 'import "container/heap"\n\ntype taskCountHeap []int\n\nfunc (counts taskCountHeap) Len() int {\n\treturn len(counts)\n}\n\nfunc (counts taskCountHeap) Less(left, right int) bool {\n\treturn counts[left] > counts[right]\n}\n\nfunc (counts taskCountHeap) Swap(left, right int) {\n\tcounts[left], counts[right] = counts[right], counts[left]\n}\n\nfunc (counts *taskCountHeap) Push(value interface{}) {\n\t*counts = append(*counts, value.(int))\n}\n\nfunc (counts *taskCountHeap) Pop() interface{} {\n\told := *counts\n\tlast := len(old) - 1\n\tvalue := old[last]\n\t*counts = old[:last]\n\treturn value\n}\n\ntype coolingTask struct {\n\tremaining int\n\treadyAt   int\n}\n\nfunc taskScheduler(tasks []byte, n int) int {\n\tfrequencies := map[byte]int{}\n\tfor _, task := range tasks {\n\t\tfrequencies[task]++\n\t}\n\tavailable := taskCountHeap{}\n\tfor _, count := range frequencies {\n\t\tavailable = append(available, count)\n\t}\n\theap.Init(&available)\n\tcooling := []coolingTask{}\n\ttime := 0\n\tfor available.Len() > 0 || len(cooling) > 0 {\n\t\ttime++\n\t\tif available.Len() > 0 {\n\t\t\tremaining := heap.Pop(&available).(int) - 1\n\t\t\tif remaining > 0 {\n\t\t\t\tcooling = append(cooling, coolingTask{remaining: remaining, readyAt: time + n})\n\t\t\t}\n\t\t}\n\t\tfor len(cooling) > 0 && cooling[0].readyAt <= time {\n\t\t\theap.Push(&available, cooling[0].remaining)\n\t\t\tcooling = cooling[1:]\n\t\t}\n\t}\n\treturn time\n}\n',
        notes: [
          {
            match: 'import "container/heap"',
            note: 'Go’s heap helpers',
            tone: 'orange',
            role: 'setup',
            why: 'Go’s heap package keeps the biggest count on top, once our type answers its five questions.',
          },
          {
            match: 'return len(counts)',
            note: 'how many counts are in the pile',
            tone: 'orange',
            role: 'result',
            why: 'The heap package asks for the size to know where the pile ends.',
          },
          {
            match: 'return counts[left] > counts[right]',
            note: 'bigger count = served first',
            tone: 'orange',
            role: 'compare',
            why: 'Flipping < into > turns Go’s smallest-first heap into a biggest-first one, so the busiest dish is cooked first.',
          },
          {
            match: 'counts[left], counts[right] = ',
            note: 'swap two counts',
            tone: 'orange',
            role: 'move',
            why: 'The heap package reorders the pile by swapping, and needs this to do it.',
          },
          {
            match: '*counts = append(*counts, value.(int))',
            note: 'add a count at the end',
            tone: 'orange',
            role: 'push',
            why: 'heap.Push appends here, then sifts the new count up to its place.',
          },
          {
            match: 'old := *counts',
            note: 'look at the pile',
            tone: 'orange',
            role: 'setup',
            why: 'Pop works on a copy of the slice header so it can shrink the real one.',
          },
          {
            match: 'last := len(old) - 1',
            note: 'the last slot',
            tone: 'orange',
            role: 'lookup',
            why: 'heap.Pop has already moved the biggest count to the last slot before calling this.',
          },
          {
            match: 'value := old[last]',
            note: 'take the biggest count',
            tone: 'orange',
            role: 'pop',
            why: 'This is the count the kitchen will cook from next.',
          },
          {
            match: '*counts = old[:last]',
            note: 'the pile shrinks by one',
            tone: 'orange',
            role: 'pop',
            why: 'Cutting the last slot removes the taken count from the pile.',
          },
          {
            match: 'return value',
            note: 'hand the count back',
            tone: 'orange',
            role: 'result',
            why: 'heap.Pop returns it as interface{}, so the caller converts it back to an int.',
          },
          {
            match: 'frequencies := map[byte]int{}',
            note: 'a tally per dish',
            tone: 'green',
            role: 'setup',
            why: 'Only how many orders each dish has matters, not the order they came in.',
          },
          {
            match: 'for _, task := range tasks',
            note: 'read every order',
            tone: 'green',
            role: 'loop',
            why: 'Every order must be counted before the kitchen can choose what to cook.',
          },
          {
            match: 'frequencies[task]++',
            note: 'tally each dish',
            tone: 'green',
            role: 'update',
            why: 'After this loop the tally reads A 3, B 2, C 1.',
          },
          {
            match: 'available := taskCountHeap{}',
            note: 'the pile of ready dishes',
            tone: 'orange',
            role: 'setup',
            why: 'Dishes whose pans are cool wait here; the letters are not needed, only the counts.',
          },
          {
            match: 'for _, count := range frequencies',
            note: 'each dish’s count…',
            tone: 'orange',
            role: 'loop',
            why: 'At the start every pan is cool, so every dish is ready to cook.',
          },
          {
            match: 'available = append(available, count)',
            note: '…goes on the pile',
            tone: 'orange',
            role: 'push',
            why: 'Plain appends are fine here, because heap.Init fixes the order in one go afterwards.',
          },
          {
            match: 'heap.Init(&available)',
            note: 'pile the counts: biggest on top',
            tone: 'orange',
            role: 'sort',
            why: 'Init arranges the pile so A 3 is on top before minute 1.',
          },
          {
            match: 'cooling := []coolingTask{}',
            note: 'pans cooling, in the order used',
            tone: 'blue',
            role: 'setup',
            why: 'Every pan cools for the same n minutes, so a plain queue is already sorted by ready time.',
          },
          {
            match: 'time := 0',
            note: 'the kitchen clock',
            tone: 'teal',
            role: 'setup',
            why: 'This method plays every minute out, so the clock itself becomes the answer.',
          },
          {
            match: 'for available.Len() > 0 || len(cooling) > 0',
            note: 'until no orders are left anywhere',
            tone: 'purple',
            role: 'loop',
            why: 'Orders may be waiting on the pile or cooling on a pan; the kitchen stops only when both are empty.',
          },
          {
            match: 'time++',
            note: 'one minute passes',
            tone: 'teal',
            role: 'update',
            why: 'Every pass of the loop is one minute, idle or not — that is why idle minutes cost work here.',
          },
          {
            match: 'if available.Len() > 0',
            note: 'anything ready? if not: idle',
            tone: 'red',
            role: 'branch',
            why: 'At minute 6 every leftover pan is still cooling, so the cook stands idle.',
          },
          {
            match: 'remaining := heap.Pop(&available).(int) - 1',
            note: 'cook one order of the busiest',
            tone: 'orange',
            role: 'pop',
            why: 'Cooking the dish with the most orders left first keeps the long chain of As from piling up at the end.',
          },
          {
            match: 'if remaining > 0',
            note: 'orders left for this dish?',
            tone: 'blue',
            role: 'compare',
            why: 'A dish with no orders left is finished, so its pan never needs to cool.',
          },
          {
            match: 'cooling = append(cooling, coolingTask{',
            note: 'orders left: cool until time + n',
            tone: 'blue',
            role: 'push',
            why: 'At minute 1 A goes on with 2 left, ready again at minute 3.',
          },
          {
            match: 'for len(cooling) > 0 && cooling[0].readyAt <= time',
            note: 'cooled pans rejoin the heap',
            tone: 'green',
            role: 'loop',
            why: 'The front pan is always the oldest, so checking only the front finds every pan that is ready.',
          },
          {
            match: 'heap.Push(&available, cooling[0].remaining)',
            note: 'back on the pile',
            tone: 'green',
            role: 'push',
            why: 'A cooled dish competes again for the next minute, by its orders left.',
          },
          {
            match: 'cooling = cooling[1:]',
            note: 'off the cooling queue',
            tone: 'blue',
            role: 'pop',
            why: 'The pan has rejoined the pile, so it leaves the front of the queue.',
          },
          {
            match: 'return time',
            note: 'minutes used, idle ones too',
            tone: 'pink',
            role: 'result',
            why: 'The clock reads 7 when the last A is cooked — the same 7 the formula gives without playing it out.',
          },
        ],
        cost: {
          time: 'T minutes, each a heap step → O(tasks + T log A)',
          space: 'heap and queue hold at most A dishes → O(A)',
        },
      },
    },
  ],
};

export default spec;
