import type { TemplateVariable } from '@linearbits/shared/templates';

export const CONCEPT: TemplateVariable = {
  key: 'concept',
  label: 'Concept',
  placeholder: 'consistent hashing',
  help: 'Write it the way it reads in the middle of a sentence.',
};

export const AUDIENCE: TemplateVariable = {
  key: 'audience',
  label: 'Who it is for',
  placeholder: 'backend engineers who have used a hash map',
  help: 'Name what they already know, not only their job.',
  optional: true,
  remember: true,
  options: [
    { value: 'people preparing for coding interviews' },
    { value: 'engineers in their first job' },
    { value: 'students who have not seen a proof yet' },
    { value: 'managers who work with engineers' },
  ],
};

export const LEVEL: TemplateVariable = {
  key: 'level',
  label: 'Level',
  type: 'choice',
  defaultValue: 'intermediate',
  options: [
    { value: 'beginner', label: 'New to it' },
    { value: 'intermediate', label: 'Has used it' },
    { value: 'advanced', label: 'Knows it well' },
  ],
};

const SOURCE: TemplateVariable = {
  key: 'source',
  label: 'Main source',
  placeholder: 'Author, A. (Year). Title of the paper or book. Publisher.',
  help: 'One source you have read. The article needs at least one before it is published.',
  optional: true,
};

/** A source field with real citations ready to pick for one field of study. */
export function sourceFrom(options: TemplateVariable['options']): TemplateVariable {
  return { ...SOURCE, options };
}

export const ALGORITHM_SOURCES = sourceFrom([
  {
    label: 'Introduction to Algorithms',
    value:
      'Cormen, T. H., Leiserson, C. E., Rivest, R. L., & Stein, C. (2022). Introduction to Algorithms (4th ed.). MIT Press.',
  },
  {
    label: 'Algorithms, 4th edition',
    value: 'Sedgewick, R., & Wayne, K. (2011). Algorithms (4th ed.). Addison-Wesley.',
  },
]);

export const SYSTEM_SOURCES = sourceFrom([
  {
    label: 'Designing Data-Intensive Applications',
    value: "Kleppmann, M. (2017). Designing Data-Intensive Applications. O'Reilly Media.",
  },
  {
    label: 'Site Reliability Engineering',
    value:
      "Beyer, B., Jones, C., Petoff, J., & Murphy, N. R. (Eds.). (2016). Site Reliability Engineering. O'Reilly Media.",
  },
]);

export const LEARNING_SOURCES = sourceFrom([
  {
    label: 'Test-enhanced learning, 2006',
    value:
      'Roediger, H. L., & Karpicke, J. D. (2006). Test-enhanced learning: Taking memory tests improves long-term retention. Psychological Science, 17(3), 249-255.',
  },
  {
    label: 'Effective learning techniques, 2013',
    value:
      "Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013). Improving students' learning with effective learning techniques. Psychological Science in the Public Interest, 14(1), 4-58.",
  },
  {
    label: 'Distributed practice, 2006',
    value:
      'Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006). Distributed practice in verbal recall tasks: A review and quantitative synthesis. Psychological Bulletin, 132(3), 354-380.',
  },
]);

/** What a saved article may ask for by name, so `{{concept}}` keeps its hint. */
export const ARTICLE_VARIABLES: readonly TemplateVariable[] = [CONCEPT, AUDIENCE, LEVEL, SOURCE];
