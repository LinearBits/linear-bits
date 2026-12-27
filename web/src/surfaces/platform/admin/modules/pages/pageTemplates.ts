import { renderTemplatePayload, type TemplateDefinition } from '@linearbits/shared/templates';
import type { BlockNode } from '@linearbits/shared/blocks/types';
import { withFreshIds } from './pagesHelpers';

interface PageTemplatePayload {
  readonly summary: string;
  readonly root: readonly BlockNode[];
}

export interface PageTemplateChoice {
  readonly id: string;
  readonly title: string;
}

export type PageTemplate = TemplateDefinition<PageTemplatePayload>;

export const PAGE_TEMPLATE_CATEGORIES = [
  { id: 'help', label: 'Help' },
  { id: 'product', label: 'Product' },
  { id: 'learning', label: 'Learning' },
  { id: 'company', label: 'Company' },
] as const;

const block = (
  pluginId: string,
  data: Record<string, unknown>,
  children?: readonly BlockNode[],
): BlockNode => ({
  id: pluginId,
  pluginId,
  data,
  ...(children ? { children: [...children] } : {}),
});

const hero = (subtitle: string, ctaLabel: string, ctaHref: string) =>
  block('hero', { title: '{{title}}', subtitle, ctaLabel, ctaHref });
const text = (...lines: string[]) => block('text', { body: lines.join('\n') });
const cta = (label: string, href: string, variant: 'primary' | 'secondary' = 'primary') =>
  block('cta', { label, href, variant });
const grid = (columns: 2 | 3, ...items: readonly (readonly [string, string])[]) =>
  block('featureGrid', { columns, items: items.map(([title, body]) => ({ title, body })) });
const faq = (...items: readonly (readonly [string, string])[]) =>
  block('faq', { items: items.map(([question, answer]) => ({ question, answer })) });

/**
 * Whole pages to start from. `{{title}}` takes the new page's title; every other
 * blank stays in the text as `[[what belongs here]]` for the editor to replace.
 */
export const PAGE_TEMPLATES: readonly PageTemplate[] = [
  {
    id: 'help-article',
    title: 'Help article',
    category: 'help',
    when: 'One task, step by step',
    payload: {
      summary: 'How to [[do the task]] in LinearBits.',
      root: [
        hero(
          '[[What the reader can do after this page, in one sentence.]]',
          'Open LinearBits',
          '/learn',
        ),
        text('Before you start', '', '- [[What the reader needs, such as an account or a plan]]'),
        text(
          'Steps',
          '',
          '1. Open [[the page or menu]].',
          '2. Choose [[the button or option]].',
          '3. Check that [[what the reader should see now]].',
        ),
        faq(
          ['What if I do not see that option?', '[[The most common reason, and the fix]]'],
          ['Can I undo it?', '[[Yes or no, and how]]'],
        ),
      ],
    },
  },
  {
    id: 'getting-started',
    title: 'Getting started guide',
    category: 'help',
    when: 'A first visit in three steps',
    payload: {
      summary: 'Your first steps with [[feature or course]].',
      root: [
        hero('Three short steps, about [[number]] minutes.', 'Start now', '/learn'),
        block('container', { padding: 'normal' }, [
          text('Step 1: [[first thing to do]]', '', '[[How to do it, and what appears after]]'),
          text('Step 2: [[second thing to do]]', '', '[[How to do it, and what appears after]]'),
          text('Step 3: [[third thing to do]]', '', '[[How to do it, and what appears after]]'),
        ]),
        text('What to do next', '', '[[One suggestion for the next visit]]'),
        cta('Open your study plans', '/learn/plans'),
      ],
    },
  },
  {
    id: 'faq-page',
    title: 'Questions and answers',
    category: 'help',
    when: 'The same questions keep coming in',
    payload: {
      summary: 'Answers to common questions about [[topic]].',
      root: [
        hero('Short answers to the questions people ask most.', 'Open LinearBits', '/learn'),
        faq(
          ['What is [[topic]]?', '[[One or two plain sentences]]'],
          ['Who can use it?', '[[Free, Pro, or everyone]]'],
          ['What does it cost?', '[[The price, or where to see it]]'],
          ['Can I change my mind later?', '[[What can be changed, and until when]]'],
          ['Where do I get help?', '[[How to reach the team]]'],
        ),
        text('Is your question missing? Send it from the Feedback button in the app.'),
      ],
    },
  },
  {
    id: 'feature-page',
    title: 'Feature page',
    category: 'product',
    when: 'Show one feature to new people',
    payload: {
      summary: '[[Feature]]: what it does and who it is for.',
      root: [
        hero('[[What it does for the reader, in one sentence.]]', 'Try it', '/learn'),
        grid(
          3,
          ['[[First thing it does]]', '[[How that helps]]'],
          ['[[Second thing it does]]', '[[How that helps]]'],
          ['[[Third thing it does]]', '[[How that helps]]'],
        ),
        text('How it works', '', '[[Two or three sentences, with one real example]]'),
        faq(
          ['Is it free?', '[[Which plan includes it]]'],
          ['Does it work on a phone?', '[[Yes or no, and any limits]]'],
        ),
        cta('Try it', '/learn'),
      ],
    },
  },
  {
    id: 'release-notes',
    title: 'Release notes',
    category: 'product',
    when: 'List what changed in a release',
    payload: {
      summary: 'What changed in LinearBits in [[month and year]].',
      root: [
        hero('What is new, what is better, and what we fixed.', 'Open LinearBits', '/learn'),
        text(
          'New',
          '',
          '- [[New thing, and where to find it]]',
          '- [[New thing, and where to find it]]',
        ),
        text('Better', '', '- [[What works better now]]'),
        text('Fixed', '', '- [[What went wrong before, and that it is fixed]]'),
        text('Known problems', '', '- [[What does not work yet, and what to do for now]]'),
      ],
    },
  },
  {
    id: 'course-page',
    title: 'Course page',
    category: 'learning',
    when: 'Present a course before sign-up',
    payload: {
      summary: '[[Course]]: who it is for and what you will be able to do.',
      root: [
        hero('A course for [[who it is for]].', 'Start the first lesson', '/learn'),
        grid(
          3,
          ['[[First skill]]', '[[What the learner can do with it]]'],
          ['[[Second skill]]', '[[What the learner can do with it]]'],
          ['[[Third skill]]', '[[What the learner can do with it]]'],
        ),
        text(
          'What is inside',
          '',
          '- [[Number]] lessons',
          '- [[Number]] practice problems',
          '- About [[number]] hours of work',
        ),
        text('What you need first', '', '[[What the learner should already know]]'),
        faq(
          ['Do I need to finish it in one go?', '[[How progress is kept]]'],
          ['Is there a free part?', '[[Which lessons are free]]'],
        ),
        cta('Start the first lesson', '/learn'),
      ],
    },
  },
  {
    id: 'event-page',
    title: 'Live session or event',
    category: 'learning',
    when: 'Invite people to a date',
    payload: {
      summary: '[[Event]] on [[date]].',
      root: [
        hero('[[Day and date]] at [[start time and time zone]].', 'Save your place', '/'),
        text(
          'What we will cover',
          '',
          '- [[First topic]]',
          '- [[Second topic]]',
          '- [[Third topic]]',
        ),
        grid(
          2,
          ['Who it is for', '[[Level, role, or goal]]'],
          ['Who is speaking', '[[Name and what they do]]'],
        ),
        faq(
          ['Is it free?', '[[Yes, or the price]]'],
          ['Will there be a recording?', '[[Yes or no, and who gets it]]'],
        ),
        cta('Save your place', '/'),
      ],
    },
  },
  {
    id: 'learner-story',
    title: 'Learner story',
    category: 'company',
    when: 'Tell how one person used LinearBits',
    payload: {
      summary: 'How [[first name]] prepared for [[goal]].',
      root: [
        hero(
          '[[One sentence the learner agreed we can publish.]]',
          'See study plans',
          '/learn/plans',
        ),
        text('Where they started', '', '[[What was hard, in their own words]]'),
        text('What they did', '', '[[The plan, the weeks, and what a normal day looked like]]'),
        text('What changed', '', '[[A result they confirmed, with no number we cannot show]]'),
        cta('See study plans', '/learn/plans'),
      ],
    },
  },
  {
    id: 'policy-page',
    title: 'Policy page',
    category: 'company',
    when: 'Rules people need to find again',
    payload: {
      summary: 'Our rules for [[topic]], in plain words.',
      root: [
        hero('In force since [[date]].', 'Back to LinearBits', '/'),
        text('In short', '', '[[The rule in two sentences]]'),
        text('What this covers', '', '- [[First case]]', '- [[Second case]]'),
        text('What we do', '', '[[What the team does, and how fast]]'),
        text('What you can do', '', '[[How to ask, complain, or appeal]]'),
        text('Changes', '', '[[Date]]: [[what changed]]'),
      ],
    },
  },
  {
    id: 'contact-page',
    title: 'Contact page',
    category: 'company',
    when: 'Send people to the right place',
    payload: {
      summary: 'How to reach the LinearBits team.',
      root: [
        hero('Pick the way that fits your question.', 'Open LinearBits', '/learn'),
        grid(
          3,
          [
            'Something is broken',
            'Use the Feedback button in the app, so we see the page you were on.',
          ],
          ['Billing', '[[Email address or form for billing]]'],
          ['Schools and teams', '[[Email address or form for groups]]'],
        ),
        text('When you will hear from us', '', '[[Days and hours the team answers]]'),
      ],
    },
  },
];

/** The blocks and summary of a new page. The caller checks for unsaved work first. */
export function startPageFrom(
  template: PageTemplate,
  title: string,
): { summary: string; root: BlockNode[] } {
  const { summary, root } = renderTemplatePayload(
    template.payload,
    { title },
    {
      missing: 'keep',
    },
  );
  return { summary, root: root.map(withFreshIds) };
}
