import type { EventTypeTemplate } from './eventTypeTemplates';
import { NOTICE, PLACE, PLACE_LINE, lengthVariable, timing } from './eventTypeVariables';

const ROLE = {
  key: 'role',
  label: 'Role',
  sources: ['jobTitle'],
  placeholder: 'Backend engineer',
  group: 'About the role',
} as const;

const LANGUAGE = {
  key: 'language',
  label: 'Programming language',
  placeholder: 'TypeScript',
  options: [
    { value: 'any language you like' },
    { value: 'Java' },
    { value: 'Python' },
    { value: 'TypeScript' },
    { value: 'Go' },
  ],
  optional: true,
  group: 'About the role',
} as const;

/** Interviews, coaching and office hours: one person helping or getting to know another. */
export const PEOPLE_TEMPLATES: readonly EventTypeTemplate[] = [
  {
    id: 'tech-screen',
    title: 'Technical interview: live coding',
    category: 'interviews',
    when: 'You want to see how someone solves a problem in code.',
    tags: ['developer', 'algorithms', 'candidate'],
    payload: {
      title: 'Technical interview{{#if role}}: {{role}}{{/if}}',
      location: '',
      description: `We will solve one or two coding problems together in a shared editor.{{#if language}} You can use {{language}}.{{/if}}

What to expect
• 5 minutes to meet and agree on the plan
• Most of the time on the problems. Talk through your thinking as you go
• 5 minutes for your questions

Before the call: check your microphone and open the link on a computer, not a phone.`,
      kind: 'interview',
      ...timing(45, 10, 15, NOTICE.hours(4), 30),
    },
    variables: [{ ...ROLE, optional: true }, LANGUAGE, lengthVariable([45, 60, 75])],
  },
  {
    id: 'system-design',
    title: 'System design interview',
    category: 'interviews',
    when: 'You are hiring for a senior role and want to talk about trade-offs.',
    tags: ['architecture', 'senior', 'whiteboard'],
    payload: {
      title: 'System design interview{{#if role}}: {{role}}{{/if}}',
      location: '',
      description: `We will design one system together on a shared whiteboard. There is no single right answer.

How the time is used
• Agree on what the system must do and how much traffic it has
• Sketch the main parts and how data moves between them
• Go deep on one part{{#if focus}}: {{focus | lower}}{{/if}}
• Talk about what breaks first, and what you would do about it

Ask questions early. The problem is short on detail on purpose.`,
      kind: 'interview',
      ...timing(60, 15, 15, NOTICE.hours(6), 45),
    },
    variables: [
      { ...ROLE, optional: true },
      {
        key: 'focus',
        label: 'Part to go deep on',
        placeholder: 'Data model',
        options: [
          { value: 'Data model' },
          { value: 'Caching' },
          { value: 'Scaling writes' },
          { value: 'Failure and recovery' },
        ],
        optional: true,
        group: 'About the role',
      },
      lengthVariable([45, 60, 75], 60),
    ],
  },
  {
    id: 'pair-programming',
    title: 'Pair programming interview',
    category: 'interviews',
    when: 'You want to see how someone works in real code with another person.',
    tags: ['developer', 'collaboration'],
    payload: {
      title: 'Pair programming{{#if role}}: {{role}}{{/if}}',
      location: '',
      description: `We will build one small feature together: {{task}}.

You drive, and we work as teammates. You may look things up and ask anything. We care about how you read code, test your work and talk about choices, not how fast you type.`,
      kind: 'interview',
      ...timing(60, 10, 15, NOTICE.days(1), 30),
    },
    variables: [
      { ...ROLE, optional: true },
      {
        key: 'task',
        label: 'What you will build',
        placeholder: 'a search box for a product list',
        group: 'About the role',
      },
      lengthVariable([60, 90]),
    ],
  },
  {
    id: 'take-home-review',
    title: 'Take-home review',
    category: 'interviews',
    when: 'The candidate has sent their work and you want to walk through it.',
    tags: ['assignment', 'code review'],
    payload: {
      title: 'Take-home review{{#if role}}: {{role}}{{/if}}',
      location: '',
      description: `Thank you for the work you sent. In this call you will show it to us and we will extend it a little together.

Please have it running on your computer before we start. We will ask why you made the main choices, what you left out, and what you would change with another week.`,
      kind: 'interview',
      ...timing(45, 15, 15, NOTICE.days(1), 21),
    },
    variables: [{ ...ROLE, optional: true }, lengthVariable([45, 60])],
  },
  {
    id: 'recruiter-screen',
    title: 'First call with a candidate',
    category: 'interviews',
    when: 'Before any interview, to check that the role fits both sides.',
    tags: ['recruiter', 'phone screen', 'hiring'],
    payload: {
      title: 'First call: {{role}}',
      location: PLACE_LINE,
      description: `A short, relaxed call about the {{role}} role{{#if company}} at {{company}}{{/if}}.

I will tell you about the team and the work. Then I would like to hear what you are looking for, when you could start, and what matters to you in your next job. You do not need to prepare anything.`,
      kind: 'meeting',
      ...timing(20, 5, 10, NOTICE.hours(4), 21),
    },
    variables: [
      ROLE,
      {
        key: 'company',
        label: 'Company',
        sources: ['jobCompany'],
        placeholder: 'Northwind',
        optional: true,
        group: 'About the role',
      },
      lengthVariable([20, 30]),
      PLACE,
    ],
  },
  {
    id: 'behavioral-culture',
    title: 'Behavioral interview',
    category: 'interviews',
    when: 'You want real examples of how someone works with people.',
    tags: ['leadership', 'STAR', 'hiring manager'],
    payload: {
      title: 'Behavioral interview{{#if role}}: {{role}}{{/if}}',
      location: PLACE_LINE,
      description: `We will talk about work you have already done. For each question, tell us about one real situation: what was happening, what you did, and how it turned out.

It helps to have three or four examples ready, such as a disagreement you settled, a project that slipped, and something you are proud of. Results you can count are great, but honest ones are better.`,
      kind: 'meeting',
      ...timing(45, 5, 10, NOTICE.hours(4), 45),
    },
    variables: [{ ...ROLE, optional: true }, lengthVariable([30, 45, 60], 45), PLACE],
  },
  {
    id: 'offer-conversation',
    title: 'Offer conversation',
    category: 'interviews',
    when: 'You have an offer to share and want to answer questions live.',
    tags: ['hiring', 'negotiation'],
    payload: {
      title: 'Your offer: {{role}}',
      location: PLACE_LINE,
      description: `We would love to have you on the team. In this call we will go through the offer line by line, and you can ask about anything: pay, benefits, start date, the team, or how we work.

Nobody will ask you to decide on the call.`,
      kind: 'meeting',
      ...timing(30, 10, 15, NOTICE.hours(2), 10),
    },
    variables: [ROLE, lengthVariable([30, 45]), PLACE],
  },
  {
    id: 'mock-interview',
    title: 'Mock interview with feedback',
    category: 'coaching',
    when: 'You help people practice before the real thing.',
    tags: ['practice', 'interview prep'],
    payload: {
      title: 'Mock interview: {{format}}',
      location: '',
      description: `A full practice interview, run the way a company would run it, then honest feedback.

• {{format}}, with no hints unless you ask
• 15 minutes of feedback at the end, with the two things to work on first
• Written notes after the call

When you book, tell me which company or level you are aiming for, and when your interview is.`,
      kind: 'interview',
      ...timing(60, 10, 15, NOTICE.days(1), 45),
    },
    variables: [
      {
        key: 'format',
        label: 'Interview type',
        defaultValue: 'Coding',
        options: [{ value: 'Coding' }, { value: 'System design' }, { value: 'Behavioral' }],
        placeholder: 'Coding',
        group: 'Session',
      },
      lengthVariable([60, 75, 90]),
    ],
  },
  {
    id: 'mentorship-portfolio',
    title: 'Mentoring session',
    category: 'coaching',
    when: 'Regular one-to-one time with someone you guide.',
    tags: ['mentor', 'career'],
    payload: {
      title: 'Mentoring{{#if topic}}: {{topic}}{{/if}}',
      location: PLACE_LINE,
      description: `Bring one thing you are stuck on or one decision you need to make. We will spend most of the time there.

A good way to prepare
• What happened since we last spoke
• The one question you most want answered
• What you have already tried

We finish with one or two things you will do before next time.`,
      kind: 'meeting',
      ...timing(45, 5, 15, NOTICE.hours(12), 30),
    },
    variables: [
      {
        key: 'topic',
        label: 'What you mentor on',
        placeholder: 'Moving into a lead role',
        optional: true,
        group: 'Session',
      },
      lengthVariable([30, 45, 60], 45),
      PLACE,
    ],
  },
  {
    id: 'resume-review',
    title: 'Résumé and portfolio review',
    category: 'coaching',
    when: 'Someone wants another pair of eyes before they apply.',
    tags: ['resume', 'job search'],
    payload: {
      title: 'Résumé and portfolio review',
      location: PLACE_LINE,
      description: `We will read your résumé the way a recruiter does, then fix the parts that matter most.

Please add a link to your résumé or portfolio when you book, and one job post you would like to apply for. You will leave with a list of changes in order of importance.`,
      kind: 'meeting',
      ...timing(30, 10, 10, NOTICE.days(1), 30),
    },
    variables: [lengthVariable([30, 45]), PLACE],
  },
  {
    id: 'first-coaching-session',
    title: 'First coaching session',
    category: 'coaching',
    when: 'A new client is starting and you need a clear goal together.',
    tags: ['client', 'goals'],
    payload: {
      title: 'First session{{#if practice}}: {{practice}}{{/if}}',
      location: PLACE_LINE,
      description: `In our first session we will find out where you are now, where you want to be, and what has been in the way.

Please think about these before we meet
• If our work goes well, what will be different in three months?
• What have you already tried?
• How do you like to be challenged?

What you share stays between us.`,
      kind: 'meeting',
      ...timing(60, 10, 20, NOTICE.days(2), 30),
    },
    variables: [
      {
        key: 'practice',
        label: 'Kind of coaching',
        placeholder: 'Career coaching',
        options: [
          { value: 'Career coaching' },
          { value: 'Leadership coaching' },
          { value: 'Language coaching' },
        ],
        optional: true,
        remember: true,
        group: 'Session',
      },
      lengthVariable([60, 75, 90]),
      PLACE,
    ],
  },
  {
    id: 'office-hours',
    title: 'Office hours',
    category: 'office-hours',
    when: 'Open time each week for anyone with a question.',
    tags: ['drop in', 'students', 'community'],
    payload: {
      title: 'Office hours{{#if topic}}: {{topic}}{{/if}}',
      location: PLACE_LINE,
      description: `Bring a question, a draft or something you are stuck on{{#if topic}} about {{topic}}{{/if}}. Small questions are welcome.

Add your question when you book, so we can start with it.`,
      kind: 'meeting',
      ...timing(15, 0, 5, NOTICE.hours(1), 14),
    },
    variables: [
      {
        key: 'topic',
        label: 'Topic',
        placeholder: 'Data structures',
        optional: true,
        group: 'Session',
      },
      lengthVariable([15, 20, 30]),
      PLACE,
    ],
  },
  {
    id: 'student-help',
    title: 'Homework and exam help',
    category: 'office-hours',
    when: 'You teach a course and students need time one to one.',
    tags: ['teacher', 'tutor', 'school'],
    payload: {
      title: 'Help with {{course}}',
      location: PLACE_LINE,
      description: `One-to-one help with {{course}}.

Please bring the exact exercise or page, and what you have tried so far. We will work on how to get there, so you can do the next one alone.`,
      kind: 'meeting',
      ...timing(30, 0, 10, NOTICE.hours(3), 21),
    },
    variables: [
      { key: 'course', label: 'Course', placeholder: 'Algorithms 101', group: 'Session' },
      lengthVariable([20, 30, 45], 30),
      PLACE,
    ],
  },
  {
    id: 'quick-sync',
    title: 'Short intro call',
    category: 'office-hours',
    when: 'Somebody wants to meet you and you want to keep it short.',
    tags: ['networking', 'introduction', 'quick'],
    payload: {
      title: '{{length}}-minute intro call',
      location: PLACE_LINE,
      description: `A quick call to say hello and see how we can help each other. Add one line about what you would like to talk about, and we will start there.`,
      kind: 'meeting',
      ...timing(15, 0, 5, NOTICE.hours(2), 14),
    },
    variables: [lengthVariable([15, 20, 30]), PLACE],
  },
];
