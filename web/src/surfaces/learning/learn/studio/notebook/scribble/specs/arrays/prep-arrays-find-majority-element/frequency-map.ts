import type { ScribbleSpec } from '../../../spec/scribbleSpec';

/*
 * Example: nums = [2, 2, 1, 1, 1, 2, 2] → 2, same as the main way. threshold = 7 / 2 = 3.
 *   2 → {2: 1}; 2 → {2: 2}; 1 → {1: 1}; 1 → {1: 2}; 1 → {1: 3} (3 > 3? no);
 *   2 → {2: 3}; 2 → {2: 4} → 4 > 3 → return 2 at the last kid.
 * Second order [2, 2, 1, 2, 2, 1, 1] (same kids) shows the early stop this method adds:
 *   2 → 1, 2 → 2, 1 → {1: 1}, 2 → 3, 2 → 4 > 3 → return 2 at index 4; the last two are never read.
 */

const kids = [2, 2, 1, 1, 1, 2, 2];
const earlyKids = [2, 2, 1, 2, 2, 1, 1];

const spec: ScribbleSpec = {
  itemId: 'prep-arrays-find-majority-element',
  solution: {
    approachId: 'frequency-map',
    label: 'Frequency map',
    file: 'variants/frequency-map.go',
  },
  title: 'Majority element by tally',
  kicker: 'Seven kids, two teams, and a tally that stops once one team tops half',
  steps: [
    {
      id: 'story',
      label: 'King of the hill',
      title: 'Which team is bigger than half?',
      tone: 'teal',
      body: [
        'Seven kids line up for king of the hill. Each wears a team number on their shirt: 2, 2, 1, 1, 1, 2, 2.',
        'One team has **more than half** of all the kids — that is the [[pink|majority]]. Which team is it?',
      ],
      note: 'The problem promises a majority always exists.',
      scene: {
        kind: 'story',
        headline: 'One team has more than half the kids',
        props: [
          { icon: 'person', label: 'Seven kids', sub: '2 2 1 1 1 2 2', tone: 'teal', badge: '7' },
          { icon: 'mountain', label: 'One hill', sub: 'king of the hill', tone: 'orange' },
          { icon: 'crown', label: 'Majority team', sub: 'more than half', tone: 'pink' },
        ],
        arrows: [
          { from: 0, to: 1, label: 'charge!', tone: 'faint', dashed: true },
          { from: 1, to: 2, tone: 'faint', dashed: true },
        ],
        footer: 'This time: keep a count for every team.',
      },
    },
    {
      id: 'another-way',
      label: 'Another way',
      title: 'A brawl, or a tally?',
      tone: 'pink',
      body: [
        'The main way is a brawl on the hill: rivals knock each other off in pairs, and only two numbers are remembered.',
        'This way just [[green|counts]]: one count per team, plus 1 for every kid. The moment a team has **more than half**, stop — it must be the majority. Both are one walk, O(n), but the tally can need a count for [[orange|many teams]].',
      ],
      note: 'Same kids, same answer — the rule “more than half” is right there in the code.',
      scene: {
        kind: 'cards',
        headline: 'Two ways to find the big team',
        cards: [
          {
            title: 'King of hill',
            lines: ['rivals cancel in pairs', 'remember two numbers', 'the main way'],
            value: 'O(1) room',
            tone: 'blue',
            icon: 'mountain',
          },
          {
            title: 'Team tally',
            lines: ['a count for each team', 'add 1 for every kid', 'stop once one tops half'],
            value: 'O(n) room',
            tone: 'green',
            icon: 'book',
            wins: true,
          },
        ],
        footer: 'Here we follow the tally.',
      },
    },
    {
      id: 'half',
      label: 'More than half',
      title: 'How many kids is more than half?',
      tone: 'orange',
      body: [
        'Half of 7 is 3½. Go divides whole numbers and drops the ½, so the [[orange|threshold]] is 7 / 2 = **3**.',
        'A team wins when its count is **more than** 3 — that is, 4 kids. Exactly 3 is not enough.',
      ],
      note: 'threshold = len(nums) / 2, and the test is count > threshold.',
      scene: {
        kind: 'cards',
        headline: 'threshold = 7 / 2 = 3',
        cards: [
          {
            title: '3 kids of 7',
            lines: ['3 > 3? no', 'not more than half'],
            value: 'not yet',
            tone: 'red',
            icon: 'person',
          },
          {
            title: '4 kids of 7',
            lines: ['4 > 3? yes', 'more than half'],
            value: 'majority!',
            tone: 'green',
            icon: 'crown',
            wins: true,
          },
        ],
      },
    },
    {
      id: 'walk',
      label: 'Count the kids',
      title: 'Count kid by kid',
      tone: 'green',
      body: [
        'Walk the line once. Each kid adds 1 to their [[blue|team’s count]]. After every kid, ask: is this count more than 3?',
        'Team 1 gets all the way to 3 — not enough. Team 2 is the first to reach 4.',
      ],
      note: 'A team gets a count only when its first kid shows up.',
      scene: {
        kind: 'array',
        headline: 'Count each team; stop above 3',
        rows: [{ values: kids }],
        frames: [
          {
            hint: 'The tally starts empty. threshold = 7 / 2 = 3.',
            board: [{ label: 'threshold', value: '3', tone: 'orange' }],
          },
          {
            hint: 'The first kid is a 2: team 2’s count becomes 1. 1 > 3? No.',
            pointers: [{ at: 0, label: 'value', tone: 'green' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'team 2', value: '1', tone: 'blue' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Another 2: team 2 has 2. 2 > 3? No.',
            pointers: [{ at: 1, label: 'value', tone: 'green' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'team 2', value: '2', tone: 'blue' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'A 1 arrives: team 1 gets its first count. 1 > 3? No.',
            pointers: [{ at: 2, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'team 2', value: '2', tone: 'blue' },
              { label: 'team 1', value: '1', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Another 1: team 1 has 2. No.',
            pointers: [{ at: 3, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 3, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'team 2', value: '2', tone: 'blue' },
              { label: 'team 1', value: '2', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'A third 1: team 1 has 3. 3 > 3? No — exactly 3 is not more than half.',
            pointers: [{ at: 4, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 4, tone: 'orange', style: 'ring' },
            ],
            board: [
              { label: 'team 2', value: '2', tone: 'blue' },
              { label: 'team 1', value: '3', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
            say: { text: '3 is not more than 3 — keep going', tone: 'orange' },
          },
          {
            hint: 'A 2: team 2 has 3. Still no.',
            pointers: [{ at: 5, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'team 2', value: '3', tone: 'blue' },
              { label: 'team 1', value: '3', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'The last kid is a 2: team 2 has 4. 4 > 3 — yes! Stop.',
            pointers: [{ at: 6, label: 'value', tone: 'pink' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'orange', style: 'fill' },
              { from: 5, to: 6, tone: 'blue', style: 'fill' },
              { from: 6, tone: 'pink', style: 'ring' },
            ],
            board: [
              { label: 'team 2', value: '4', tone: 'blue' },
              { label: 'team 1', value: '3', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
            say: { text: 'return 2', tone: 'pink' },
          },
        ],
      },
    },
    {
      id: 'early',
      label: 'An early stop',
      title: 'Sometimes it stops early',
      tone: 'purple',
      body: [
        'Here the stop came at the very last kid. But if team 2’s kids arrive early — same seven kids, order 2, 2, 1, 2, 2, 1, 1 — the count hits 4 sooner.',
        'Then the walk stops and the last kids are [[purple|never even counted]].',
      ],
      note: 'The king-of-the-hill brawl always walks the whole line; the tally may finish sooner.',
      scene: {
        kind: 'array',
        headline: 'Same kids, team 2 arrives early',
        rows: [{ values: earlyKids }],
        frames: [
          {
            hint: 'Empty tally again. The threshold is still 3.',
            board: [{ label: 'threshold', value: '3', tone: 'orange' }],
          },
          {
            hint: 'The first kid is a 2: team 2 has 1.',
            pointers: [{ at: 0, label: 'value', tone: 'green' }],
            marks: [{ from: 0, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'team 2', value: '1', tone: 'blue' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Another 2: team 2 has 2.',
            pointers: [{ at: 1, label: 'value', tone: 'green' }],
            marks: [{ from: 0, to: 1, tone: 'blue', style: 'fill' }],
            board: [
              { label: 'team 2', value: '2', tone: 'blue' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'A 1: team 1 has 1.',
            pointers: [{ at: 2, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
            ],
            board: [
              { label: 'team 2', value: '2', tone: 'blue' },
              { label: 'team 1', value: '1', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'A 2: team 2 has 3. Not more than 3 yet.',
            pointers: [{ at: 3, label: 'value', tone: 'green' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 3, tone: 'blue', style: 'fill' },
            ],
            board: [
              { label: 'team 2', value: '3', tone: 'blue' },
              { label: 'team 1', value: '1', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
          },
          {
            hint: 'Another 2: team 2 has 4 > 3. Stop! The last two kids are never counted.',
            pointers: [{ at: 4, label: 'value', tone: 'pink' }],
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 2, tone: 'orange', style: 'fill' },
              { from: 3, to: 4, tone: 'blue', style: 'fill' },
              { from: 4, tone: 'pink', style: 'ring' },
              { from: 5, to: 6, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'team 2', value: '4', tone: 'blue' },
              { label: 'team 1', value: '1', tone: 'orange' },
              { label: 'threshold', value: '3', tone: 'orange' },
            ],
            say: { text: 'return 2 after five kids', tone: 'pink' },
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
        'Back to the first line. Team 2 was the first count to get past 3, so the answer is [[pink|team 2]] — the same team that won the brawl. Four 2s out of seven kids is more than half.',
      ],
      note: 'Answer: 2. The walk stops at count 4: threshold + 1, the first count past half.',
      scene: {
        kind: 'array',
        headline: 'Four of seven kids are team 2',
        rows: [{ values: kids }],
        frames: [
          {
            hint: 'Team 2: 4 of the 7 kids, more than the threshold 3.',
            marks: [
              { from: 0, to: 1, tone: 'blue', style: 'fill' },
              { from: 5, to: 6, tone: 'blue', style: 'fill' },
              { from: 2, to: 4, tone: 'faint', style: 'cross' },
            ],
            board: [
              { label: 'answer', value: '2', tone: 'pink' },
              { label: 'team 2', value: '4 of 7', tone: 'blue' },
            ],
            say: { text: '4 > 3 ✓', tone: 'green' },
          },
        ],
      },
    },
    {
      id: 'cost',
      label: 'How big a tally',
      title: 'One count for every team',
      tone: 'orange',
      body: [
        'The walk is O(n). The tally needs a count for every **different** team it meets. More than half the kids share one team, so at most about half can be on other teams — each might be a new team.',
      ],
      note: 'The brawl keeps two numbers, however many teams there are.',
      scene: {
        kind: 'growth',
        headline: 'Most counts the tally may hold',
        rows: [
          { left: '7 kids', right: 'at most 4 counts' },
          { left: '1,000 kids', right: 'at most 500 counts' },
          { left: '1 million kids', right: 'at most 500,000' },
        ],
        mood: 'worried',
        footer: 'King of the hill: always two numbers.',
      },
    },
    {
      id: 'code',
      label: 'Doodles → code',
      title: 'From doodles to Go',
      tone: 'blue',
      body: [
        'counts is the tally: a Go map from team number to how many kids so far. The threshold is half the line, rounded down.',
      ],
      note: 'The check runs right after each count goes up, so the walk can stop early.',
      scene: {
        kind: 'code',
        code: 'func findMajorityElement(nums []int) int {\n\tcounts := make(map[int]int, len(nums))\n\tthreshold := len(nums) / 2\n\tfor _, value := range nums {\n\t\tcounts[value]++\n\t\tif counts[value] > threshold {\n\t\t\treturn value\n\t\t}\n\t}\n\treturn 0\n}\n',
        notes: [
          {
            match: 'counts := make(map[int]int',
            note: 'the tally: a count per team',
            tone: 'green',
            role: 'setup',
            why: 'A count per team replaces the brawl: plainer, but it may hold a count for every different team.',
          },
          {
            match: 'threshold := len(nums) / 2',
            note: 'half the kids, rounded down',
            tone: 'orange',
            role: 'setup',
            why: 'Go drops the ½, so 7 / 2 is 3 — and "more than 3" means at least 4 kids.',
          },
          {
            match: 'for _, value := range nums',
            note: 'kids arrive one at a time',
            tone: 'teal',
            role: 'loop',
            why: 'One walk is enough, because the winner can be spotted the moment its count passes half.',
          },
          {
            match: 'counts[value]++',
            note: 'one more kid for this team',
            tone: 'blue',
            role: 'update',
            why: 'Each kid adds one to their own team’s count; other teams are untouched.',
          },
          {
            match: 'if counts[value] > threshold',
            note: 'more than half?',
            tone: 'orange',
            role: 'compare',
            why: 'Checking after every kid gives this method its early stop: team 2 wins the moment it reaches 4.',
          },
          {
            match: 'return value',
            note: 'yes: stop, this team wins',
            tone: 'pink',
            role: 'result',
            why: 'Only one team can have more than half, so the first to pass 3 is the answer — the rest need not be read.',
          },
          {
            match: 'return 0',
            note: 'never reached: a majority exists',
            tone: 'red',
            role: 'result',
            why: 'The problem promises a majority, so this line is only there because Go needs a return.',
          },
        ],
        cost: {
          time: 'one walk, maybe stopping early → O(n)',
          space: 'a count for every team seen → O(n)',
        },
      },
    },
  ],
};

export default spec;
