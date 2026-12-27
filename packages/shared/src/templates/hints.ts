import { resolveDynamicText, type TemplateFormatOptions } from './format';
import { readyOption } from './movingLabel';
import { templateLabel } from './parse';
import type { TemplateOption, TemplateVariable, TemplateVariableType } from './types';

interface VariableHint {
  readonly match: RegExp;
  readonly type?: TemplateVariableType;
  readonly placeholder?: string;
  readonly options?: readonly string[];
  /** Still fits when the name offers a choice of things: "Date or notice period". */
  readonly mixed?: boolean;
}

/** A name for more than one thing. An email check, or one ready answer, would refuse the other. */
const SEVERAL_THINGS = /,|\b(and|or|with)\b/;

/** Facts about the writer that stay true between uses. */
const STABLE_FACT =
  /\b(my|your|sender) (full )?(name|title|phone|email|website|portfolio)\b|\b(sign ?off|signature|notice period|time ?zone|portfolio|linkedin)\b/;

/**
 * What a variable's name says about its value. First match wins, so put the
 * narrow names above the broad ones. A match with ready answers has to be the
 * whole name: "Team" is a department, "Team priority" and "How the team changed" are not.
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
    mixed: true,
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
  {
    // Lead time, next time and full time are not on a clock.
    match:
      /^((the|new|your|planned) )?((start|starting|end|finish|opening|closing|call|meeting|interview|visit|event|session|appointment|arrival|pick ?up|check ?(in|out)|release) )?time$/,
    type: 'time',
  },
  {
    match: /^((the|your|call|meeting|interview|visit|session|event|lesson) )?(duration|length)$/,
    placeholder: '30 minutes',
    options: ['15 minutes', '30 minutes', '45 minutes', '60 minutes', '90 minutes'],
  },
  {
    match: /\b(work ?place|work ?style|remote|hybrid|on ?site)\b/,
    mixed: true,
    placeholder: 'Hybrid',
    options: ['Remote', 'Hybrid', 'On site'],
  },
  {
    match: /\b(employment|contract|job) type\b/,
    placeholder: 'Full time',
    options: ['Full time', 'Part time', 'Contract', 'Internship', 'Temporary'],
  },
  {
    match: /^((the|your|job|role|experience|seniority|career) )?(seniority|level|grade)$/,
    placeholder: 'Senior',
    options: ['Junior', 'Mid-level', 'Senior', 'Lead', 'Principal'],
  },
  {
    match:
      /^((the|your|my|new|current|hiring) )?(department|team)( name| now| you (want|are joining))?$/,
    placeholder: 'Engineering',
    options: ['Engineering', 'Sales', 'Operations', 'Finance', 'Marketing', 'People', 'Support'],
  },
  {
    // Terms of a sale or an offer are not terms of payment.
    match: /\bpayment terms\b|^terms$/,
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
    match: /^((the|task|ticket|request) )?(priority|urgency)( level)?$/,
    placeholder: 'Medium',
    options: ['Low', 'Medium', 'High', 'Urgent'],
  },
  {
    match: /\b(meeting|video) ?(tool|app|platform)\b/,
    placeholder: 'Google Meet',
    options: ['Google Meet', 'Zoom', 'Microsoft Teams', 'Phone'],
  },
  {
    match: /\b(how many|number of|count|quantity|qty|headcount|years)\b/,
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
  { match: /\b(city|location|(?<!e ?mail )address|office|venue|branch)\b/, placeholder: 'Cairo' },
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

/** A name longer than this says nothing more, and would only slow the search. */
const NAME_LIMIT = 200;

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
  const name = label.slice(0, NAME_LIMIT).toLowerCase();
  const keyName = templateLabel(key.slice(0, NAME_LIMIT)).toLowerCase();
  const several = SEVERAL_THINGS.test(name);
  // Ready answers go by the label a person reads: a field called "Conditions" whose
  // key is `terms` is not asking when to pay.
  const hint = HINTS.find((item) => {
    if (several && !item.mixed && (item.type || item.options)) return false;
    return item.match.test(name) || (!item.options && item.match.test(keyName));
  });
  const remember = STABLE_FACT.test(`${name} ${keyName}`) ? { remember: true } : {};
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
  if (variable.placeholder) return resolveDynamicText(variable.placeholder);
  const inferred = inferTemplateVariable(variable.key, variable.label);
  const fits = isWords(variable) || inferred.type === variable.type;
  return (fits ? inferred.placeholder : undefined) ?? variable.label;
}

const isWords = ({ type = 'text' }: TemplateVariable) => type === 'text' || type === 'longText';

const TYPE_PICKS: Partial<Readonly<Record<TemplateVariableType, readonly TemplateOption[]>>> = {
  date: [
    { value: '@today' },
    { value: '@tomorrow' },
    { value: '@today+3b' },
    { value: '@today+7d' },
    { value: '@today+14d' },
    { value: '@monthEnd' },
  ],
  time: [
    { value: '09:00', label: '9:00' },
    { value: '10:00', label: '10:00' },
    { value: '14:00', label: '14:00' },
    { value: '16:00', label: '16:00' },
  ],
  percent: ['5', '10', '15', '20', '25'].map((value) => ({ value, label: `${value}%` })),
};

/** A day that has been: "Received on". Nothing in the coming weeks can answer it. */
const PAST_DAY =
  /\b((received|sent|accepted|decided|written|paid|signed|ordered|issued|reported|bought|purchased|happened) on|happened|incident|was (due|to)|(quotation|quote|invoice|order|issue) date|date of the (quotation|quote|invoice|order|problem)|last (reminder|visit|order|payment))\b|^today$/;
/** A day long ago, or on no calendar near today: "Works here since". */
const DISTANT_DAY = /\b(since|birth(day)?|born|joined|hired)\b/;
const PAST_PICKS: readonly TemplateOption[] = [
  { value: '@today' },
  { value: '@today-1d' },
  { value: '@today-3d' },
  { value: '@today-7d' },
  { value: '@today-14d' },
  { value: '@monthEnd-1m' },
];

function readyAnswers(variable: TemplateVariable): readonly TemplateOption[] {
  if (variable.options) return variable.options;
  if (variable.type === 'date') {
    const label = variable.label.slice(0, NAME_LIMIT).toLowerCase();
    if (DISTANT_DAY.test(label)) return [];
    if (PAST_DAY.test(label)) return PAST_PICKS;
  }
  const byType = TYPE_PICKS[variable.type ?? 'text'];
  if (byType) return byType;
  // A department is no answer to a number, whatever the label shares with one.
  return isWords(variable)
    ? (inferTemplateVariable(variable.key, variable.label).options ?? [])
    : [];
}

/** Ready answers for a field, with moving dates worked out for today. */
export function variableQuickPicks(
  variable: TemplateVariable,
  options: TemplateFormatOptions = {},
): TemplateOption[] {
  return readyAnswers(variable).map((pick) => readyOption(pick, options));
}
