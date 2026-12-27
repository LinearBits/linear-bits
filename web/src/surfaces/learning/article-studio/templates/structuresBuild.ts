import { articleStructure, callout, code } from './articleStructure';
import { ALGORITHM_SOURCES, AUDIENCE, CONCEPT, LEVEL, SYSTEM_SOURCES } from './articleVariables';

export const BUILD_STRUCTURES = [
  articleStructure({
    id: 'algorithm-walkthrough',
    title: 'Algorithm walkthrough',
    description: 'From the slow answer to the fast one, by finding the work that repeats.',
    when: 'A problem has an obvious slow solution and a clever fast one.',
    category: 'build',
    tags: ['algorithm', 'complexity', 'invariant', 'interview', 'code'],
    variables: [
      { ...CONCEPT, label: 'Technique', placeholder: 'sliding window' },
      {
        key: 'example_input',
        label: 'Example input',
        placeholder: 'nums = [2, 1, 5, 1, 3, 2], k = 3',
        help: 'Small enough to trace by hand. The whole article uses it.',
      },
      {
        key: 'slow_cost',
        label: 'Slow version costs',
        placeholder: 'O(n²)',
        options: [
          { value: 'O(n²)' },
          { value: 'O(n³)' },
          { value: 'O(2ⁿ)' },
          { value: 'O(n × k)' },
        ],
      },
      {
        key: 'fast_cost',
        label: 'Fast version costs',
        placeholder: 'O(n)',
        options: [
          { value: 'O(n)' },
          { value: 'O(n log n)' },
          { value: 'O(log n)' },
          { value: 'O(n × m)' },
        ],
      },
      AUDIENCE,
      LEVEL,
      ALGORITHM_SOURCES,
    ],
    article: {
      title: '{{concept | capitalize}}: from {{slow_cost}} to {{fast_cost}}',
      dek: 'Find the work the slow version repeats, keep the one fact that replaces it, and walk the input once.',
      question: 'Which single fact lets {{concept}} skip work without ever missing the answer?',
      bigIdea:
        'One fact makes {{concept}} fast: it is kept up to date instead of being worked out again for every item.',
      category: 'Algorithms & data structures',
      tags: 'algorithms, complexity, {{concept | slug}}',
      lead: 'leo',
      support: ['tya', 'ness'],
    },
    hook: [
      'Take this input: <code>{{example_input}}</code>. You could solve it by hand in a minute. Watch what your eyes do while you solve it.',
      'They do not start over for every number. The slow program does. That difference is the whole article.',
      '{{#if audience}}Written for {{audience}}.{{/if}}',
    ],
    shortAnswer:
      'The slow version costs {{slow_cost}} because it redoes the same work. With {{concept}}, you keep one fact as you go and pay {{fast_cost}}.',
    sections: [
      {
        heading: 'The slow way, on one small input',
        room: {
          name: 'Long shelf archive',
          setting: 'archive',
          cast: 'leo',
          with: 'tya',
          interaction: 'Tya adds one box to the shelf and points back to the very first one.',
          action: 'walks the whole shelf again each time one more box is added.',
          probe: 'How many times has Leo passed the first box?',
          meaning: 'The slow version is correct. It is slow because it starts over.',
          next: 'The worn path along the shelf shows exactly where the repeated steps are.',
        },
        body: [
          'Start with the version anyone would write first. It is right, and it is easy to check.',
          '~ Trace it on <code>{{example_input}}</code>. Count the steps out loud, one line for each pass.',
          'On a small input nobody notices. Double the input, and you start to feel {{slow_cost}}.',
        ],
      },
      {
        heading: 'The work we keep repeating',
        room: {
          name: 'Two paths study',
          setting: 'study',
          cast: 'leo',
          action: 'lays the last path next to the new one and finds the same steps in both.',
          probe: 'Which steps are only in the new path?',
          meaning: 'Two passes that overlap are one pass and a small change.',
          next: 'The few new steps suggest keeping something from the last walk.',
        },
        body: [
          'Put two passes in a row, one above the other. Most of the lines are the same.',
          '~ Mark the lines that repeat. What is left is the only new work.',
          '{{#if level is "beginner"}}~ Use two colors, or two columns, so the overlap is easy to see.{{/if}}',
        ],
      },
      {
        heading: 'The one fact worth keeping',
        room: {
          name: 'Brass tag workshop',
          setting: 'workshop',
          cast: 'tya',
          with: 'leo',
          interaction: 'Leo reaches for a box without a tag, and Tya closes its lid.',
          action: 'clips a brass tag on the only box that can still win.',
          probe: 'Why is it safe to forget the boxes without a tag?',
          meaning:
            'The tag is a fact that stays true after every step. It replaces the whole earlier walk.',
          next: 'With the tag in place, the shelf needs to be walked only once.',
        },
        body: [
          'Say the fact in one sentence that is true before each step and still true after it.',
          '~ Write that sentence here. Start with “At every step, we know”.',
          'Then say why the things you throw away can never matter later. This is the part people skip, and it is the part that proves the answer.',
          callout(
            'myth',
            'Common trap',
            'Updating the fact after reading the answer. The order of those two lines decides whether the first item is counted.',
          ),
        ],
      },
      {
        heading: 'Walk it once',
        room: {
          name: 'One way gallery',
          setting: 'gallery',
          cast: 'leo',
          action: 'walks the shelf a single time, moving the tag along and never turning back.',
          probe: 'Where does the tag sit when Leo reaches the end?',
          meaning:
            'One pass is enough, because the tag already holds what the other passes were for.',
          next: 'The walk ends. The last room proves that it always will.',
        },
        body: [
          'Here is the shape of the loop, before any language gets in the way.',
          code('python', [
            'fact = start_value',
            'for item in items:',
            '    fact = update(fact, item)',
            '    fact = drop_what_cannot_win(fact)',
            '    answer = better_of(answer, fact)',
          ]),
          '~ Replace this with the real code. Then trace <code>{{example_input}}</code> in a table: the item, the fact and the answer so far.',
        ],
      },
      {
        heading: 'Why it has to finish',
        room: {
          name: 'Ticket observatory',
          setting: 'observatory',
          cast: 'leo',
          with: 'ness',
          interaction: 'Ness collects each ticket and never gives one back.',
          action: 'hands in one ticket for every box until none are left.',
          probe: 'How many tickets can Leo hand in?',
          meaning:
            'Each item comes in once and leaves at most once, so the total work has a ceiling.',
          next: 'The empty hand closes the argument: {{slow_cost}} became {{fast_cost}} because nothing is paid for twice.',
        },
        body: [
          'A loop inside a loop is not always {{slow_cost}}. Count the items, not the loops.',
          '~ Say how often one item can be touched. Multiply by the number of items. That is the bound.',
          '{{#if level is "advanced"}}~ Add the memory cost, and an input that reaches the worst case.{{/if}}',
        ],
      },
    ],
    remember: [
      'Look for the work that two passes share.',
      'Keep one fact that is true after every step.',
      'Each item enters once and leaves once, so the cost is {{fast_cost}}.',
    ],
    tryIt:
      'Cover the code. Write the one-sentence fact from memory, then rebuild the loop from that sentence alone.',
  }),
  articleStructure({
    id: 'worked-example',
    title: 'One example, start to finish',
    description:
      'Teach the whole idea with a single small case that the reader works through with you.',
    when: 'Definitions have not helped and people need to see it happen.',
    category: 'build',
    tags: ['example', 'step by step', 'trace', 'beginner'],
    variables: [
      { ...CONCEPT, placeholder: 'a Bloom filter' },
      {
        key: 'example',
        label: 'The example',
        placeholder: 'adding three user names to a filter with 16 bits',
        help: 'Small numbers, real names, and one moment that surprises.',
      },
      AUDIENCE,
      LEVEL,
      ALGORITHM_SOURCES,
    ],
    article: {
      title: '{{concept | capitalize}}, worked by hand',
      dek: 'One small example, done slowly enough that you can do the next one yourself.',
      question: 'What happens at each step of one small example of {{concept}}?',
      bigIdea:
        'Work one example of {{concept}} by hand and the general rule stops needing to be memorized.',
      category: 'Algorithms & data structures',
      tags: 'worked example, {{concept | slug}}',
      lead: 'ness',
      support: ['link', 'tya'],
    },
    hook: [
      'Get a pen. We are going to do one thing: {{example}}.',
      'No theory until the example is finished. Then the theory will be one sentence long.',
      '{{#if audience}}This is for {{audience}}.{{/if}}',
    ],
    shortAnswer:
      'By the end you will have done {{example}} by hand, and you will be able to explain {{concept}} without looking.',
    sections: [
      {
        heading: 'Set the table',
        room: {
          name: 'Empty tray study',
          setting: 'study',
          cast: 'ness',
          action: 'puts three tokens beside an empty tray and pushes the rest of the box away.',
          probe: 'Why only three?',
          meaning: 'A good example is as small as it can be and still have something happen.',
          next: 'The first token is already in hand.',
        },
        body: [
          'Here is everything we start with. Copy it down.',
          '~ Draw the starting state. Label every part, and leave out what will not be used.',
        ],
      },
      {
        heading: 'The first step, where nothing goes wrong',
        room: {
          name: 'Covered tray hall',
          setting: 'hall',
          cast: 'ness',
          with: 'link',
          interaction: 'Link covers the tray with one hand and asks where the token will land.',
          action: 'names a place out loud before letting go of the first token.',
          probe: 'Where would you put it?',
          meaning: 'Guessing first makes the step yours. Then the answer has something to correct.',
          next: 'The first token sits still. The second one will not be so easy.',
        },
        body: [
          'Before you read on, say what happens to the first item.',
          '~ Show the state after the first step. Change only what changed.',
          '{{#if level is "beginner"}}~ Spell out the arithmetic, even when it looks obvious.{{/if}}',
        ],
      },
      {
        heading: 'The second step, where it gets interesting',
        room: {
          name: 'Crowded tray workshop',
          setting: 'workshop',
          cast: 'ness',
          with: 'link',
          interaction:
            'Link lifts the first token to make room, and Ness sets it down one place over.',
          action: 'brings the second token to a place that is already taken.',
          probe: 'Who has to move, and who decides?',
          meaning: 'You see the rule behind {{concept}} when two things want the same place.',
          next: 'The rule has been used once. The last token checks that it was not luck.',
        },
        body: [
          'This is the step the example was chosen for.',
          '~ Slow down here. Show the state before, the choice, and the state after.',
          callout(
            'note',
            'If you guessed wrong',
            'Good. Go back one step and find the line where your picture and this one part ways.',
          ),
        ],
      },
      {
        heading: 'The last step and the result',
        room: {
          name: 'Lifted cover gallery',
          setting: 'gallery',
          cast: 'link',
          with: 'ness',
          interaction: 'Ness keeps both hands behind the back while Link reads the tray out loud.',
          action: 'lifts the cover and reads the finished tray without touching it.',
          probe: 'Could you have known the result after two tokens?',
          meaning: 'The result is not new. It is what the rule had already decided.',
          next: 'The finished tray becomes the pattern for one with new numbers.',
        },
        body: [
          '~ Show the final state and read the answer from it.',
          'Now the theory, as promised, in one sentence.',
          '~ Write the general rule. It should sound like a description of what the reader has already done.',
        ],
      },
      {
        heading: 'Your turn',
        room: {
          name: 'Second tray study',
          setting: 'study',
          cast: 'ness',
          with: 'tya',
          interaction: 'Tya takes the new tray and slides the finished one out of sight.',
          action: 'hands over a second tray with new tokens and no instructions.',
          probe: 'What is the first thing you do?',
          meaning: 'An example is learned when the next one can be done without it.',
          next: 'The new tray sends the reader back to the opening question, this time holding the pen.',
        },
        body: [
          'Same steps, new numbers. The answer is at the end of this section, so cover it.',
          '~ Give one more input, and one that breaks the pattern on purpose.',
          '~ Answer: put it here, on its own line.',
        ],
      },
    ],
    remember: [
      'Start with three items, not thirty.',
      'The rule shows itself when two things want the same place.',
      'If you can do the second example alone, you know {{concept}}.',
    ],
    tryIt:
      'Tomorrow, do the first example again on blank paper. Check it only when you are finished.',
  }),
  articleStructure({
    id: 'build-from-scratch',
    title: 'Build a small version',
    description:
      'Write the smallest thing that works, break it, and add only what the break asks for.',
    when: 'The real tool is too big to read, and building it teaches more.',
    category: 'build',
    tags: ['project', 'from scratch', 'code', 'tutorial'],
    variables: [
      {
        ...CONCEPT,
        label: 'What we build',
        placeholder: 'key-value store',
        help: 'Leave out “a” and “an”.',
      },
      {
        key: 'first_version',
        label: 'Smallest version that works',
        placeholder: 'a dictionary that writes every change to a file',
      },
      {
        key: 'first_break',
        label: 'What breaks it first',
        placeholder: 'the program stops halfway through a write',
      },
      {
        key: 'language',
        label: 'Language',
        type: 'choice',
        defaultValue: 'python',
        options: [
          { value: 'python', label: 'Python' },
          { value: 'java', label: 'Java' },
          { value: 'go', label: 'Go' },
          { value: 'typescript', label: 'TypeScript' },
        ],
      },
      AUDIENCE,
      LEVEL,
      SYSTEM_SOURCES,
    ],
    article: {
      title: 'Build your own {{concept}}',
      dek: 'Start with {{first_version}}. Let each failure tell you what to add next.',
      question:
        'How small can a working {{concept}} be, and what does each failure force you to add?',
      bigIdea:
        'In a real {{concept}}, every part answers something that broke, so build the breaks in order and the design explains itself.',
      category: 'Systems & mechanisms',
      tags: 'build it yourself, {{language | label}}',
      lead: 'tya',
      support: ['leo', 'bruno'],
    },
    hook: [
      'The real thing has thousands of files. Ours starts with {{first_version}}.',
      'It will be wrong in useful ways. Each time it breaks, we add the one part that would have saved us.',
      'The code is in {{language | label}}.{{#if audience}} It is written for {{audience}}.{{/if}}',
    ],
    shortAnswer:
      'Begin with {{first_version}}. It fails when {{first_break}}. The fix for that failure is the first part you will find in every real {{concept}}.',
    sections: [
      {
        heading: 'The smallest version that works',
        room: {
          name: 'One box workshop',
          setting: 'workshop',
          cast: 'tya',
          action: 'lays a board across one box and stands a cup on it.',
          probe: 'Is this a table?',
          meaning: 'The first version only has to do the job once.',
          next: 'The cup is standing. Somebody has to lean on the corner.',
        },
        body: [
          'Our first version is {{first_version}}. It fits on one screen.',
          code('plaintext', [
            'open the store',
            'put a value under a name',
            'read it back',
            'close the store, open it again, and read it once more',
          ]),
          '~ Replace the outline with the code. Keep the last line as your first test.',
        ],
      },
      {
        heading: 'Break it on purpose',
        room: {
          name: 'Leaning corner hall',
          setting: 'hall',
          cast: 'leo',
          with: 'tya',
          interaction: 'Leo leans on the corner while Tya keeps both hands off the cup.',
          action: 'presses one finger on the loose corner, and the cup slides away.',
          probe: 'What would have kept the cup still?',
          meaning: 'A failure you cause yourself is the cheapest one you will ever study.',
          next: 'The mark where the board tipped shows where the next box goes.',
        },
        body: [
          'Now make {{first_break}}. Do it by hand, on purpose, and look at what is left.',
          '~ Show the exact output or file after the failure. Point at the part that is wrong.',
        ],
      },
      {
        heading: 'Add the one part it was missing',
        room: {
          name: 'Second box workshop',
          setting: 'workshop',
          cast: 'tya',
          action: 'slides a second box under the corner that tipped, and nothing else.',
          probe: 'Why not add four?',
          meaning: 'Add what the failure asked for. Anything more is a guess.',
          next: 'The table stands. It has only met a finger so far.',
        },
        body: [
          'There is one change that would have saved us.',
          '~ Show only the lines you add or change. Say which failure each one answers.',
          'Run the same break again. It should end differently.',
          '{{#if level is "advanced"}}~ Name what this part costs on every write, even when nothing fails.{{/if}}',
        ],
      },
      {
        heading: 'Test it the way the world will',
        room: {
          name: 'Heavy guest hall',
          setting: 'hall',
          cast: 'bruno',
          with: 'tya',
          interaction: 'Tya lies on the floor and watches the boxes while Bruno settles in.',
          action: 'sits down on the table without asking whether it will hold.',
          probe: 'Which part will give first?',
          meaning: 'Users do not lean carefully. A test should not either.',
          next: 'The bent board is the honest limit of our version.',
        },
        body: [
          '1. Run it with a thousand times more data than you planned for.',
          '2. Run two copies at the same moment.',
          '3. Stop it in the middle of the slowest step.',
          '~ Report what happened each time, with the numbers. Leave in the one that failed.',
        ],
      },
      {
        heading: 'What the real ones add',
        room: {
          name: 'Furniture gallery',
          setting: 'gallery',
          cast: 'tya',
          with: 'leo',
          interaction: 'Leo opens a drawer, and Tya finds the same two boxes inside the frame.',
          action: 'opens a door to a room full of finished tables with drawers and wheels.',
          probe: 'Which of these parts do you now understand without being told?',
          meaning:
            'Take our version, add more answers to more failures, and you have a real {{concept}}.',
          next: 'The familiar boxes inside the finished table answer the opening question.',
        },
        body: [
          'Open the documentation of a real one now. The words will look different than they did this morning.',
          '- <strong>We built:</strong> the parts named in this article.',
          '- <strong>They add:</strong> answers to failures we did not reach.',
          '~ Name three of those parts and the failure behind each one.',
        ],
      },
    ],
    remember: [
      'Start with {{first_version}}.',
      'Break it yourself before you add anything.',
      'Each part you add should name the failure it answers.',
    ],
    tryIt:
      'Delete the part you added last. Run the break again and explain what you see before you put it back.',
  }),
];
