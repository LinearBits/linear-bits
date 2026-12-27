import type { TemplateDefinition, TemplateVariable } from '@linearbits/shared/templates';
import type { TemplateGalleryCategory } from '@linearbits/shared/templates/ui';

/** Where a person's own invite messages are kept. */
export const INVITE_LIBRARY = 'booking-invites';

/** `subject` stays empty for chat and text messages. */
export type InvitePayload = Readonly<Record<'subject' | 'body', string>>;
export type InviteTemplate = TemplateDefinition<InvitePayload>;

export const INVITE_CATEGORIES: readonly TemplateGalleryCategory[] = [
  { id: 'invite', label: 'First invite' },
  { id: 'follow-up', label: 'Follow-up' },
  { id: 'group', label: 'To a group' },
  { id: 'short', label: 'Chat and text' },
];

/** The booking link's own facts. The app always knows them, so nobody is asked. */
export const INVITE_FACTS: readonly TemplateVariable[] = [
  { key: 'link', label: 'Booking link', type: 'url' },
  { key: 'event', label: 'Event name' },
  { key: 'length', label: 'Length' },
];

const GUEST: TemplateVariable = {
  key: 'guest',
  label: 'Guest’s first name',
  placeholder: 'Sara',
  optional: true,
};
const GUEST_EMAIL: TemplateVariable = {
  key: 'guest_email',
  label: 'Guest’s email',
  type: 'email',
  placeholder: 'sara@example.com',
};
const YOUR_NAME: TemplateVariable = {
  key: 'your_name',
  label: 'Your name',
  placeholder: 'Omar Haddad',
  remember: true,
};
const REPLY_BY: TemplateVariable = {
  key: 'reply_by',
  label: 'Pick a time by',
  type: 'date',
  defaultValue: '@today+3b',
  optional: true,
};
const ROLE: TemplateVariable = {
  key: 'role',
  label: 'Role',
  placeholder: 'Backend engineer',
};
const TOPIC: TemplateVariable = {
  key: 'topic',
  label: 'Topic',
  placeholder: 'your order system',
};

export const INVITE_VARIABLES: readonly TemplateVariable[] = [
  GUEST,
  GUEST_EMAIL,
  ...INVITE_FACTS,
  REPLY_BY,
  ROLE,
  TOPIC,
  YOUR_NAME,
];

const HELLO = 'Hi {{guest | first | default: "there"}},';

export const INVITE_TEMPLATES: readonly InviteTemplate[] = [
  {
    id: 'plain-invite',
    title: 'Simple invite',
    category: 'invite',
    when: 'Works for almost any meeting.',
    payload: {
      subject: 'Pick a time: {{event}}',
      body: `${HELLO}

I would like to set up our {{length}}-minute {{event}}. Please pick a time that works for you:
{{link}}

You will see the times in your own time zone, and you can move the booking later from the confirmation email.

{{your_name}}`,
    },
    variables: [GUEST, YOUR_NAME],
  },
  {
    id: 'candidate-invite',
    title: 'Invite to an interview',
    category: 'invite',
    when: 'A candidate passed your first look.',
    tags: ['hiring', 'candidate'],
    payload: {
      subject: 'Next step: {{role}} interview',
      body: `${HELLO}

Thank you for applying for the {{role}} role. We liked your background and would like to meet you.

The next step is a {{length}}-minute {{event}}{{#if with_whom}} with {{with_whom}}{{/if}}. Please choose a time{{#if reply_by}} by {{reply_by | date: "full"}}{{/if}}:
{{link}}

If you need anything to take part comfortably, such as more time or captions, just reply and we will arrange it.

{{your_name}}`,
    },
    variables: [
      GUEST,
      ROLE,
      {
        key: 'with_whom',
        label: 'Who they will meet',
        placeholder: 'Lina, who leads the team',
        optional: true,
      },
      REPLY_BY,
      YOUR_NAME,
    ],
  },
  {
    id: 'reach-out-to-candidate',
    title: 'Reach out about a role',
    category: 'invite',
    when: 'They did not apply, and you think they would be a good fit.',
    tags: ['recruiter', 'sourcing'],
    payload: {
      subject: '{{role}}, and why I thought of you',
      body: `${HELLO}

I came across {{reason}} and thought of a role we are hiring for: {{role}}.

I know you did not ask for this message, so I will keep it short. If you are curious, take {{length}} minutes with me and I will tell you everything I can, including pay:
{{link}}

If the timing is wrong, a one-line "not now" is perfectly fine.

{{your_name}}`,
    },
    variables: [
      GUEST,
      ROLE,
      {
        key: 'reason',
        label: 'What you noticed',
        placeholder: 'your talk about search at the spring meetup',
      },
      YOUR_NAME,
    ],
  },
  {
    id: 'answer-inquiry',
    title: 'Answer to an inquiry',
    category: 'invite',
    when: 'Someone asked about your work and you want to talk first.',
    tags: ['lead', 'sales'],
    payload: {
      subject: 'About {{topic}}',
      body: `${HELLO}

Thank you for writing to us about {{topic}}. The quickest way to give you a useful answer is a short call.

Here are my open times for a {{length}}-minute {{event}}:
{{link}}

If you would rather write, reply with what you need and when you need it, and I will take it from there.

{{your_name}}`,
    },
    variables: [GUEST, TOPIC, YOUR_NAME],
  },
  {
    id: 'demo-invite',
    title: 'Invite to a demo',
    category: 'invite',
    when: 'They are interested and want to see it.',
    tags: ['demo', 'sales'],
    payload: {
      subject: 'See {{product}} with your own example',
      body: `${HELLO}

I would like to show you {{product}} using something from your own work, so you can judge it properly. It takes {{length}} minutes.

Pick a time here, and tell me the one thing you most want to see:
{{link}}

Feel free to bring a colleague who will use it.

{{your_name}}`,
    },
    variables: [
      GUEST,
      {
        key: 'product',
        label: 'Product or service',
        placeholder: 'Northwind Inventory',
        remember: true,
      },
      YOUR_NAME,
    ],
  },
  {
    id: 'new-customer-setup',
    title: 'Welcome and setup call',
    category: 'invite',
    when: 'Someone just became a customer.',
    tags: ['onboarding'],
    payload: {
      subject: 'Welcome. Let’s get you set up',
      body: `${HELLO}

Welcome, and thank you for choosing us.

Let’s spend {{length}} minutes getting everything ready together, so you can start using it the same day. Choose a time here:
{{link}}

Before we meet, please have {{bring}} ready. If you get stuck before then, reply to this email.

{{your_name}}`,
    },
    variables: [
      GUEST,
      {
        key: 'bring',
        label: 'What to have ready',
        placeholder: 'your product list and your logo',
      },
      YOUR_NAME,
    ],
  },
  {
    id: 'no-time-picked',
    title: 'Reminder to pick a time',
    category: 'follow-up',
    when: 'You sent the link a few days ago and heard nothing.',
    payload: {
      subject: 'Still happy to talk: {{event}}',
      body: `${HELLO}

A quick reminder about our {{event}}. You can still pick a time that suits you:
{{link}}

If none of them work, send me two that do and I will fit around you.

{{your_name}}`,
    },
    variables: [GUEST, YOUR_NAME],
  },
  {
    id: 'last-reminder',
    title: 'Last message before you stop',
    category: 'follow-up',
    when: 'Two reminders went unanswered. Close it kindly.',
    payload: {
      subject: 'Should I close this?',
      body: `${HELLO}

I have not heard back about {{topic}}, and I do not want to fill your inbox, so this is my last message for now.

If it is still useful, this link stays open: {{link}}

If not, no reply is needed. I wish you well with it.

{{your_name}}`,
    },
    variables: [GUEST, TOPIC, YOUR_NAME],
  },
  {
    id: 'missed-each-other',
    title: 'We missed each other',
    category: 'follow-up',
    when: 'They did not join, and you want to try again.',
    tags: ['no-show', 'reschedule'],
    payload: {
      subject: 'Let’s find another time',
      body: `${HELLO}

We missed each other for our {{event}} today. {{#if tone is "firm"}}I held the time for you, so please book again only if you still want to meet.{{else}}These things happen, and I hope everything is all right.{{/if}}

You can choose a new time here:
{{link}}

{{your_name}}`,
    },
    variables: [
      GUEST,
      {
        key: 'tone',
        label: 'Tone',
        type: 'choice',
        defaultValue: 'warm',
        options: [
          { value: 'warm', label: 'Warm' },
          { value: 'firm', label: 'Firm' },
        ],
      },
      YOUR_NAME,
    ],
  },
  {
    id: 'next-session',
    title: 'Book the next session',
    category: 'follow-up',
    when: 'You just finished one session and want the next one in the calendar.',
    tags: ['coaching', 'client', 'student'],
    payload: {
      subject: 'Your next session',
      body: `${HELLO}

Thank you for today. Before next time, please {{homework}}.

Book your next {{length}}-minute session while it is fresh{{#if reply_by}}. Good times go first, so I suggest doing it by {{reply_by | date: "weekday"}}{{/if}}:
{{link}}

{{your_name}}`,
    },
    variables: [
      GUEST,
      {
        key: 'homework',
        label: 'What to do before then',
        placeholder: 'write down three wins from this week',
      },
      { ...REPLY_BY, label: 'Book by' },
      YOUR_NAME,
    ],
  },
  {
    id: 'office-hours-announcement',
    title: 'Announce office hours',
    category: 'group',
    when: 'You are opening your time to a class, team or community.',
    tags: ['students', 'community', 'announcement'],
    payload: {
      subject: 'Office hours are open: {{topic}}',
      body: `Hi everyone,

I am opening office hours for {{topic}}. Each slot is {{length}} minutes, one person at a time.

Come with a question, a draft, or something that does not make sense yet. You do not need to be "far enough along".

Book here: {{link}}

If every slot is taken, check again in the evening. People do cancel.

{{your_name}}`,
    },
    variables: [TOPIC, YOUR_NAME],
  },
  {
    id: 'research-invite',
    title: 'Ask people to join research',
    category: 'group',
    when: 'You need people to talk to about how they do something.',
    tags: ['user research', 'interview'],
    payload: {
      subject: 'Could I learn from you for {{length}} minutes?',
      body: `Hello,

I am talking to people about {{topic}}, and I would value your view. It is a {{length}}-minute conversation, not a sales call, and there are no wrong answers.

{{#if thanks}}To thank you for your time, you will get {{thanks}}.

{{/if}}Pick any time here: {{link}}

You can stop at any point, and I will only share what you say without your name.

{{your_name}}`,
    },
    variables: [
      TOPIC,
      {
        key: 'thanks',
        label: 'Thank-you gift',
        placeholder: 'a $25 gift card',
        optional: true,
      },
      YOUR_NAME,
    ],
  },
  {
    id: 'chat-message',
    title: 'Chat message',
    category: 'short',
    when: 'For Slack, Teams or any work chat.',
    tags: ['slack', 'teams'],
    payload: {
      subject: '',
      body: 'Hi {{guest | first | default: "there"}}! Could we take {{length}} minutes for {{topic}}? Grab any slot that suits you: {{link}}',
    },
    variables: [GUEST, TOPIC],
  },
  {
    id: 'text-message',
    title: 'Text message',
    category: 'short',
    when: 'For customers who read texts sooner than email.',
    tags: ['sms', 'whatsapp', 'appointment'],
    payload: {
      subject: '',
      body: 'Hello {{guest | first | default: "there"}}, this is {{your_name}}. You can book your {{event}} here: {{link}} Reply to this message if you need help.',
    },
    variables: [GUEST, YOUR_NAME],
  },
  {
    id: 'network-message',
    title: 'Message to a new contact',
    category: 'short',
    when: 'You met or connected online and want a real conversation.',
    tags: ['linkedin', 'networking'],
    payload: {
      subject: '',
      body: `${HELLO} it was good to connect. I liked {{reason}}, and I would enjoy hearing more. If you are open to a {{length}}-minute call, here are my times: {{link}}`,
    },
    variables: [
      GUEST,
      {
        key: 'reason',
        label: 'What you liked',
        placeholder: 'your post about hiring your first engineer',
      },
    ],
  },
];

/** The template to open on: the last one used for an invite, or the best fit for the event. */
export function firstInvite(
  templates: readonly InviteTemplate[],
  recent: readonly string[],
  kind: 'meeting' | 'interview',
): InviteTemplate {
  const byId = new Map(templates.map((item) => [item.id, item]));
  const last = recent.flatMap((id) => byId.get(id) ?? [])[0];
  return (
    last ??
    byId.get(kind === 'interview' ? 'candidate-invite' : 'plain-invite') ??
    INVITE_TEMPLATES[0]!
  );
}
