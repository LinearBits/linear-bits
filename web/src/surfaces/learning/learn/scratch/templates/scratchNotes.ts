import type { TemplateVariable } from '@linearbits/shared/templates';
import type { ScratchPadTemplate } from './scratchTemplateModel';

const TODAY: TemplateVariable = {
  key: 'date',
  label: 'Date',
  type: 'date',
  defaultValue: '@today',
};

const note = (
  definition: Omit<ScratchPadTemplate, 'payload' | 'category'> & {
    readonly name: string;
    readonly content: string;
  },
): ScratchPadTemplate => {
  const { name, content, ...template } = definition;
  return {
    ...template,
    category: 'note',
    payload: {
      type: 'markdown',
      codeLang: 'typescript',
      title: name,
      tags: (template.tags ?? []).slice(0, 2),
      content,
    },
  };
};

/**
 * A note is a list of blocks. Headings, lists, checkboxes, quotes and fenced
 * code become blocks; tables and bold marks would show as typed characters.
 */
export const NOTE_TEMPLATES: readonly ScratchPadTemplate[] = [
  note({
    id: 'lesson-notes',
    title: 'Lesson notes',
    description: 'Questions first, notes under them, and a summary you write without looking.',
    when: 'You are about to read, watch or listen.',
    tags: ['lesson', 'study', 'cornell'],
    variables: [
      { key: 'topic', label: 'Topic', placeholder: 'Consistent hashing' },
      {
        key: 'source',
        label: 'Lesson or book',
        placeholder: 'Chapter 6, pages 140 to 158',
        optional: true,
      },
      TODAY,
    ],
    name: '{{topic}}',
    content: `# {{topic}}
{{date}}{{#if source}}, from {{source}}{{/if}}

## Questions I want answered
- [ ] Which problem calls for {{topic}}?
- [ ] When would I choose something else?
- [ ]${' '}

## Notes
- The main idea in one line:
- The example that made it clear:
- A word I had to look up:

## Summary, written without looking
Three sentences. Close the page first.

## What I still cannot explain
- `,
  }),
  note({
    id: 'problem-write-up',
    title: 'Problem write-up',
    description: 'The sign you missed, the idea in words, the cost and a day to try it again.',
    when: 'You just finished a problem, right or wrong.',
    tags: ['problem', 'review', 'pattern'],
    variables: [
      { key: 'problem', label: 'Problem', placeholder: 'Merge Intervals' },
      {
        key: 'pattern',
        label: 'Pattern',
        placeholder: 'Sort, then sweep',
        options: [
          { value: 'Two pointers' },
          { value: 'Sliding window' },
          { value: 'Binary search' },
          { value: 'Graph search' },
          { value: 'Dynamic programming' },
          { value: 'Heap' },
          { value: 'Backtracking' },
        ],
      },
      {
        key: 'result',
        label: 'How it went',
        type: 'choice',
        defaultValue: 'help',
        options: [
          { value: 'alone', label: 'Solved it alone' },
          { value: 'help', label: 'Needed a hint' },
          { value: 'missed', label: 'Did not solve it' },
        ],
      },
      { key: 'again', label: 'Try again on', type: 'date', defaultValue: '@today+7d' },
    ],
    name: '{{problem}}',
    content: `# {{problem}}
Pattern: {{pattern}}
Try again on {{again}}

## What it asks, in my words

## The sign that points to {{pattern}}
{{#if result is "alone"}}What did I notice first?{{else}}Which word in the problem should have told me?{{/if}}

## The idea
1. First,
2. Then,
3. Stop when

## Cost
- Time: O( ) because
- Memory: O( ) because
{{#if result is "missed"}}
## Where I got stuck
- I tried:
- It failed because:
- Next time I will:
{{/if}}
## Cases to test
- [ ] Empty input
- [ ] One item
- [ ] Repeated values
- [ ] The largest size allowed`,
  }),
  note({
    id: 'plain-words',
    title: 'Explain it in plain words',
    description: 'Teach it to someone new, find the gap, and fix only that.',
    when: 'You think you understand it and want to be sure.',
    tags: ['feynman', 'teach', 'understanding'],
    variables: [
      { key: 'concept', label: 'Idea', placeholder: 'Database indexes' },
      {
        key: 'listener',
        label: 'Who you explain it to',
        defaultValue: 'a new teammate',
        options: [
          { value: 'a new teammate' },
          { value: 'my manager' },
          { value: 'a ten-year-old' },
        ],
      },
    ],
    name: '{{concept}} in plain words',
    content: `# {{concept}}, explained to {{listener}}

## First try
No words that {{listener}} would not know.

## Where I slowed down
- [ ] A step I skipped:
- [ ] A word I used without explaining:
- [ ] A “because” I could not finish:

## An example with real numbers

## Second try, shorter

## Where the comparison stops being true
> Every picture leaves something out. Write what this one leaves out.`,
  }),
  note({
    id: 'system-design-notes',
    title: 'System design notes',
    description: 'The order to talk in, with the numbers worked out on the page.',
    when: 'You are practicing a design question or preparing for one.',
    tags: ['system-design', 'interview', 'architecture'],
    variables: [
      { key: 'system', label: 'System', placeholder: 'Photo sharing app' },
      { key: 'users', label: 'Users each day', placeholder: '10 million', optional: true },
      {
        key: 'shape',
        label: 'Mostly',
        type: 'choice',
        defaultValue: 'reads',
        options: [
          { value: 'reads', label: 'Reads' },
          { value: 'writes', label: 'Writes' },
          { value: 'live', label: 'Live updates' },
        ],
      },
    ],
    name: '{{system}} design',
    content: `# {{system}}

## Ask first
- [ ] Who uses it, and what do they do most?
- [ ] What can we leave out?
- [ ] How fast must it feel? How stale can it be?

## Numbers
- Users each day: {{#if users}}{{users}}{{else}}ask{{/if}}
- Requests a second, on average and at the peak:
- Size of one record, and growth in a year:

## API
1.${' '}
2.${' '}

## Data
- What we store:
- How we look it up:
- The key that splits it:

## Main path
{{#if shape is "reads"}}Most traffic reads. Where does the cache sit, and what makes it wrong?{{else}}{{#if shape is "writes"}}Most traffic writes. What can wait in a queue, and what must be saved before we answer?{{else}}People expect live updates. How does a change reach everyone who is looking, and what happens when they reconnect?{{/if}}{{/if}}

## The hard part, in depth

## What breaks
- One server stops:
- The database is slow:
- Traffic grows ten times:

## What I would do next with more time`,
  }),
  note({
    id: 'debugging-log',
    title: 'Debugging log',
    description: 'One guess at a time, with what you saw. Stops you from going in circles.',
    when: 'You have been on the same bug for ten minutes.',
    tags: ['debug', 'bug', 'log'],
    variables: [
      { key: 'bug', label: 'Bug', placeholder: 'Totals are wrong after a refund' },
      { key: 'expected', label: 'Should happen', placeholder: 'The total goes down by the refund' },
      { key: 'actual', label: 'Happens', placeholder: 'The total stays the same' },
      { key: 'started', label: 'Started at', type: 'time', defaultValue: '@now' },
    ],
    name: 'Bug: {{bug}}',
    content: `# {{bug}}
Started at {{started}}

- Should happen: {{expected}}
- Happens: {{actual}}

## Make it happen every time
1.${' '}
2.${' '}

## What changed just before it broke
-${' '}

## Guesses
- [ ] Guess: . Check: . Saw:
- [ ] Guess: . Check: . Saw:
- [ ] Guess: . Check: . Saw:

## The cause, in one sentence

## Before I close this
- [ ] A test fails without the fix
- [ ] I looked for the same mistake in other places
- [ ] I wrote down the clue I should have seen first`,
  }),
  note({
    id: 'code-review-list',
    title: 'Code review checklist',
    description: 'What to look for, in the order that finds the most.',
    when: 'You are about to review a change, or your own before you send it.',
    tags: ['code-review', 'checklist'],
    variables: [
      { key: 'change', label: 'Change', placeholder: 'Add refunds to checkout' },
      {
        key: 'area',
        label: 'It touches',
        type: 'choice',
        defaultValue: 'server',
        options: [
          { value: 'server', label: 'Server code' },
          { value: 'screen', label: 'A screen' },
          { value: 'data', label: 'Stored data' },
        ],
      },
    ],
    name: 'Review: {{change}}',
    content: `# {{change}}

## Before the code
- [ ] I can say in one sentence what this change is for
- [ ] It does one thing

## Does it work?
- [ ] Empty, missing and very large input
- [ ] The same request sent twice
- [ ] What the person sees when it fails
{{#if area is "server"}}- [ ] Someone without permission is refused
- [ ] A slow service has a time limit
- [ ] Nothing private is written to the logs{{else}}{{#if area is "screen"}}- [ ] Every action works from the keyboard
- [ ] Loading, empty and error states are there
- [ ] It fits on a phone{{else}}- [ ] Old rows still load after the change
- [ ] The change can be undone
- [ ] A large table is not locked while it runs{{/if}}{{/if}}

## Will we understand it in a year?
- [ ] Names say what things are
- [ ] A test would fail if this broke

## Comments to leave
- Must fix:
- Would be better:
- Nice work on:`,
  }),
  note({
    id: 'weekly-review',
    title: 'Weekly review',
    description: 'What moved, what slipped and three things for next week.',
    when: 'The week is ending.',
    tags: ['weekly', 'review', 'plan'],
    variables: [
      { key: 'week', label: 'Week of', type: 'date', defaultValue: '@weekStart' },
      {
        key: 'goal',
        label: 'What you are working toward',
        placeholder: 'A backend job by spring',
        remember: true,
        optional: true,
      },
    ],
    name: 'Week of {{week | date:short}}',
    content: `# Week of {{week}}
{{#if goal}}Working toward: {{goal}}
{{/if}}
## What moved
-${' '}

## What slipped, and why
-${' '}

## What I learned that I want to keep
-${' '}

## Next week, three things only
1.${' '}
2.${' '}
3.${' '}

## One thing I will stop doing
-${' '}`,
  }),
  note({
    id: 'interview-debrief',
    title: 'After an interview',
    description: 'Write down the questions while you remember them, and what to send next.',
    when: 'The call just ended.',
    tags: ['interview', 'debrief', 'job-search'],
    variables: [
      { key: 'company', label: 'Company', placeholder: 'Northwind' },
      { key: 'role', label: 'Role', placeholder: 'Backend Engineer' },
      {
        key: 'round',
        label: 'Round',
        placeholder: 'Coding',
        options: [
          { value: 'First call' },
          { value: 'Coding' },
          { value: 'System design' },
          { value: 'Behavioral' },
          { value: 'Final' },
        ],
      },
      TODAY,
    ],
    name: '{{company}}: {{round}}',
    content: `# {{company}}, {{role}}
{{round}}, {{date}}

## What they asked
1.${' '}
2.${' '}
3.${' '}

## What went well
-${' '}

## An answer I would change
- I said:
- Better:

## What I learned about the team
-${' '}

## Next
- [ ] Send a thank-you message today
- [ ] Answer anything I said I would find out
- [ ] Ask when to expect news, if they did not say
- [ ] Practice:`,
  }),
  note({
    id: 'meeting-notes',
    title: 'Meeting notes',
    description: 'Decisions and who does what, not everything that was said.',
    when: 'You are taking notes for the group.',
    tags: ['meeting', 'decisions', 'actions'],
    variables: [
      { key: 'meeting', label: 'Meeting', placeholder: 'Checkout planning' },
      TODAY,
      { key: 'people', label: 'Who is there', placeholder: 'Sam, Priya, Leo', optional: true },
      { key: 'purpose', label: 'We leave with', placeholder: 'A date for the first release' },
    ],
    name: '{{meeting}}, {{date | date:short}}',
    content: `# {{meeting}}
{{date}}{{#if people}}, with {{people}}{{/if}}

> We are here to leave with: {{purpose}}

## Decided
-${' '}

## To do
- [ ] Who: . What: . By:
- [ ] Who: . What: . By:

## Still open
- Question: . Who finds out:

## Put aside for another day
-${' '}`,
  }),
  note({
    id: 'decision-note',
    title: 'Decision note',
    description: 'Why you chose it, what you gave up and when to look at it again.',
    when: 'You made a choice that someone will question later.',
    tags: ['decision', 'trade-off', 'architecture'],
    variables: [
      { key: 'decision', label: 'Decision', placeholder: 'Use one database for all services' },
      { key: 'other', label: 'Main alternative', placeholder: 'One database for each service' },
      TODAY,
      { key: 'revisit', label: 'Look again on', type: 'date', defaultValue: '@today+3m' },
    ],
    name: 'Decision: {{decision}}',
    content: `# {{decision}}
{{date}}

## What made us decide now

## What we chose
{{decision}}, instead of: {{other}}

## Why
1.${' '}
2.${' '}

## What we give up
-${' '}

## What would change our mind
-${' '}

## Look at it again
On {{revisit}}, or sooner if something in the list above happens.`,
  }),
  note({
    id: 'talk-or-paper',
    title: 'Paper or talk notes',
    description: 'What they claim, how they know, and what you will try.',
    when: 'You are reading a paper or watching a talk.',
    tags: ['paper', 'talk', 'research'],
    variables: [
      { key: 'title', label: 'Title', placeholder: 'The Tail at Scale' },
      { key: 'author', label: 'By', placeholder: 'Dean and Barroso', optional: true },
      {
        key: 'link',
        label: 'Link',
        type: 'url',
        placeholder: 'https://example.com/paper',
        optional: true,
      },
    ],
    name: '{{title}}',
    content: `# {{title}}
{{#if author}}By {{author}}{{/if}}
{{#if link}}{{link}}{{/if}}

## The claim, in one sentence

## How they know
- What they measured:
- What they compared it with:
- What they did not test:

## The figure or example that matters

## My doubts
-${' '}

## What I will try because of this
- [ ]${' '}`,
  }),
  note({
    id: 'mistake-log',
    title: 'Mistake log',
    description: 'One line for each mistake and the habit that prevents it.',
    when: 'You keep losing points on the same small things.',
    tags: ['mistakes', 'habits', 'practice'],
    variables: [
      { key: 'subject', label: 'Practicing', placeholder: 'Timed coding problems' },
      TODAY,
    ],
    name: 'Mistakes: {{subject}}',
    content: `# Mistakes: {{subject}}
Started {{date}}. Read this for one minute before each session.

## Reading the problem
- [ ] I missed a limit in the problem. Now I write the limits down first.

## Writing the code
- [ ] I was off by one at the end of a loop. Now I say what the index points to.

## Checking
- [ ] I did not run the empty case. Now it is always my first test.

## New ones
- [ ]${' '}

## Gone for two weeks
Move a line here when you have not made that mistake for two weeks.`,
  }),
];
