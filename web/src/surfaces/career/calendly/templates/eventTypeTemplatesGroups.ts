import type { EventTypeTemplate } from './eventTypeTemplates';
import {
  ADDRESS,
  ADDRESS_LINE,
  NOTICE,
  PLACE,
  PLACE_LINE,
  lengthVariable,
  timing,
} from './eventTypeVariables';

/** Classes, groups, wellness visits, team time and research. */
export const GROUP_TEMPLATES: readonly EventTypeTemplate[] = [
  {
    id: 'private-lesson',
    title: 'Private lesson',
    category: 'classes',
    when: 'You teach one person at a time.',
    tags: ['teacher', 'music', 'language', 'tutor'],
    payload: {
      title: '{{subject}} lesson',
      location: PLACE_LINE,
      description: `A one-to-one {{subject}} lesson at your level{{#if level is "beginner"}}. You do not need any experience{{/if}}.

{{#if bring}}Please bring {{bring}}.

{{/if}}If you need to move the lesson, please do it at least a day before from the link in your confirmation email.`,
      kind: 'meeting',
      ...timing(60, 0, 15, NOTICE.days(1), 60),
    },
    variables: [
      {
        key: 'subject',
        label: 'Subject',
        placeholder: 'Guitar',
        remember: true,
        group: 'Class',
      },
      {
        key: 'level',
        label: 'Level',
        type: 'choice',
        defaultValue: 'any',
        options: [
          { value: 'any', label: 'Any level' },
          { value: 'beginner', label: 'Beginners' },
        ],
        group: 'Class',
      },
      {
        key: 'bring',
        label: 'What to bring',
        placeholder: 'your guitar and a tuner',
        optional: true,
        group: 'Class',
      },
      lengthVariable([30, 45, 60, 90], 60),
      PLACE,
    ],
  },
  {
    id: 'trial-class',
    title: 'Trial class',
    category: 'classes',
    when: 'New students want to try before they pay.',
    tags: ['first lesson', 'school', 'studio'],
    payload: {
      title: 'Free trial: {{subject}}',
      location: ADDRESS_LINE,
      description: `Try one {{subject}} class for free. We will find your level, do a short real lesson, and answer your questions about times and prices.

Parents are welcome to stay for a child’s class.`,
      kind: 'meeting',
      ...timing(30, 5, 15, NOTICE.hours(12), 21),
    },
    variables: [
      {
        key: 'subject',
        label: 'Subject',
        placeholder: 'Karate',
        remember: true,
        group: 'Class',
      },
      lengthVariable([30, 45]),
      ADDRESS,
    ],
  },
  {
    id: 'team-workshop',
    title: 'Workshop for a team',
    category: 'classes',
    when: 'One person books, and the whole team comes.',
    tags: ['group session', 'training', 'company'],
    payload: {
      title: 'Team workshop: {{topic}}',
      location: PLACE_LINE,
      description: `A hands-on workshop on {{topic}} for one team of up to {{group_size}} people. One booking covers the whole group.

We learn a little, then practice on examples from your own work. When you book, tell us how many people will come and what they do.`,
      kind: 'meeting',
      ...timing(90, 30, 30, NOTICE.days(5), 90),
    },
    variables: [
      {
        key: 'topic',
        label: 'Topic',
        placeholder: 'giving feedback',
        group: 'Class',
      },
      {
        key: 'group_size',
        label: 'Most people in the group',
        type: 'number',
        placeholder: '12',
        options: [{ value: '6' }, { value: '10' }, { value: '15' }, { value: '25' }],
        group: 'Class',
      },
      lengthVariable([90, 120, 180]),
      PLACE,
    ],
  },
  {
    id: 'group-visit',
    title: 'Group visit or tour',
    category: 'classes',
    when: 'Schools, families or teams come to see your place.',
    tags: ['tour', 'group', 'open day'],
    payload: {
      title: 'Tour of {{venue}}',
      location: ADDRESS_LINE,
      description: `A guided visit for one group of up to {{group_size}} people. One booking covers everybody.

Please arrive 10 minutes early. Tell us when you book if anyone uses a wheelchair or needs anything else from us.`,
      kind: 'meeting',
      ...timing(60, 15, 30, NOTICE.days(3), 90),
    },
    variables: [
      {
        key: 'venue',
        label: 'Your place',
        placeholder: 'the ceramics studio',
        remember: true,
        group: 'Visit',
      },
      {
        key: 'group_size',
        label: 'Most people in the group',
        type: 'number',
        placeholder: '20',
        options: [{ value: '8' }, { value: '15' }, { value: '20' }, { value: '30' }],
        group: 'Visit',
      },
      lengthVariable([45, 60, 90], 60),
      ADDRESS,
    ],
  },
  {
    id: 'first-wellness-visit',
    title: 'First visit for a new client',
    category: 'health',
    when: 'You run a clinic or a practice and need time to get to know someone.',
    tags: ['clinic', 'nutrition', 'physiotherapy', 'intake'],
    payload: {
      title: 'First visit: {{service}}',
      location: ADDRESS_LINE,
      description: `Your first visit is longer, so we have time to listen. We will talk about what brings you in, what you have tried, and make a plan together.

Please bring any recent test results and a list of what you take. Come 10 minutes early to fill in a short form.

This booking is not for emergencies. If you need help right away, call your local emergency number.`,
      kind: 'meeting',
      ...timing(60, 5, 15, NOTICE.days(1), 60),
    },
    variables: [
      {
        key: 'service',
        label: 'Service',
        placeholder: 'Physiotherapy',
        remember: true,
        group: 'Visit',
      },
      lengthVariable([45, 60, 90], 60),
      ADDRESS,
    ],
  },
  {
    id: 'wellness-follow-up',
    title: 'Follow-up visit',
    category: 'health',
    when: 'A client comes back to check progress.',
    tags: ['clinic', 'check-in', 'returning'],
    payload: {
      title: 'Follow-up: {{service}}',
      location: ADDRESS_LINE,
      description: `For people we have already seen. We will look at what has changed since last time and adjust the plan.

It helps to note down how you felt during the week before. Please book a first visit instead if this is something new.`,
      kind: 'meeting',
      ...timing(30, 5, 10, NOTICE.hours(12), 90),
    },
    variables: [
      {
        key: 'service',
        label: 'Service',
        placeholder: 'Nutrition',
        remember: true,
        group: 'Visit',
      },
      lengthVariable([20, 30, 45], 30),
      ADDRESS,
    ],
  },
  {
    id: 'personal-training',
    title: 'Personal training',
    category: 'health',
    when: 'You train clients one to one.',
    tags: ['fitness', 'gym', 'yoga', 'coach'],
    payload: {
      title: 'Personal training',
      location: ADDRESS_LINE,
      description: `A session built around your goal. We warm up, train, and finish with what to do before next time.

Wear shoes you can move in and bring water. If you have an injury or a health condition, write it when you book, and check with your doctor first.`,
      kind: 'meeting',
      ...timing(60, 0, 15, NOTICE.hours(12), 30),
    },
    variables: [lengthVariable([45, 60], 60), ADDRESS],
  },
  {
    id: 'one-on-one',
    title: 'One-on-one',
    category: 'team',
    when: 'Your team picks a time with you each week.',
    tags: ['manager', 'check-in', '1:1'],
    payload: {
      title: 'One-on-one',
      location: PLACE_LINE,
      description: `This is your time, so you set the agenda. If you are not sure where to start:

• What is going well?
• What is slowing you down?
• What should I know that nobody has told me?
• What would you like to be doing more of?`,
      kind: 'meeting',
      ...timing(30, 0, 5, NOTICE.hours(2), 21),
    },
    variables: [lengthVariable([25, 30, 45], 30), PLACE],
  },
  {
    id: 'research-interview',
    title: 'Customer research interview',
    category: 'team',
    when: 'You want to learn how people do something today.',
    tags: ['UX', 'user research', 'feedback'],
    payload: {
      title: 'Tell us about {{topic}}',
      location: PLACE_LINE,
      description: `We would like to learn how you handle {{topic}}. There are no right or wrong answers, and this is not a sales call.

{{#if thanks}}As a thank you, you will get {{thanks}}.

{{/if}}With your permission we record the call so we can listen instead of typing. Only our team sees it, and you can ask us to delete it at any time.`,
      kind: 'meeting',
      ...timing(45, 10, 15, NOTICE.days(1), 21),
    },
    variables: [
      {
        key: 'topic',
        label: 'What you are studying',
        placeholder: 'planning meals for the week',
        group: 'Research',
      },
      {
        key: 'thanks',
        label: 'Thank-you gift',
        placeholder: 'a $25 gift card',
        optional: true,
        group: 'Research',
      },
      lengthVariable([30, 45, 60], 45),
      PLACE,
    ],
  },
  {
    id: 'podcast-recording',
    title: 'Podcast or video guest',
    category: 'team',
    when: 'You invite guests to record with you.',
    tags: ['recording', 'creator', 'interview guest'],
    payload: {
      title: 'Record with {{show}}',
      location: PLACE_LINE,
      description: `Thank you for joining {{show}}. We talk for a few minutes first, then record, and you can stop or repeat anything you like.

For good sound: a quiet room, headphones, and your phone on silent. I will send the main questions two days before. You can ask for a cut before it goes live.`,
      kind: 'meeting',
      ...timing(60, 15, 15, NOTICE.days(3), 60),
    },
    variables: [
      {
        key: 'show',
        label: 'Show name',
        placeholder: 'The Quiet Builders',
        remember: true,
        group: 'Recording',
      },
      lengthVariable([45, 60, 90], 60),
      PLACE,
    ],
  },
];
