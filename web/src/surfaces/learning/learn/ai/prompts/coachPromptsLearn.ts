import type { CoachPrompt } from './coachPromptModel';
import { CODE, DIFFICULTY, GOAL, LANGUAGE, LEVEL, PROBLEM, TOPIC } from './coachPromptVariables';

export const LEARN_PROMPTS: readonly CoachPrompt[] = [
  {
    id: 'explain-simply',
    title: 'Explain it simply',
    description: 'A plain explanation with one everyday picture, then the exact version.',
    when: 'You have read about it and it still has not clicked.',
    category: 'understand',
    tags: ['concept', 'beginner', 'eli5', 'definition'],
    variables: [TOPIC, LEVEL],
    payload: {
      prompt: `Explain {{topic}} to me.

{{#if level is "none"}}I am new to it, so explain every term the first time you use it.{{else}}{{#if level is "most"}}I use it often. Skip the basics and go to the part people get wrong.{{else}}I know the basics, but I could not explain it to someone else.{{/if}}{{/if}}

1. Start with one everyday picture.
2. Give the exact version in two or three sentences.
3. Say where the picture stops being true.

End with one question that checks whether I understood. Wait for my answer before you go on.`,
    },
  },
  {
    id: 'trace-example',
    title: 'Trace one small example',
    description: 'Step through a single input in a table, one change at a time.',
    when: 'You know the rule and cannot see it move.',
    category: 'understand',
    tags: ['trace', 'dry run', 'table', 'step by step'],
    variables: [
      { ...TOPIC, label: 'Algorithm or idea', placeholder: 'quickselect' },
      { key: 'example', label: 'Input', placeholder: 'nums = [7, 2, 9, 4], k = 2', optional: true },
    ],
    payload: {
      prompt: `Trace {{topic}} on {{#if example}}this input: {{example}}{{else}}one small input that you choose. Pick one where something interesting happens{{/if}}.

Show it as a table with one row for each step: what we look at, what changes, and why.
Stop at the step that matters most and ask me what happens next before you show it.`,
    },
  },
  {
    id: 'compare-two',
    title: 'Compare two things',
    description: 'Same job for both, what each one costs, and the question that decides.',
    when: 'You keep mixing two ideas up, or cannot choose.',
    category: 'understand',
    tags: ['versus', 'difference', 'trade-off', 'choose'],
    variables: [
      { key: 'first', label: 'First', placeholder: 'breadth-first search' },
      { key: 'second', label: 'Second', placeholder: 'depth-first search' },
      {
        key: 'situation',
        label: 'Your situation',
        placeholder: 'finding the shortest path in a maze',
        optional: true,
      },
    ],
    payload: {
      prompt: `Compare {{first}} and {{second}}.

Give both of them the same small job{{#if situation}}: {{situation}}{{/if}}. Show what each one does, what it costs in time and memory, and the case where it is the wrong choice.

Finish with one question I can ask myself to pick between them.`,
    },
  },
  {
    id: 'why-correct',
    title: 'Show me why it is correct',
    description: 'The fact that stays true after every step, checked at the start, middle and end.',
    when: 'It passes the tests and you cannot say why.',
    category: 'understand',
    tags: ['proof', 'invariant', 'correctness'],
    variables: [
      {
        ...TOPIC,
        label: 'Algorithm',
        placeholder: 'the two-pointer solution to container with most water',
      },
    ],
    payload: {
      prompt: `Help me see why {{topic}} gives the right answer.

Do not start with a formal proof. First ask me what I think stays true after every step.
Then help me turn my answer into one clear sentence, and check it before the first step, after one step, and at the end.
If my sentence is wrong, show me the smallest input that breaks it.`,
    },
  },
  {
    id: 'mental-picture',
    title: 'Give me a picture to remember',
    description: 'One place, one object and one action that bring the idea back later.',
    when: 'You understood it last week and it is gone today.',
    category: 'understand',
    tags: ['memory', 'mnemonic', 'recall', 'palace'],
    variables: [TOPIC],
    payload: {
      prompt: `Help me remember {{topic}}.

Build one scene in one place, with a person who does one clear thing to an object. The action has to match how {{topic}} works, not only its name.
Then tell me which part of the scene stands for which part of the idea, and what the scene leaves out.

After that, ask me to describe the scene back to you without looking.`,
    },
  },
  {
    id: 'quiz-me',
    title: 'Quiz me, one question at a time',
    description: 'Short questions that get harder, with feedback after each answer.',
    when: 'You want to know what you know.',
    category: 'practice',
    tags: ['quiz', 'test', 'recall', 'questions'],
    variables: [
      TOPIC,
      DIFFICULTY,
      {
        key: 'count',
        label: 'Questions',
        type: 'number',
        defaultValue: '5',
        options: [{ value: '3' }, { value: '5' }, { value: '10' }],
      },
    ],
    payload: {
      prompt: `Quiz me on {{topic}} with {{count}} questions at {{difficulty}} difficulty.

Ask one question and wait. After my answer, say what was right, what was missing, and ask the next one. Make the next one harder if I was right and easier if I was not.
Mix the kinds: predict an output, find a mistake, explain a choice.

At the end, tell me the one thing to review first.`,
    },
  },
  {
    id: 'next-problem',
    title: 'Pick my next problem',
    description: 'Looks at what you have practiced and picks one problem with a reason.',
    when: 'You have time to practice and no idea where to start.',
    category: 'practice',
    tags: ['recommend', 'problem', 'progress', 'choose'],
    variables: [
      { ...TOPIC, optional: true, placeholder: 'graphs', sources: undefined },
      DIFFICULTY,
      GOAL,
    ],
    payload: {
      prompt: `Pick one problem for me to practice now.

My goal is to {{goal}}. I want something at {{difficulty}} difficulty{{#if topic}} on {{topic}}{{/if}}.
Look at my learning progress first. Prefer something I got wrong or have not seen for a while over something I already know.

Give me one problem and one sentence on why it is the right one today. Do not explain how to solve it.`,
    },
  },
  {
    id: 'hint-ladder',
    title: 'Give me hints, not the answer',
    description: 'One hint at a time, from a nudge to the key idea. You decide when to stop.',
    when: 'You are stuck and want to finish it yourself.',
    category: 'practice',
    tags: ['hint', 'stuck', 'help'],
    variables: [
      PROBLEM,
      {
        key: 'tried',
        label: 'What you tried',
        type: 'longText',
        placeholder:
          'I tried checking every substring. It works, but it is too slow for long strings.',
      },
    ],
    payload: {
      prompt: `I am working on {{problem}}. Do not show me the solution or write the code.

What I have tried so far:
{{tried}}

Give me one hint. Start with the smallest nudge that could help, and tie it to what I tried. Then wait. If I ask for another, make it a little stronger.`,
    },
  },
  {
    id: 'variations',
    title: 'Change the problem on me',
    description: 'Three twists on a problem you solved, each one breaking a different assumption.',
    when: 'You solved it and want to know if you learned it.',
    category: 'practice',
    tags: ['variation', 'transfer', 'follow-up'],
    variables: [PROBLEM, DIFFICULTY],
    payload: {
      prompt: `I solved {{problem}}. Give me three variations at {{difficulty}} difficulty.

Each one should break a different thing my solution relies on, such as the order of the input, the size of it, or what counts as an answer.
List all three in one line each. Let me pick one, then ask me what part of my old solution still works.`,
    },
  },
  {
    id: 'check-explanation',
    title: 'Check my explanation',
    description: 'You explain it in your own words. The coach finds the gap.',
    when: 'You think you have it.',
    category: 'practice',
    tags: ['teach back', 'feynman', 'feedback'],
    variables: [
      TOPIC,
      {
        key: 'explanation',
        label: 'Your explanation',
        type: 'longText',
        placeholder:
          'A heap keeps the smallest item on top. When I remove it, the last item moves up and then sinks until…',
      },
    ],
    payload: {
      prompt: `Here is how I would explain {{topic}}:

{{explanation}}

Act as a curious student who has never heard of it. Tell me:
1. The first sentence where you would get lost.
2. Anything I said that is wrong, or only true sometimes.
3. The one thing I left out that matters most.

Do not rewrite it for me. Let me try again.`,
    },
  },
  {
    id: 'review-code',
    title: 'Review my solution',
    description: 'Feedback in order of importance: correct, clear, then fast.',
    when: 'It works and you want it to be good.',
    category: 'debug',
    tags: ['review', 'code', 'clean code', 'feedback'],
    variables: [
      {
        key: 'purpose',
        label: 'What it should do',
        placeholder: 'return the k most frequent words, ties in alphabetical order',
      },
      LANGUAGE,
      CODE,
      {
        key: 'focus',
        label: 'Look hardest at',
        type: 'choice',
        defaultValue: 'everything',
        options: [
          { value: 'everything', label: 'Everything' },
          { value: 'correctness', label: 'Correctness' },
          { value: 'readability', label: 'Readability' },
          { value: 'speed', label: 'Speed' },
        ],
      },
    ],
    payload: {
      prompt: `Review this {{language}} code. It should {{purpose}}.

{{code}}

{{#if focus is "everything"}}Go in this order: is it correct, is it clear, is it fast enough.{{else}}Look hardest at {{focus}}. Mention other problems only if they are serious.{{/if}}
Point at the exact line for each comment and say why it matters. Give at most five comments, the most important first.
Tell me one thing that is good and that I should keep doing.`,
    },
  },
  {
    id: 'find-bug',
    title: 'Find the bug with me',
    description: 'Narrow it down together instead of being handed the fix.',
    when: 'The output is wrong and you cannot see why.',
    category: 'debug',
    tags: ['bug', 'debug', 'wrong answer', 'error'],
    variables: [
      LANGUAGE,
      CODE,
      { key: 'expected', label: 'What you expected', placeholder: '[1, 2, 3]' },
      { key: 'actual', label: 'What you got', placeholder: '[1, 3], or the error message' },
    ],
    payload: {
      prompt: `This {{language}} code gives the wrong result.

{{code}}

Expected: {{expected}}
Got: {{actual}}

Do not give me the fix yet. Tell me which part you would look at first and why, and what I should print or check there. I will come back with what I find.`,
    },
  },
  {
    id: 'break-it',
    title: 'Find inputs that break it',
    description: 'Edge cases for your code, with what each one should return.',
    when: 'You are about to submit.',
    category: 'debug',
    tags: ['edge cases', 'tests', 'submit'],
    variables: [PROBLEM, LANGUAGE, CODE],
    payload: {
      prompt: `Try to break my {{language}} solution to {{problem}}.

{{code}}

List the inputs most likely to fail, in a table: the input, what it should return, and which line you are suspicious of. Include the empty case, the smallest case, repeats, and the largest size allowed.
Do not tell me which ones really fail. I want to run them first.`,
    },
  },
  {
    id: 'work-out-cost',
    title: 'Work out the time and memory',
    description: 'Count the work line by line until the bound is obvious.',
    when: 'You have to say the complexity and you are guessing.',
    category: 'debug',
    tags: ['complexity', 'big o', 'performance'],
    variables: [LANGUAGE, CODE],
    payload: {
      prompt: `Help me work out the time and memory cost of this {{language}} code.

{{code}}

Ask me first what I think it is and why. Then go through it: how often does each important line run, and what does it depend on?
Tell me the input that makes it slowest. If a loop looks worse than it is, explain why.`,
    },
  },
  {
    id: 'translate-code',
    title: 'Move it to another language',
    description: 'The same idea, written the way people write it in the new language.',
    when: 'You know it in one language and need it in another.',
    category: 'debug',
    tags: ['translate', 'convert', 'language', 'idiomatic'],
    variables: [
      { ...LANGUAGE, key: 'from_language', label: 'From', remember: undefined },
      { ...LANGUAGE, key: 'to_language', label: 'To', defaultValue: 'Python', remember: undefined },
      CODE,
    ],
    payload: {
      prompt: `Rewrite this {{from_language}} code in {{to_language}}, the way an experienced {{to_language}} programmer would.

{{code}}

Keep the same approach and the same cost. After the code, list the lines where the two languages really differ, and any trap I could fall into, such as integer division, copying, or sort order.`,
    },
  },
];
