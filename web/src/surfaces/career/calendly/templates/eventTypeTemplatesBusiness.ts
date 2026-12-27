import type { EventTypeTemplate } from './eventTypeTemplates';
import { NOTICE, PLACE, PLACE_LINE, lengthVariable, timing } from './eventTypeVariables';

const BUSINESS = {
  key: 'business',
  label: 'Your business',
  sources: ['company'],
  placeholder: 'Northwind Studio',
  optional: true,
  remember: true,
  group: 'About you',
} as const;

const PRODUCT = {
  key: 'product',
  label: 'Product or service',
  placeholder: 'Northwind Inventory',
  remember: true,
  group: 'About you',
} as const;

/** Sales, support and consulting. */
export const BUSINESS_TEMPLATES: readonly EventTypeTemplate[] = [
  {
    id: 'discovery-call',
    title: 'Discovery call',
    category: 'sales',
    when: 'A new lead wants to talk before you quote anything.',
    tags: ['lead', 'sales', 'first call'],
    payload: {
      title: 'Discovery call{{#if business}} with {{business}}{{/if}}',
      location: PLACE_LINE,
      description: `A first call to see if we are a good fit. No slides and no pressure.

We will talk about
• What you are trying to get done, and by when
• How you do it today, and what it costs you in time or money
• What a good result looks like

If we can help, you will leave with a clear next step. If we cannot, I will say so and try to point you to someone who can.`,
      kind: 'meeting',
      ...timing(30, 5, 10, NOTICE.hours(4), 21),
    },
    variables: [BUSINESS, lengthVariable([20, 30, 45], 30), PLACE],
  },
  {
    id: 'product-demo',
    title: 'Product demo',
    category: 'sales',
    when: 'People ask to see how it works.',
    tags: ['demo', 'software', 'walkthrough'],
    payload: {
      title: 'Demo of {{product}}',
      location: PLACE_LINE,
      description: `See {{product}} with your own work in mind.

We start with 5 minutes about you, then I show only the parts that matter to your team, and we leave time for hard questions. Colleagues are welcome, so please forward the invite.

When you book, tell us what you would most like to see.`,
      kind: 'meeting',
      ...timing(30, 10, 10, NOTICE.hours(6), 30),
    },
    variables: [PRODUCT, lengthVariable([30, 45, 60]), PLACE],
  },
  {
    id: 'quote-walkthrough',
    title: 'Quote walkthrough',
    category: 'sales',
    when: 'You sent a quote and want to answer questions before they decide.',
    tags: ['proposal', 'closing'],
    payload: {
      title: 'Go through your quote',
      location: PLACE_LINE,
      description: `We will go through the quote together: what is included, what is not, and what you can change to fit your budget.

Please invite anyone who will help make the decision, so nobody has to repeat the questions later.`,
      kind: 'meeting',
      ...timing(30, 5, 10, NOTICE.hours(3), 14),
    },
    variables: [lengthVariable([20, 30, 45], 30), PLACE],
  },
  {
    id: 'account-review',
    title: 'Customer review meeting',
    category: 'sales',
    when: 'You look back and plan ahead with a customer every few months.',
    tags: ['account', 'QBR', 'renewal'],
    payload: {
      title: '{{period}} review{{#if business}} with {{business}}{{/if}}',
      location: PLACE_LINE,
      description: `Time to step back and look at how things are going.

• What went well, and the numbers behind it
• What got in your way, and what we will do about it
• Your plans for the next few months

If you have a report you use inside your team, please bring it.`,
      kind: 'meeting',
      ...timing(45, 15, 15, NOTICE.days(3), 60),
    },
    variables: [
      {
        key: 'period',
        label: 'How often',
        type: 'choice',
        defaultValue: 'Quarterly',
        options: [{ value: 'Monthly' }, { value: 'Quarterly' }, { value: 'Yearly' }],
        group: 'Meeting',
      },
      BUSINESS,
      lengthVariable([45, 60]),
      PLACE,
    ],
  },
  {
    id: 'support-session',
    title: 'Live support session',
    category: 'support',
    when: 'A problem is easier to fix on a shared screen than by email.',
    tags: ['help', 'troubleshooting', 'screen share'],
    payload: {
      title: 'Support session: {{product}}',
      location: PLACE_LINE,
      description: `We will look at the problem together on a shared screen.

To save time, please have ready
• The account or order it happened on
• What you did, what you expected, and what you saw
• A screenshot, if you have one

Please never share a password. We will not ask for one.`,
      kind: 'meeting',
      ...timing(30, 5, 10, NOTICE.hours(1), 7),
    },
    variables: [PRODUCT, lengthVariable([15, 30, 45], 30), PLACE],
  },
  {
    id: 'customer-setup',
    title: 'Setup call for new customers',
    category: 'support',
    when: 'Someone just bought and you want them using it this week.',
    tags: ['onboarding', 'getting started'],
    payload: {
      title: 'Set up {{product}} together',
      location: PLACE_LINE,
      description: `Welcome. By the end of this call {{product}} will be set up and you will have done your first real task in it.

Please join from the computer you will use, and bring someone who will use it every day. If you have a list of products, customers or files to bring in, send it to us the day before.`,
      kind: 'meeting',
      ...timing(45, 10, 15, NOTICE.days(1), 21),
    },
    variables: [PRODUCT, lengthVariable([45, 60, 90]), PLACE],
  },
  {
    id: 'service-visit',
    title: 'Home or site visit',
    category: 'support',
    when: 'You go to the customer to measure, repair or install.',
    tags: ['technician', 'repair', 'installation', 'on site'],
    payload: {
      title: '{{service}} visit',
      location: 'At your address',
      description: `We come to you{{#if area}}. We cover {{area}}{{/if}}.

When you book, please give us the full address, a phone number, and where to park. Someone over 18 needs to be there. We will call when we are on the way.`,
      kind: 'meeting',
      ...timing(60, 30, 30, NOTICE.days(1), 30),
    },
    variables: [
      {
        key: 'service',
        label: 'Service',
        placeholder: 'Air conditioner repair',
        remember: true,
        group: 'About you',
      },
      {
        key: 'area',
        label: 'Area you cover',
        placeholder: 'the city center and the east side',
        optional: true,
        remember: true,
        group: 'About you',
      },
      lengthVariable([60, 90, 120]),
    ],
  },
  {
    id: 'free-consultation',
    title: 'Free consultation',
    category: 'consulting',
    when: 'You give new clients a short first talk at no cost.',
    tags: ['adviser', 'lawyer', 'accountant', 'freelancer'],
    payload: {
      title: 'Free {{length}}-minute consultation{{#if topic}}: {{topic}}{{/if}}',
      location: PLACE_LINE,
      description: `A free first talk{{#if topic}} about {{topic}}{{/if}}. Tell me what is going on, and I will tell you what I would do next and whether you need me for it.

This call is general advice. If we decide to work together, I will send the scope and price in writing first.`,
      kind: 'meeting',
      ...timing(20, 5, 10, NOTICE.hours(12), 21),
    },
    variables: [
      {
        key: 'topic',
        label: 'What you advise on',
        placeholder: 'small business taxes',
        optional: true,
        remember: true,
        group: 'About you',
      },
      lengthVariable([20, 30]),
      PLACE,
    ],
  },
  {
    id: 'paid-advice',
    title: 'Paid advice session',
    category: 'consulting',
    when: 'You charge for an hour of your time.',
    tags: ['consultant', 'expert', 'billing'],
    payload: {
      title: 'Advice session: {{topic}}',
      location: PLACE_LINE,
      description: `One focused session on {{topic}}. Send me your documents or questions the day before, and I will read them so we can use the whole time.

Price: {{price}} for {{length}} minutes. {{payment}}

After the call you get a short note with what we decided. You can move or cancel up to {{notice}} before.`,
      kind: 'meeting',
      ...timing(60, 15, 15, NOTICE.days(2), 45),
    },
    variables: [
      {
        key: 'topic',
        label: 'What you advise on',
        placeholder: 'pricing for online shops',
        remember: true,
        group: 'About you',
      },
      {
        key: 'price',
        label: 'Price',
        placeholder: '$120',
        help: 'Write the currency too. Guests see this.',
        group: 'Payment',
      },
      {
        key: 'payment',
        label: 'How they pay',
        placeholder: 'I will send an invoice after you book.',
        options: [
          { value: 'I will send an invoice after you book.', label: 'Invoice' },
          { value: 'I will send a payment link after you book.', label: 'Payment link' },
          { value: 'You can pay in person.', label: 'In person' },
        ],
        group: 'Payment',
      },
      {
        key: 'notice',
        label: 'Free to cancel until',
        options: [{ value: '12 hours' }, { value: '24 hours' }, { value: '48 hours' }],
        placeholder: '24 hours',
        group: 'Payment',
      },
      lengthVariable([45, 60, 90], 60),
      PLACE,
    ],
  },
  {
    id: 'project-kickoff',
    title: 'Project kickoff',
    category: 'consulting',
    when: 'The deal is signed and the work starts.',
    tags: ['client', 'agency', 'start'],
    payload: {
      title: 'Kickoff: {{project}}',
      location: PLACE_LINE,
      description: `We start {{project}} together.

By the end of the hour we will agree on
• What we are making, and what is out of scope
• Who decides, and who needs to be kept informed
• The first three dates
• Where we share files and how often we talk

Please invite the person who will approve the work.`,
      kind: 'meeting',
      ...timing(60, 15, 15, NOTICE.days(2), 30),
    },
    variables: [
      { key: 'project', label: 'Project', placeholder: 'the new website', group: 'Meeting' },
      lengthVariable([60, 90]),
      PLACE,
    ],
  },
];
