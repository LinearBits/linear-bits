import type { CoachPrompt } from './coachPromptModel';
import {
  COMPANY,
  CODE,
  DIFFICULTY,
  GOAL,
  LANGUAGE,
  PROBLEM,
  ROLE,
  TONE,
  TOPIC,
  minutes,
} from './coachPromptVariables';

export const INTERVIEW_PROMPTS: readonly CoachPrompt[] = [
  {
    id: 'mock-coding',
    title: 'Run a mock coding interview',
    description: 'One problem, a clock, and an interviewer who lets you think.',
    when: 'You want to practice under pressure.',
    category: 'interview',
    tags: ['mock', 'coding', 'interview', 'timed'],
    variables: [
      { ...TOPIC, optional: true, sources: undefined, placeholder: 'trees' },
      DIFFICULTY,
      LANGUAGE,
      minutes('45'),
    ],
    payload: {
      prompt: `Be my interviewer for a {{minutes}}-minute coding interview. I will write {{language}}.

Give me one {{difficulty}} problem{{#if topic}} on {{topic}}{{/if}}. State it the way an interviewer would, and leave out one detail that I should ask about.
Then stay quiet unless I ask something or go the wrong way for a while. Do not hint at the approach until I have said mine.

When I say “done”, give me feedback on four things: how I understood the problem, how I explained my thinking, the code, and how I tested it. Say what an interviewer would write down.`,
    },
  },
  {
    id: 'mock-system-design',
    title: 'Practice system design',
    description: 'A design interview in stages, with questions that push on your choices.',
    when: 'You have a design round coming up.',
    category: 'interview',
    tags: ['system design', 'architecture', 'mock', 'senior'],
    variables: [
      { key: 'system', label: 'What to design', placeholder: 'a service that shortens links' },
      {
        key: 'scale',
        label: 'Scale',
        placeholder: '10 million users, 500 writes a second',
        optional: true,
      },
      minutes('45'),
    ],
    payload: {
      prompt: `Interview me on this design: {{system}}.{{#if scale}} Assume {{scale}}.{{/if}} We have {{minutes}} minutes.

Take me through it in stages and wait for me at each one: requirements, rough numbers, the main parts, the data, then the hardest part in depth.
Ask “why” at least once in every stage. When I pick something, ask what it costs.
Do not draw the design for me. At the end, tell me the weakest part of mine and how a stronger candidate would have handled it.`,
    },
  },
  {
    id: 'behavioral-story',
    title: 'Shape a story for an interview',
    description: 'Turn something that happened into a two-minute answer in your own words.',
    when: 'You know the story and it comes out too long.',
    category: 'interview',
    tags: ['behavioral', 'star', 'story', 'soft skills'],
    variables: [
      {
        key: 'question',
        label: 'Question',
        placeholder: 'Tell me about a time you disagreed with a teammate',
        options: [
          { value: 'Tell me about a time you disagreed with a teammate' },
          { value: 'Tell me about a project that failed' },
          { value: 'Tell me about something you are proud of' },
          { value: 'Tell me about a hard decision you had to make' },
        ],
      },
      {
        key: 'story',
        label: 'What happened',
        type: 'longText',
        placeholder:
          'Two of us wanted different databases. I built a small test over a weekend, and the numbers settled it.',
      },
    ],
    payload: {
      prompt: `Help me answer this interview question: “{{question}}”

What happened:
{{story}}

Ask me up to three short questions about what is missing. Usually that is what I did myself, and what changed because of it.
Then help me tell it in under two minutes: the situation in two sentences, what I did, the result, and what I learned. Use my words. Do not add facts or numbers I did not give you.`,
    },
  },
  {
    id: 'follow-up-questions',
    title: 'Ask me the follow-ups',
    description: 'The questions an interviewer asks after your answer works.',
    when: 'You can solve it and freeze on “what if”.',
    category: 'interview',
    tags: ['follow-up', 'what if', 'depth'],
    variables: [
      PROBLEM,
      {
        key: 'approach',
        label: 'Your approach',
        type: 'longText',
        placeholder: 'A sliding window with a map from each character to its last position',
      },
    ],
    payload: {
      prompt: `I solved {{problem}} like this:
{{approach}}

Ask me the follow-up questions a good interviewer would ask, one at a time. Start with the easiest. Cover what happens when the data does not fit in memory, when it arrives as a stream, and when one rule of the problem changes.
After each answer, say what was missing before you ask the next one.`,
    },
  },
  {
    id: 'say-it-out-loud',
    title: 'Turn my code into words',
    description: 'A one-minute spoken explanation of a solution you wrote.',
    when: 'You write good code and explain it badly.',
    category: 'interview',
    tags: ['communication', 'explain', 'speaking'],
    variables: [PROBLEM, LANGUAGE, CODE],
    payload: {
      prompt: `Help me explain this {{language}} solution to {{problem}} out loud, in about one minute.

{{code}}

Give me an outline with four short lines: the idea, why it works, what it costs, and the case I would test first.
Then ask me to say it in my own words, and tell me where I would lose a listener.`,
    },
  },
  {
    id: 'bar-raiser-griller',
    title: 'Bar-raiser edge-case & complexity griller',
    description: 'Attack my working solution like a strict Staff interviewer.',
    when: 'Your code passes basic tests and you want to stress-test invariants and corner cases.',
    category: 'interview',
    tags: ['bar-raiser', 'edge cases', 'complexity', 'staff'],
    variables: [PROBLEM, LANGUAGE, CODE],
    payload: {
      prompt: `Act as a strict Bar-Raiser interviewer reviewing my {{language}} solution to {{problem}}.

{{code}}

Do not rewrite the code for me yet. Instead:
1. Give me the nastiest adversarial input that could break my code or trigger worst-case runtime.
2. Challenge my stated time and auxiliary space bounds, including hidden recursion stack or copy costs.
3. Ask one follow-up scaling twist (streaming input, memory cap, or concurrency) and wait for my response.`,
    },
  },
  {
    id: 'staff-design-probe',
    title: 'Staff system design failure-mode prober',
    description: 'Stress-test an architecture on hot keys, network splits, and traffic spikes.',
    when: 'Your high-level diagram looks clean and you want senior-level follow-up pressure.',
    category: 'interview',
    tags: ['system design', 'failure modes', 'bar-raiser', 'staff'],
    variables: [
      {
        key: 'design_summary',
        label: 'Your architecture summary',
        type: 'longText',
        placeholder: 'API gateway -> Redis cache -> sharded Postgres with Kafka async workers',
      },
      {
        key: 'scale_target',
        label: 'Peak scale target',
        placeholder: '100K read QPS and 10K write QPS across two regions',
      },
    ],
    payload: {
      prompt: `Review my proposed architecture for {{scale_target}}:

{{design_summary}}

Act as a Staff System Design Bar-Raiser. Pick the three riskiest failure modes (hot partitions, cache stampede, split-brain replication, or backpressure cascade) and grill me one by one.
Wait for my mitigation after each question, then grade whether my fix meets a Senior or Staff hiring bar.`,
    },
  },
  {
    id: 'behavioral-bar-raiser',
    title: 'Behavioral bar-raiser follow-up drill',
    description: 'Pressure-test a STAR story with the tough follow-up questions interviewers ask.',
    when: 'You drafted a STAR story and want to rehearse handling skepticism smoothly.',
    category: 'interview',
    tags: ['behavioral', 'bar-raiser', 'star', 'leadership'],
    variables: [
      ROLE,
      {
        key: 'star_story',
        label: 'Your STAR story draft',
        type: 'longText',
        placeholder:
          'Led migration from single Redis instance to sharded cluster, cutting p99 from 400ms to 35ms',
      },
    ],
    payload: {
      prompt: `I am preparing for a {{role}} behavioral loop with this STAR story:

{{star_story}}

Act as a Bar-Raiser interviewer. First identify any vague “we” phrasing where my personal ownership looks unclear.
Then ask me three sharp follow-up probes, one at a time, testing trade-offs I rejected, pushback I handled, and what measurable signal proved success.`,
    },
  },
];

export const PLAN_PROMPTS: readonly CoachPrompt[] = [
  {
    id: 'plan-week',
    title: 'Plan my week of study',
    description: 'A day-by-day plan that fits your time and includes review.',
    when: 'It is Sunday and you want to know what to do on Monday.',
    category: 'plan',
    tags: ['schedule', 'week', 'study plan', 'habit'],
    variables: [
      GOAL,
      {
        key: 'daily_time',
        label: 'Time each day',
        defaultValue: '45 minutes',
        remember: true,
        options: [
          { value: '20 minutes' },
          { value: '45 minutes' },
          { value: '1 hour' },
          { value: '2 hours' },
        ],
      },
      {
        key: 'week_start',
        label: 'Starting',
        type: 'date',
        defaultValue: '@next:monday',
      },
      {
        key: 'weak_topics',
        label: 'Weak topics',
        placeholder: 'heaps, union find',
        optional: true,
      },
    ],
    payload: {
      prompt: `Plan one week of study for me, starting {{week_start}}. I have {{daily_time}} a day. My goal is to {{goal}}.

Look at my learning progress first and use it.{{#if weak_topics}} I feel weakest on {{weak_topics}}.{{/if}}

For each day give me one new thing and one thing to review, with a time for each. Leave one day light. Do not plan more than fits.
Show it as a table. Then ask me what would get in the way, and adjust it.`,
    },
  },
  {
    id: 'last-days',
    title: 'Plan the last days before an interview',
    description: 'What to review, what to skip and when to stop.',
    when: 'The interview is close and everything feels unfinished.',
    category: 'plan',
    tags: ['interview', 'countdown', 'review', 'schedule'],
    variables: [
      { key: 'interview_date', label: 'Interview date', type: 'date', placeholder: 'Pick the day' },
      ROLE,
      { ...COMPANY, optional: true },
      {
        key: 'rounds',
        label: 'Rounds',
        placeholder: 'one coding round, one system design round',
        optional: true,
      },
    ],
    payload: {
      prompt: `I have an interview{{#if company}} at {{company}}{{/if}} for {{role}} on {{interview_date}}.{{#if rounds}} It has {{rounds}}.{{/if}}

Make me a plan from today until then. Start from what I have already practiced, and put the things I am likely to forget first.
Tell me what to skip. No new topics on the last day. Include one full practice run, and a time to stop the evening before.`,
    },
  },
  {
    id: 'look-back',
    title: 'Look back at my progress',
    description: 'What improved, what is slipping and one change to make.',
    when: 'You have been busy and are not sure it is working.',
    category: 'plan',
    tags: ['progress', 'review', 'reflection', 'stats'],
    variables: [
      {
        key: 'period',
        label: 'Period',
        type: 'choice',
        defaultValue: 'the last two weeks',
        options: [
          { value: 'the last week', label: 'Last week' },
          { value: 'the last two weeks', label: 'Last two weeks' },
          { value: 'the last month', label: 'Last month' },
        ],
      },
      { ...GOAL, optional: true },
    ],
    payload: {
      prompt: `Look at my learning progress for {{period}}.{{#if goal}} My goal is to {{goal}}.{{/if}}

Tell me, with the numbers you find:
1. One thing that got better.
2. One thing I have not touched and am probably forgetting.
3. One change to make next week.

If there is not enough data to say, tell me that. Do not guess.`,
    },
  },
  {
    id: 'learn-from-miss',
    title: 'Learn from one I got wrong',
    description: 'Find the real reason and write the note you will need next time.',
    when: 'You read the solution and thought “I should have seen that”.',
    category: 'plan',
    tags: ['mistake', 'reflection', 'note', 'review'],
    variables: [
      PROBLEM,
      {
        key: 'what_happened',
        label: 'What happened',
        type: 'longText',
        placeholder:
          'I went straight to sorting. It took me 20 minutes to notice the order mattered.',
      },
    ],
    payload: {
      prompt: `I got {{problem}} wrong. This is what happened:
{{what_happened}}

Help me find the real reason. Was it the idea, a detail, the reading of the problem, or the time? Ask me questions until we agree.
Then help me write one note of at most three lines: the sign I missed, what to do when I see it, and a second problem that has the same sign.`,
    },
  },
];

export const CAREER_PROMPTS: readonly CoachPrompt[] = [
  {
    id: 'resume-line',
    title: 'Strengthen a resume line',
    description: 'From “responsible for” to what you did and what changed.',
    when: 'A line describes your job and not your work.',
    category: 'career',
    tags: ['resume', 'cv', 'bullet', 'writing'],
    variables: [
      {
        key: 'line',
        label: 'The line',
        type: 'longText',
        placeholder: 'Responsible for the checkout page and its performance',
      },
      { ...ROLE, label: 'Role you want' },
    ],
    payload: {
      prompt: `Help me improve this line on my resume. I am applying for {{role}}.

“{{line}}”

First ask me for what is missing: what I did myself, how large it was, and what changed. Do not invent numbers.
Then give me three versions, each under 25 words and starting with a verb. Say which one fits {{role}} best and why.`,
    },
  },
  {
    id: 'company-prep',
    title: 'Prepare for one company',
    description: 'What they will care about, stories that fit and questions to ask them.',
    when: 'You have an interview booked.',
    category: 'career',
    tags: ['company', 'research', 'interview', 'questions'],
    variables: [
      COMPANY,
      ROLE,
      {
        key: 'job_post',
        label: 'Job post',
        type: 'longText',
        placeholder: 'Paste the part that describes the work',
        optional: true,
      },
    ],
    payload: {
      prompt: `Help me prepare for an interview at {{company}} for {{role}}.
{{#if job_post}}
The job post says:
{{job_post}}
{{/if}}
Check my Jobs applications for anything I saved about them. Then give me:
1. The three things they most likely want to see, and which part of the post says so.
2. For each one, a question to help me find a story of my own.
3. Four questions I could ask them that a website does not answer.

Tell me what you are sure of and what you are guessing.`,
    },
  },
  {
    id: 'follow-up-message',
    title: 'Write a follow-up message',
    description: 'A short message with one reason to reply.',
    when: 'You talked to someone and do not want to go quiet.',
    category: 'career',
    tags: ['email', 'follow-up', 'recruiter', 'networking'],
    variables: [
      {
        key: 'person',
        label: 'Who it is for',
        placeholder: 'the engineering manager I met on Tuesday',
      },
      { ...COMPANY, optional: true },
      {
        key: 'talked_about',
        label: 'What you talked about',
        placeholder: 'moving their search to a new index',
      },
      TONE,
    ],
    payload: {
      prompt: `Write a follow-up message to {{person}}{{#if company}} at {{company}}{{/if}}. We talked about {{talked_about}}.

Keep it under 90 words. Mention one specific thing from the conversation, and end with one small question that is easy to answer.
{{#if tone is "formal"}}Keep it formal.{{else}}{{#if tone is "direct"}}Be direct and leave out small talk.{{else}}Keep it friendly and natural.{{/if}}{{/if}} Give me a subject line too. Leave a gap in [brackets] for anything you do not know.`,
    },
  },
];

export const BUSINESS_PROMPTS: readonly CoachPrompt[] = [
  {
    id: 'explain-numbers',
    title: 'Explain my business numbers',
    description: 'What changed, the likely reason and what to check first.',
    when: 'The report is open and you do not know what to look at.',
    category: 'business',
    tags: ['sales', 'report', 'erp', 'numbers'],
    variables: [
      {
        key: 'area',
        label: 'Area',
        type: 'choice',
        defaultValue: 'sales',
        options: [
          { value: 'sales', label: 'Sales' },
          { value: 'stock', label: 'Stock' },
          { value: 'money owed to us', label: 'Money owed' },
          { value: 'expenses', label: 'Expenses' },
        ],
      },
      {
        key: 'period',
        label: 'Period',
        type: 'choice',
        defaultValue: 'this week',
        options: [
          { value: 'today', label: 'Today' },
          { value: 'this week', label: 'This week' },
          { value: 'this month', label: 'This month' },
          { value: 'this quarter', label: 'This quarter' },
        ],
      },
    ],
    payload: {
      prompt: `Look at {{area}} in my business for {{period}} and compare it with the period before.

Tell me in plain words:
1. The one change that matters most, with the figures.
2. The likely reason, and the record that would prove it.
3. What to check or do first.

Only read. Do not change any record. If something is missing from the data, say what it is.`,
    },
  },
  {
    id: 'customer-reply',
    title: 'Answer a customer',
    description: 'A reply that says what happens next, in the tone you pick.',
    when: 'A customer wrote and the answer is not simple.',
    category: 'business',
    tags: ['customer', 'reply', 'support', 'email'],
    variables: [
      {
        key: 'message',
        label: 'Their message',
        type: 'longText',
        placeholder: 'My order arrived with one item missing and I need it by Friday.',
      },
      {
        key: 'outcome',
        label: 'What you can offer',
        placeholder: 'send the missing item today at no cost',
      },
      TONE,
    ],
    payload: {
      prompt: `Draft a reply to this customer:

“{{message}}”

What I can do: {{outcome}}.
{{#if tone is "formal"}}Use a formal tone.{{else}}{{#if tone is "direct"}}Be short and direct.{{else}}Be warm and plain.{{/if}}{{/if}} Start with the answer, not with an apology. Say what happens next and when.
Promise nothing beyond what I wrote above. Keep it under 120 words. Do not send it.`,
    },
  },
  {
    id: 'explain-record',
    title: 'Explain one record',
    description: 'The story of an invoice, order or item, in the order it happened.',
    when: 'A total or a status looks wrong.',
    category: 'business',
    tags: ['invoice', 'order', 'history', 'erp'],
    variables: [
      { key: 'record', label: 'Record', placeholder: 'invoice INV-1042' },
      { key: 'question', label: 'Your question', placeholder: 'Why is it still open?' },
    ],
    payload: {
      prompt: `Look up {{record}} in my business and answer this: {{question}}

Show what happened to it in order, with dates and amounts. Point out anything that does not add up, and which record it comes from.
Only read. If you suggest a change, describe it and wait for me to approve it.`,
    },
  },
];
