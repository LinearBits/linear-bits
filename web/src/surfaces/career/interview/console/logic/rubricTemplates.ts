import type { RubricCriterion } from '@/platform/api/interviewApi';

export interface RubricTemplateCriterion {
  label: string;
  weight: number; // weight >= 1
  /** An example of evidence worth writing down, shown as the comment's placeholder. */
  lookFor?: string | undefined;
}

export interface RubricTemplate {
  id: string;
  label: string;
  description: string;
  category?: string | undefined;
  /** When to reach for it, in one short phrase. */
  when?: string | undefined;
  criteria: RubricTemplateCriterion[];
}

export const DEFAULT_RUBRIC_TEMPLATE_ID = 'balanced';

export const RUBRIC_CATEGORIES = [
  { id: 'general', label: 'General' },
  { id: 'engineering', label: 'Engineering' },
  { id: 'product', label: 'Product and design' },
  { id: 'leadership', label: 'Leadership' },
  { id: 'customer', label: 'Customer facing' },
] as const;

const on = (label: string, weight: number, lookFor: string): RubricTemplateCriterion => ({
  label,
  weight,
  lookFor,
});

export const RUBRIC_TEMPLATES: RubricTemplate[] = [
  {
    id: 'balanced',
    label: 'Balanced Scorecard',
    description: 'General-purpose evaluation across the core signals for most roles.',
    category: 'general',
    when: 'Any role, or a first round',
    criteria: [
      on('Problem Solving', 3, 'Split the problem into parts before starting'),
      on('Technical Depth', 3, 'Explained why the index helped, not only that it did'),
      on('Communication', 2, 'Said what they were doing and checked that I followed'),
      on('Collaboration', 2, 'Took my hint and built on it'),
      on('Role Fit', 1, 'Wants to own a product area, which this role offers'),
    ],
  },
  {
    id: 'coding',
    label: 'Algorithms',
    description: 'Hands-on algorithms / coding assessment focused on implementation quality.',
    category: 'engineering',
    when: 'A live coding round',
    criteria: [
      on('Problem Solving', 3, 'Named the pattern, then tried it on a small case'),
      on('Code Quality', 3, 'Clear names, short functions, nothing left unused'),
      on('Correctness', 3, 'Caught the empty-list case without a prompt'),
      on('Complexity Analysis', 2, 'Gave O(n log n) and said where the log comes from'),
      on('Communication', 1, 'Talked through each step while typing'),
    ],
  },
  {
    id: 'system-design',
    label: 'System Design',
    description: 'Architecture and design evaluation for senior and staff candidates.',
    category: 'engineering',
    when: 'Senior and staff loops',
    criteria: [
      on('Requirements Clarification', 2, 'Asked for read and write volume before drawing'),
      on('High-Level Architecture', 3, 'Drew the write path end to end'),
      on('Scalability', 3, 'Found the hot partition and changed the key'),
      on('Trade-off Analysis', 3, 'Chose eventual consistency and named what it costs'),
      on('Communication', 1, 'Kept the diagram readable as it grew'),
    ],
  },
  {
    id: 'behavioral',
    label: 'Behavioral Interview',
    description: 'Values, collaboration, and past-experience signals.',
    category: 'general',
    when: 'A round built on past stories',
    criteria: [
      on('Communication', 3, 'Told the story in order and kept it under three minutes'),
      on('Collaboration', 3, 'Described the other side fairly in a disagreement'),
      on('Ownership', 2, 'Said "I" for their part and "we" for the team'),
      on('Impact', 2, 'Gave a number: support tickets fell by a third'),
      on('Culture Fit', 1, 'Asked how we handle mistakes'),
    ],
  },
  {
    id: 'full-loop',
    label: 'Full Loop Summary',
    description: 'Comprehensive rollup spanning coding, design, and behavioral signals.',
    category: 'general',
    when: 'The combined view after a full loop',
    criteria: [
      on('Coding Ability', 3, 'Two of two coding rounds finished with tests'),
      on('System Design', 3, 'Strong on data model, thin on failure handling'),
      on('Problem Solving', 3, 'Same careful approach in every round'),
      on('Communication', 2, 'All interviewers said they were easy to follow'),
      on('Collaboration', 2, 'Pairing round: asked for input at each decision'),
      on('Leadership', 1, 'Led a migration across two teams'),
      on('Role Fit', 1, 'Prefers backend work, this team is mostly backend'),
    ],
  },
  {
    id: 'frontend',
    label: 'Frontend Engineering',
    description: 'Building a working interface: state, accessibility, speed and care for detail.',
    category: 'engineering',
    when: 'A build-a-component round',
    criteria: [
      on('Component Design', 3, 'Kept the state in one place and passed it down'),
      on('Accessibility', 2, 'Used a real button and tested it with the keyboard'),
      on('State and Data Flow', 3, 'Handled loading, empty and failed requests'),
      on('Performance', 2, 'Stopped the list from re-rendering on each key press'),
      on('Visual Judgment', 1, 'Noticed the misaligned label and fixed it'),
      on('Communication', 1, 'Explained the trade-off before adding a library'),
    ],
  },
  {
    id: 'backend-api',
    label: 'Backend and API',
    description: 'Designing an endpoint that stays correct when requests repeat, race or fail.',
    category: 'engineering',
    when: 'A service or API round',
    criteria: [
      on('API Design', 3, 'Paged the list and returned a useful error body'),
      on('Data Modeling', 3, 'Added the unique constraint, not only a check in code'),
      on('Failure Handling', 3, 'Made the payment call safe to retry'),
      on('Security', 2, 'Checked the owner of the record, not just the login'),
      on('Testing', 2, 'Wrote the test for two requests at once'),
      on('Observability', 1, 'Logged the request id and the time taken'),
    ],
  },
  {
    id: 'data-ml',
    label: 'Data and Machine Learning',
    description: 'Framing the question, trusting the data, and measuring the result honestly.',
    category: 'engineering',
    when: 'Data science, analytics and ML roles',
    criteria: [
      on('Problem Framing', 3, 'Turned "reduce churn" into one measurable target'),
      on('Data Quality', 2, 'Asked why a tenth of the rows had no date'),
      on('Method Choice', 3, 'Started with a simple baseline and beat it'),
      on('Evaluation', 3, 'Split by time so the test set stayed in the future'),
      on('SQL and Coding', 2, 'Wrote the window function without help'),
      on('Explaining Results', 2, 'Gave the finding in one sentence for a non-expert'),
    ],
  },
  {
    id: 'code-review',
    label: 'Code Review',
    description: 'Reading someone else’s change, finding what matters and saying it kindly.',
    category: 'engineering',
    when: 'The candidate reviews a pull request',
    criteria: [
      on('Finds Real Defects', 3, 'Spotted the missing await in the save path'),
      on('Sets Priorities', 3, 'Raised the data loss first and the naming last'),
      on('Reads the Context', 2, 'Opened the caller before judging the change'),
      on('Suggests a Fix', 2, 'Wrote the three-line version in the comment'),
      on('Tone', 2, 'Asked a question where they were not sure'),
    ],
  },
  {
    id: 'debugging',
    label: 'Debugging and Incidents',
    description: 'Working from symptom to cause under time pressure without guessing.',
    category: 'engineering',
    when: 'On-call, platform and support engineering',
    criteria: [
      on('Reproduces First', 3, 'Got a failing case before changing any code'),
      on('Narrows the Cause', 3, 'Halved the search with one log line'),
      on('Uses the Evidence', 2, 'Read the stack trace from the bottom up'),
      on('Safe Fix', 2, 'Rolled back first, then looked for the cause'),
      on('Prevents a Repeat', 1, 'Added the alert that would have caught it'),
    ],
  },
  {
    id: 'early-career',
    label: 'Internship and New Grad',
    description: 'Potential over experience: how they learn, ask and carry a hint forward.',
    category: 'engineering',
    when: 'Interns, graduates and career changers',
    criteria: [
      on('Learns in the Room', 3, 'Used my hint again in the next part on their own'),
      on('Fundamentals', 2, 'Knew when a map beats a list'),
      on('Asks Good Questions', 2, 'Checked what an empty input should return'),
      on('Persistence', 2, 'Got stuck, stepped back and tried a smaller case'),
      on('Motivation', 1, 'Built a bus-time app because they needed one'),
    ],
  },
  {
    id: 'engineering-manager',
    label: 'Engineering Manager',
    description: 'Growing people, delivering through a team and making calls with partial facts.',
    category: 'leadership',
    when: 'First-line and senior managers',
    criteria: [
      on('Grows People', 3, 'Named who they promoted and what they did for them'),
      on('Hard Conversations', 3, 'Gave the feedback in week two, not at review time'),
      on('Delivery', 3, 'Cut scope with the product lead and kept the date'),
      on('Technical Judgment', 2, 'Knew which risk to go and look at personally'),
      on('Hiring', 2, 'Changed the loop after two bad hires'),
      on('Works Across Teams', 2, 'Got a shared roadmap with the platform team'),
    ],
  },
  {
    id: 'product-manager',
    label: 'Product Manager',
    description: 'Finding the right problem, choosing what not to build and proving it worked.',
    category: 'product',
    when: 'Product sense and execution rounds',
    criteria: [
      on('Customer Insight', 3, 'Quoted what three customers said, in their words'),
      on('Prioritization', 3, 'Said no to the largest request and explained why'),
      on('Defines Success', 2, 'Picked one number and the point where they would stop'),
      on('Works With Engineering', 2, 'Asked what the cheap version would be'),
      on('Written Clarity', 1, 'The one-page brief needed no follow-up'),
      on('Business Sense', 2, 'Knew which plan the customers were paying for'),
    ],
  },
  {
    id: 'product-design',
    label: 'Product Design',
    description: 'A portfolio or design exercise: the reasoning behind the screens.',
    category: 'product',
    when: 'Portfolio reviews and design exercises',
    criteria: [
      on('Problem Understanding', 3, 'Started from the task, not from the screen'),
      on('Exploration', 2, 'Showed two routes they dropped and why'),
      on('Interaction Craft', 3, 'Worked out the empty, error and long-text states'),
      on('Visual Craft', 2, 'Consistent spacing, clear order of importance'),
      on('Uses Evidence', 2, 'Changed the flow after five usability sessions'),
      on('Takes Critique', 2, 'Asked what I was worried about before defending it'),
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    description: 'A discovery role-play or pipeline review, scored on what the buyer would feel.',
    category: 'customer',
    when: 'Account executives and sales development',
    criteria: [
      on('Discovery', 3, 'Asked what happens if nothing changes'),
      on('Listening', 3, 'Repeated my problem back better than I said it'),
      on('Handles Objections', 2, 'Stayed curious when I said it cost too much'),
      on('Next Step', 2, 'Left with a date, a time and who will be there'),
      on('Pipeline Discipline', 2, 'Knew the stage and close plan of each deal'),
      on('Honesty', 2, 'Told me what the product does not do'),
    ],
  },
  {
    id: 'customer-support',
    label: 'Customer Support',
    description: 'A sample ticket or call: solving it, and how the customer feels afterwards.',
    category: 'customer',
    when: 'Support, success and front desk roles',
    criteria: [
      on('Empathy', 3, 'Named the frustration before the fix'),
      on('Problem Diagnosis', 3, 'Asked the one question that split the causes'),
      on('Clear Writing', 2, 'Three short steps, no jargon'),
      on('Product Knowledge', 1, 'Found the right help page in under a minute'),
      on('Knows When to Escalate', 2, 'Passed it on with the logs and a summary'),
      on('Follow-through', 2, 'Said when they would write back, then did'),
    ],
  },
];

function kebab(label: string): string {
  return label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function getRubricTemplate(id: string | null | undefined): RubricTemplate {
  const match = RUBRIC_TEMPLATES.find((template) => template.id === id);
  if (match) {
    return match;
  }
  const fallback = RUBRIC_TEMPLATES.find((template) => template.id === DEFAULT_RUBRIC_TEMPLATE_ID);
  if (!fallback) {
    throw new Error(`Default rubric template '${DEFAULT_RUBRIC_TEMPLATE_ID}' is missing`);
  }
  return fallback;
}

/** An unscored scorecard with one row per criterion. */
export function buildRubric(template: Pick<RubricTemplate, 'criteria'>): RubricCriterion[] {
  const used = new Set<string>();
  return template.criteria.map((criterion, index) => {
    // A name with no Latin letters has no slug, and two names can share one.
    const slug = kebab(criterion.label) || String(index + 1);
    const id = used.has(slug) ? `rubric-${slug}-${index + 1}` : `rubric-${slug}`;
    used.add(slug);
    return { id, label: criterion.label, score: 0, comment: '' };
  });
}

export function buildRubricFromTemplate(id: string): RubricCriterion[] {
  return buildRubric(getRubricTemplate(id));
}
