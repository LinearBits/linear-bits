import { resolveDynamicValue, type TemplateFormatOptions } from './format';
import { templateLabel } from './parse';
import type { TemplateOption, TemplateVariable, TemplateVariableType } from './types';

interface VariableHint {
  readonly match: RegExp;
  readonly type?: TemplateVariableType;
  readonly placeholder?: string;
  readonly options?: readonly string[];
}

/** Facts about the writer that stay true between uses. */
const STABLE_FACT =
  /\b(my|your|sender) (full )?(name|title|phone|email|website|portfolio)\b|\b(sign ?off|signature|notice period|time ?zone|portfolio|linkedin)\b/;

/**
 * What a variable's name says about its value. First match wins, so put the
 * narrow names above the broad ones.
 */
const HINTS: readonly VariableHint[] = [
  { match: /\be ?mail\b/, type: 'email', placeholder: 'name@example.com' },
  {
    match: /\b(phone|mobile|whats ?app|telephone)\b/,
    type: 'phone',
    placeholder: '+1 555 010 0199',
  },
  {
    match: /\b(url|link|website|portfolio|github|linkedin)\b/,
    type: 'url',
    placeholder: 'https://example.com',
  },
  {
    match: /\bnotice period\b/,
    placeholder: '2 weeks',
    options: ['Immediately', '1 week', '2 weeks', '1 month', '2 months', '3 months'],
  },
  {
    match: /\b(time ?zone)\b/,
    placeholder: 'GMT+2',
    options: ['GMT', 'CET', 'EET', 'GST', 'IST', 'EST', 'CST', 'PST'],
  },
  {
    match: /\b(currency)\b(?!.*\b(range|amount|salary)\b)/,
    placeholder: 'USD',
    options: ['USD', 'EUR', 'GBP', 'EGP', 'AED', 'SAR'],
  },
  {
    match: /\b(salary|compensation|pay|hourly|rate|currency|budget)\b.*\brange\b/,
    placeholder: '$90,000 to $110,000',
  },
  {
    match: /\b(discount|percent|percentage|vat rate|tax rate)\b/,
    type: 'percent',
    placeholder: '15',
  },
  {
    match: /\b(price|amount|total|budget|deposit|fee|cost|salary|balance|subtotal)\b/,
    type: 'money',
    placeholder: '1,200',
  },
  { match: /\b(start|starting|begin|joining|first day) ?date\b/, type: 'date' },
  {
    match:
      /\b(due|expiry|expiration|end|deadline|valid until|reply by|respond by)\b.*\b(date|day)\b|\b(deadline|valid until|expires?( on)?|due( by)?|reply by)\b/,
    type: 'date',
  },
  { match: /\b(interview|meeting|call|visit|follow up) ?(date|day)\b/, type: 'date' },
  { match: /\b(today|issue date|invoice date|date issued)\b/, type: 'date' },
  {
    match: /\bdates\b|\bdate (and|or|range)\b|\bdate\/time\b/,
    placeholder: 'Tuesday 3 March at 10:00',
  },
  { match: /\bdate\b/, type: 'date' },
  { match: /\btimes\b/, placeholder: 'Tuesday or Thursday after 14:00' },
  { match: /\b(start|end|opening|closing|call|meeting|interview)? ?time$/, type: 'time' },
  {
    match: /\b(duration|length|how long)\b/,
    placeholder: '30 minutes',
    options: ['15 minutes', '30 minutes', '45 minutes', '60 minutes', '90 minutes'],
  },
  {
    match: /\b(work ?place|work ?style|remote|hybrid|on ?site)\b/,
    placeholder: 'Hybrid',
    options: ['Remote', 'Hybrid', 'On site'],
  },
  {
    match: /\b(employment|contract|job) type\b/,
    placeholder: 'Full time',
    options: ['Full time', 'Part time', 'Contract', 'Internship', 'Temporary'],
  },
  {
    match: /\b(seniority|level|grade)\b/,
    placeholder: 'Senior',
    options: ['Junior', 'Mid-level', 'Senior', 'Lead', 'Principal'],
  },
  {
    match: /\b(department|team)\b/,
    placeholder: 'Engineering',
    options: ['Engineering', 'Sales', 'Operations', 'Finance', 'Marketing', 'People', 'Support'],
  },
  {
    match: /\b(payment terms|terms)\b/,
    placeholder: 'Due in 30 days',
    options: [
      'Due on receipt',
      'Due in 7 days',
      'Due in 14 days',
      'Due in 30 days',
      'Due in 60 days',
    ],
  },
  {
    match: /\b(priority|urgency)\b/,
    placeholder: 'Medium',
    options: ['Low', 'Medium', 'High', 'Urgent'],
  },
  {
    match: /\b(meeting|video) ?(tool|app|platform)\b/,
    placeholder: 'Google Meet',
    options: ['Google Meet', 'Zoom', 'Microsoft Teams', 'Phone'],
  },
  {
    match: /\b(how many|number of|count|quantity|qty|headcount|years?)\b/,
    type: 'number',
    placeholder: '5',
  },
  {
    match: /\b(invoice|order|quote|reference|ticket|policy|account) ?(number|no|id)\b/,
    placeholder: 'INV-1042',
  },
  {
    match: /\b(company|employer|organi[sz]ation|business|shop|store)( name)?$/,
    placeholder: 'Northwind',
  },
  { match: /\b(role|job title|position|title of the role)\b/, placeholder: 'Product designer' },
  {
    match: /\b(first name|contact( name)?|recruiter( name)?|hiring manager|interviewer( name)?)\b/,
    placeholder: 'Sara',
  },
  {
    match: /\b(your|my|full|sender|candidate|customer|client|employee|manager|supplier) ?name\b/,
    placeholder: 'Sara Haddad',
  },
  { match: /\b(city|location|address|office|venue|branch)\b/, placeholder: 'Cairo' },
  { match: /\b(school|university|college)\b/, placeholder: 'Cairo University' },
  {
    match: /\b(degree|certification|certificate|qualification)\b/,
    placeholder: 'BSc Computer Science',
  },
  { match: /\b(skills?|tools?|stack|technolog(y|ies))\b/, placeholder: 'React and TypeScript' },
  {
    match: /\b(metric|measurable|result|outcome|impact)\b/,
    placeholder: 'cut checkout time by 30%',
  },
  { match: /\b(project|product|feature|initiative)\b/, placeholder: 'Customer portal' },
  { match: /\b(topic|subject|agenda)\b/, placeholder: 'Quarterly planning' },
  {
    match: /\b(notes?|details?|summary|message|description|example|situation|reason|story)\b/,
    type: 'longText',
    placeholder: 'One or two sentences',
  },
];

const choices = (values: readonly string[] | undefined): readonly TemplateOption[] | undefined =>
  values?.map((value) => ({ value }));

/**
 * Turn a bare name into a typed variable with an example and ready answers. It
 * never invents a default: a guessed date or salary would be sent as a fact.
 */
export function inferTemplateVariable(
  key: string,
  label: string = templateLabel(key),
): TemplateVariable {
  const text = `${label} ${templateLabel(key)}`.toLowerCase();
  const hint = HINTS.find((item) => item.match.test(label.toLowerCase()) || item.match.test(text));
  const remember = STABLE_FACT.test(text) ? { remember: true } : {};
  if (!hint) return { key, label, type: 'text', ...remember };
  return {
    key,
    label,
    type: hint.type ?? 'text',
    ...remember,
    ...(hint.placeholder ? { placeholder: hint.placeholder } : {}),
    ...(hint.options ? { options: choices(hint.options) } : {}),
  };
}

/** An example to show in an empty field when the author gave none. */
export function variablePlaceholder(variable: TemplateVariable): string {
  if (variable.placeholder) return variable.placeholder;
  const inferred = inferTemplateVariable(variable.key, variable.label).placeholder;
  return inferred ?? variable.label;
}

const TYPE_PICKS: Partial<Readonly<Record<TemplateVariableType, readonly TemplateOption[]>>> = {
  date: [
    { value: '@today', label: 'Today' },
    { value: '@tomorrow', label: 'Tomorrow' },
    { value: '@today+3b', label: 'In 3 working days' },
    { value: '@today+7d', label: 'In a week' },
    { value: '@today+14d', label: 'In 2 weeks' },
    { value: '@monthEnd', label: 'End of month' },
  ],
  time: [
    { value: '09:00', label: '9:00' },
    { value: '10:00', label: '10:00' },
    { value: '14:00', label: '14:00' },
    { value: '16:00', label: '16:00' },
  ],
  percent: ['5', '10', '15', '20', '25'].map((value) => ({ value, label: `${value}%` })),
};

/** Ready answers for a field, with moving dates worked out for today. */
export function variableQuickPicks(
  variable: TemplateVariable,
  options: TemplateFormatOptions = {},
): TemplateOption[] {
  const picks =
    variable.options ??
    TYPE_PICKS[variable.type ?? 'text'] ??
    inferTemplateVariable(variable.key, variable.label).options ??
    [];
  return picks.map((pick) => ({
    value: resolveDynamicValue(pick.value, options),
    label: pick.label ?? pick.value,
  }));
}
