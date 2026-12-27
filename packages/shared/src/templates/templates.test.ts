import { describe, expect, it } from 'vitest';
import {
  inferTemplateVariable,
  parseTemplate,
  plainTemplateValues,
  renderTemplate,
  renderTemplatePayload,
  renderTemplateSegments,
  resolveDynamicText,
  resolveDynamicValue,
  resolveTemplateValues,
  searchTemplates,
  suggestTemplateVariables,
  templateKey,
  templateLabel,
  templateProblems,
  templateReferences,
  templateValueProblem,
  templateVariables,
  variableQuickPicks,
  templateExcerpt,
} from './index';

const NOW = new Date(2026, 11, 26, 9, 30);

describe('variables', () => {
  it('fills a value and marks a gap by its label', () => {
    expect(renderTemplate('Hi {{contact}}, about {{role}}.', { contact: 'Sara' })).toBe(
      'Hi Sara, about [[Role]].',
    );
  });

  it('can leave a gap blank or keep the tag for later', () => {
    expect(renderTemplate('Hi {{contact}}.', {}, { missing: 'blank' })).toBe('Hi .');
    expect(renderTemplate('Hi {{ contact | upper }}.', {}, { missing: 'keep' })).toBe(
      'Hi {{ contact | upper }}.',
    );
  });

  it('reads the older double-bracket detail as a variable', () => {
    const text = 'I can start on [[date or notice period]].';
    expect(templateReferences(text)).toMatchObject([
      { key: 'date_or_notice_period', label: 'Date or notice period' },
    ]);
    expect(renderTemplate(text, { date_or_notice_period: '1 March' })).toBe(
      'I can start on 1 March.',
    );
  });

  it('prints an escaped tag as it is', () => {
    expect(renderTemplate('Write \\{{name}} here', { name: 'x' })).toBe('Write {{name}} here');
  });

  it('never reads inherited object names as values', () => {
    expect(renderTemplate('{{constructor}} {{toString}}', {})).toBe(
      '[[Constructor]] [[To string]]',
    );
  });

  it('escapes values and leaves the template alone', () => {
    const escape = (text: string) => text.replace(/</g, '&lt;');
    expect(renderTemplate('<b>{{name}}</b>', { name: '<i>' }, { escape })).toBe('<b>&lt;i></b>');
    expect(renderTemplate('{{name | default: "<i>"}}', {}, { escape })).toBe('&lt;i>');
  });

  it('escapes the name of a gap, which comes from the text too', () => {
    const escape = (text: string) => text.replace(/</g, '&lt;');
    expect(renderTemplate('Hi [[<img src=x>]]', {}, { escape })).toBe('Hi [[&lt;img src=x>]]');
    expect(
      renderTemplate('{{a}}', {}, { escape, variables: [{ key: 'a', label: '<b>A</b>' }] }),
    ).toBe('[[&lt;b>A&lt;/b>]]');
  });

  it('does not run tags that arrive inside a value', () => {
    expect(renderTemplate('{{a}}', { a: '{{b}}', b: 'no' })).toBe('{{b}}');
  });
});

describe('filters', () => {
  it.each([
    ['{{name | first}}', 'Sara'],
    ['{{name | initials}}', 'SH'],
    ['{{name | upper}}', 'SARA HADDAD'],
    ['{{name | slug}}', 'sara-haddad'],
    ['{{missing | default: "there"}}', 'there'],
    ['{{missing | default: "a | b: c"}}', 'a | b: c'],
    ['{{count}} {{count | plural: "item"}}', '2 items'],
    ['{{one}} {{one | plural: "child", "children"}}', '1 child'],
    ['{{day | date: "full"}}', 'Thursday, December 31, 2026'],
    ['{{day | date: "relative"}}', 'in 5 days'],
    ['{{price | money: "USD"}}', '$1,200'],
    ['{{points | list}}', '• First\n• Second'],
  ])('%s gives %s', (source, expected) => {
    expect(
      renderTemplate(
        source,
        {
          name: 'Sara Haddad',
          count: '2',
          one: '1',
          day: '2026-12-31',
          price: '1200',
          points: '- First\n\n* Second',
        },
        { now: NOW },
      ),
    ).toBe(expected);
  });

  it('formats by type when the tag names no filter', () => {
    expect(
      renderTemplate(
        '{{day}} at {{at}} for {{price}}',
        { day: '2026-12-31', at: '14:05', price: '1,250.5' },
        {
          currency: 'USD',
          variables: [
            { key: 'day', label: 'Day', type: 'date' },
            { key: 'at', label: 'At', type: 'time' },
            { key: 'price', label: 'Price', type: 'money' },
          ],
        },
      ).replace(/\s/g, ' '),
    ).toBe('December 31, 2026 at 2:05 PM for $1,250.50');
  });

  it('works out a moving fallback, shaped like a value given for it', () => {
    const written = (source: string, options = {}) =>
      renderTemplate(source, {}, { now: NOW, ...options }).replace(/\s/g, ' ');
    expect(written('Pay by {{due | default: "@today+7d"}}.')).toBe('Pay by January 2, 2027.');
    expect(written('{{due | default: "@today+7d"}}', { locale: 'fr' })).toBe('2 janvier 2027');
    expect(written('{{due | default: "@today+7d" | date: "long"}}')).toBe('January 2, 2027');
    expect(written('{{due | date: "weekday" | default: "@today+7d"}}')).toBe('Saturday');
    expect(written('In {{when | default: "@month+1m"}}')).toBe('In January 2027');
    expect(written('{{at | default: "@now+45" | time}}')).toBe('10:15 AM');
    expect(renderTemplate('{{due | default: "@today+7d"}}', { due: 'Friday' })).toBe('Friday');
  });

  it('leaves a gap for a moving fallback it cannot work out, and says so', () => {
    const source = 'Pay by {{due | default: "@today+7x"}}.';
    expect(renderTemplate(source, {}, { now: NOW })).toBe('Pay by [[Due]].');
    expect(templateVariables({ payload: source })[0]?.optional).toBeUndefined();
    expect(templateProblems(source).map((item) => item.message)).toEqual([
      '“@today+7x” is not a date this can work out.',
    ]);
    expect(renderTemplate('Follow {{handle | default: "@acme"}}', {})).toBe('Follow @acme');
    expect(renderTemplate('{{handle | default: "@monthly_news"}}', {})).toBe('@monthly_news');
    expect(templateProblems('{{handle | default: "@acme"}}')).toEqual([]);
  });

  it('leaves a value it cannot format unchanged', () => {
    expect(renderTemplate('{{d | date}} {{m | money: "USD"}}', { d: 'soon', m: 'a lot' })).toBe(
      'soon a lot',
    );
  });

  it.each([
    ['number', '0.12345', undefined, '0.12345'],
    ['number', '1200.50', undefined, '1,200.50'],
    ['money', '19.50', undefined, '19.50'],
    ['money', '19.00', undefined, '19.00'],
    ['money', '19.5', 'USD', '$19.50'],
    ['money', '0.125', 'USD', '$0.125'],
    ['money', '1200', 'USD', '$1,200'],
  ] as const)('keeps the decimals of a %s: %s in %s', (type, value, currency, expected) => {
    const variables = [{ key: 'x', label: 'X', type }];
    expect(renderTemplate('{{x}}', { x: value }, { variables, currency })).toBe(expected);
  });

  it('prints a year as a year', () => {
    for (const key of ['year', 'graduation_year']) {
      const variables = templateVariables({ payload: `{{${key}}}` });
      expect(renderTemplate(`{{${key}}}`, { [key]: '2026' }, { variables })).toBe('2026');
    }
    expect(inferTemplateVariable('years_of_experience').type).toBe('number');
  });

  it('reports a filter that does not exist and still prints the value', () => {
    expect(renderTemplate('{{name | shout}}', { name: 'Sara' })).toBe('Sara');
    expect(templateProblems('{{name | shout}}')).toMatchObject([{ code: 'unknown-filter' }]);
  });
});

describe('conditions', () => {
  const source = [
    'Hello',
    '{{#if date}}',
    'See you {{date}}.',
    '{{else}}',
    'Pick a day.',
    '{{/if}}',
    'Bye',
  ].join('\n');

  it('shows one side and takes its own lines away', () => {
    expect(renderTemplate(source, { date: 'Monday' })).toBe('Hello\nSee you Monday.\nBye');
    expect(renderTemplate(source, {})).toBe('Hello\nPick a day.\nBye');
  });

  it('works inside a sentence and nested', () => {
    const text = 'Thanks{{#if a}} for {{a}}{{#if b}} and {{b}}{{/if}}{{/if}}.';
    expect(renderTemplate(text, { a: 'tea' })).toBe('Thanks for tea.');
    expect(renderTemplate(text, { a: 'tea', b: 'cake' })).toBe('Thanks for tea and cake.');
    expect(renderTemplate(text, { b: 'cake' })).toBe('Thanks.');
  });

  it('compares with one answer', () => {
    const text = '{{#if tone is "warm"}}Hey{{else}}Hello{{/if}}';
    expect(renderTemplate(text, { tone: 'Warm' })).toBe('Hey');
    expect(renderTemplate(text, { tone: 'formal' })).toBe('Hello');
    expect(renderTemplate('{{#if tone is not "warm"}}Hello{{/if}}', { tone: 'warm' })).toBe('');
    expect(renderTemplate('{{#unless tone}}No tone{{/unless}}', {})).toBe('No tone');
  });

  it('treats an off switch as off', () => {
    const variables = [{ key: 'gift', label: 'Gift', type: 'toggle' as const }];
    expect(renderTemplate('{{#if gift}}Yes{{/if}}', { gift: 'false' }, { variables })).toBe('');
    expect(renderTemplate('{{#if gift}}Yes{{/if}}', { gift: 'true' }, { variables })).toBe('Yes');
  });

  it('names what is wrong instead of throwing', () => {
    expect(templateProblems('{{#if a}}x').map((item) => item.code)).toEqual(['unclosed-if']);
    expect(templateProblems('x{{/if}}').map((item) => item.code)).toEqual(['stray-tag']);
    expect(templateProblems('{{#each a}}').map((item) => item.code)).toEqual(['bad-tag']);
    expect(renderTemplate('{{#if a}}x', { a: '1' })).toBe('x');
  });
});

describe('a paragraph left out by a condition', () => {
  const written = (source: string) => renderTemplate(source, { name: 'Sara' });

  it('takes its blank lines with it', () => {
    expect(written('Hi {{name}},\n\n{{#if gift}}A gift.{{/if}}\n\nBye')).toBe('Hi Sara,\n\nBye');
    expect(written('One\n{{#if gift}}A gift.{{/if}}\nTwo')).toBe('One\nTwo');
    expect(written('A\n\n{{#if b}}B{{/if}}\n\n{{#if c}}C{{/if}}\n\nD')).toBe('A\n\nD');
    expect(written('{{name}}\n\n{{#if a}}{{#if b}}B{{/if}}{{/if}}\n\nD')).toBe('Sara\n\nD');
  });

  it('keeps the blank line after the words above it', () => {
    const choice = '{{#if name}}\nHi.\n{{/if}}\n{{#if gift}}\nA gift.\n{{/if}}\n\nBye';
    expect(written(choice)).toBe('Hi.\n\nBye');
    expect(written('One\n\n{{#if gift}}\nA gift.\n{{/if}}\n\nBye')).toBe('One\n\nBye');
    expect(written('One\n{{#if gift}}\nA gift.\n{{/if}}\nTwo')).toBe('One\nTwo');
  });

  it('leaves no blank line at the start or the end', () => {
    expect(written('{{#if gift}}A gift.{{/if}}\n\nBye')).toBe('Bye');
    expect(written('Bye\n\n{{#if gift}}A gift.{{/if}}')).toBe('Bye');
    expect(written('{{#if gift}}A gift.{{/if}}\n\n')).toBe('');
    expect(written('{{#if name}}\nHi {{name}}.\n{{else}}\nHi.\n{{/if}}')).toBe('Hi Sara.');
  });

  it('leaves every other space alone', () => {
    expect(written('A\n\n\nB{{#if gift}}!{{/if}} C\n')).toBe('A\n\n\nB C\n');
    expect(written('A\n\n{{#if name}}B{{/if}}\n\nC')).toBe('A\n\nB\n\nC');
    expect(renderTemplate('{{story}}{{#if gift}}x{{/if}}', { story: 'One\n\n\nTwo\n' })).toBe(
      'One\n\n\nTwo\n',
    );
  });
});

describe('segments', () => {
  it('separates words, values and gaps for a preview', () => {
    expect(renderTemplateSegments('Hi {{contact}}, {{role}}', { contact: 'Sara' })).toEqual([
      { kind: 'text', text: 'Hi ' },
      { kind: 'value', key: 'contact', text: 'Sara' },
      { kind: 'text', text: ', ' },
      { kind: 'missing', key: 'role', text: '[[Role]]' },
    ]);
  });
});

describe('records', () => {
  it('fills every string and keeps other values', () => {
    expect(
      renderTemplatePayload(
        { title: '{{role}} interview', minutes: 30, tags: ['{{role}}'], on: true, none: null },
        { role: 'Designer' },
      ),
    ).toEqual({
      title: 'Designer interview',
      minutes: 30,
      tags: ['Designer'],
      on: true,
      none: null,
    });
  });
});

describe('moving defaults', () => {
  it.each([
    ['@today', '2026-12-26'],
    ['@tomorrow', '2026-12-27'],
    ['@today+7d', '2027-01-02'],
    ['@today-2w', '2026-12-12'],
    ['@today+3b', '2026-12-30'],
    ['@today+2m', '2027-02-26'],
    ['@next:monday', '2026-12-28'],
    ['@next:saturday', '2027-01-02'],
    ['@monthStart', '2026-12-01'],
    ['@monthEnd', '2026-12-31'],
    ['@year', '2026'],
    ['@quarter', 'Q4 2026'],
    ['@now', '09:30'],
    ['@now+45', '10:15'],
    ['@someone', '@someone'],
    ['plain', 'plain'],
  ])('%s is %s', (value, expected) => {
    expect(resolveDynamicValue(value, { now: NOW })).toBe(expected);
  });

  it('keeps the last day of a short month', () => {
    expect(resolveDynamicValue('@today+1m', { now: new Date(2027, 0, 31) })).toBe('2027-02-28');
  });
});

describe('moving dates with a time, and inside text', () => {
  it('finds the edges of periods, with an offset applied first', () => {
    const now = new Date(2026, 11, 26, 9, 30);
    const at = (value: string, weekStartsOn?: number) =>
      resolveDynamicValue(value, { now, weekStartsOn });
    expect([at('@weekStart'), at('@weekEnd')]).toEqual(['2026-12-21', '2026-12-27']);
    expect([at('@weekStart', 6), at('@weekEnd', 6)]).toEqual(['2026-12-26', '2027-01-01']);
    expect([at('@quarterStart'), at('@quarterEnd')]).toEqual(['2026-10-01', '2026-12-31']);
    expect([at('@yearStart'), at('@yearEnd')]).toEqual(['2026-01-01', '2026-12-31']);
    expect([at('@monthStart+1m'), at('@monthEnd+2m')]).toEqual(['2027-01-01', '2027-02-28']);
    expect(at('@quarterEnd-3m')).toBe('2026-09-30');
    expect([at('@month+1m'), at('@quarter+3m'), at('@year+1y')]).toEqual([
      'January 2027',
      'Q1 2027',
      '2027',
    ]);
    expect(at('@decade')).toBe('@decade');
  });

  it('adds a clock time to a day', () => {
    const now = new Date(2026, 11, 26, 9, 30);
    expect(resolveDynamicValue('@today+1dT09:00', { now })).toBe('2026-12-27T09:00');
    expect(resolveDynamicValue('@next:mondayT08:15', { now })).toBe('2026-12-28T08:15');
    expect(resolveDynamicValue('@monthT08:15', { now })).toBe('@monthT08:15');
    expect(resolveDynamicValue('@today+1dT29:00', { now })).toBe('@today+1dT29:00');
  });

  it('fills moving dates in a longer text and leaves named variables', () => {
    const now = new Date(2026, 11, 26, 9, 30);
    expect(resolveDynamicText('Count {{@month}} for {{customer}} {{ @year }}', { now })).toBe(
      'Count December 2026 for {{customer}} 2026',
    );
    expect(resolveDynamicText('Ask {{@nobody}}', { now })).toBe('Ask {{@nobody}}');
  });
});

describe('values', () => {
  const variables = [
    { key: 'company', label: 'Company', sources: ['companyName'] },
    { key: 'due', label: 'Due', type: 'date' as const, defaultValue: '@today+7d' },
    { key: 'sign', label: 'Sign-off', remember: true },
    { key: 'client', label: 'Client' },
    { key: 'note', label: 'Note', defaultValue: 'Thanks' },
  ];

  it('takes typed, then known, then last used, then the default', () => {
    const resolved = resolveTemplateValues({
      variables,
      typed: { note: '' },
      context: { companyName: 'Northwind' },
      remembered: { sign: 'Best', company: 'Old Co', client: 'Someone else' },
      now: NOW,
    });
    expect(resolved).toEqual({
      company: { value: 'Northwind', origin: 'context' },
      due: { value: '2027-01-02', origin: 'default' },
      sign: { value: 'Best', origin: 'remembered' },
      client: { value: '', origin: 'missing' },
      note: { value: '', origin: 'missing', cleared: true },
    });
    expect(plainTemplateValues(resolved).company).toBe('Northwind');
  });

  it('says when a value it knows was emptied, and not when there is none', () => {
    const resolved = resolveTemplateValues({
      variables,
      typed: { company: '', client: '', sign: ' ' },
      context: { companyName: 'Northwind' },
      remembered: { sign: 'Best' },
    });
    expect(resolved['company']).toEqual({ value: '', origin: 'missing', cleared: true });
    expect(resolved['sign']?.cleared).toBe(true);
    expect(resolved['client']).toEqual({ value: '', origin: 'missing' });
  });

  it('explains a value it cannot use', () => {
    expect(templateValueProblem({ key: 'e', label: 'Email', type: 'email' }, 'sara')).toMatch(/@/);
    expect(templateValueProblem({ key: 'n', label: 'Name' }, ' ')).toBe('Add name');
    expect(templateValueProblem({ key: 'n', label: 'Name', optional: true }, '')).toBeNull();
  });
});

describe('describing variables', () => {
  it('keeps the author’s order and adds the ones only the text uses', () => {
    const variables = templateVariables({
      payload: '{{role}} {{company}} {{#if remote}}Remote{{/if}} {{contact | default: "there"}}',
      variables: [{ key: 'company', label: 'Employer' }],
    });
    expect(variables.map((item) => [item.key, item.label, item.optional ?? false])).toEqual([
      ['company', 'Employer', false],
      ['role', 'Role', false],
      ['remote', 'Remote', true],
      ['contact', 'Contact', true],
    ]);
    expect(variables[2]?.type).toBe('toggle');
  });

  it('offers the answers a condition asks about, which a tick could never give', () => {
    const payload =
      '{{#if tone is "warm"}}Hey{{/if}}{{#if tone is not "Formal"}} you{{/if}}{{#if tone is "Warm"}}!{{/if}}';
    const [tone, ...others] = templateVariables({ payload });
    expect(others).toEqual([]);
    expect(tone).toMatchObject({
      key: 'tone',
      type: 'choice',
      optional: true,
      options: [
        { value: 'warm', label: 'Warm' },
        { value: 'Formal', label: 'Formal' },
      ],
    });
    expect(renderTemplate(payload, { tone: 'warm' }, { variables: [tone!] })).toBe('Hey you!');
  });

  it('works out a type and an example, and never a default', () => {
    expect(inferTemplateVariable('contactEmail').type).toBe('email');
    expect(inferTemplateVariable('invoice_date').type).toBe('date');
    expect(inferTemplateVariable('invoice_date').defaultValue).toBeUndefined();
    expect(inferTemplateVariable('salary').type).toBe('money');
    expect(inferTemplateVariable('x', 'currency and range').placeholder).toMatch(/\$/);
    expect(inferTemplateVariable('zebra')).toEqual({ key: 'zebra', label: 'Zebra', type: 'text' });
  });

  it('remembers facts about the writer and nobody else', () => {
    expect(inferTemplateVariable('myName').remember).toBe(true);
    expect(inferTemplateVariable('notice_period').remember).toBe(true);
    expect(inferTemplateVariable('contact').remember).toBeUndefined();
    expect(inferTemplateVariable('company').remember).toBeUndefined();
  });

  it('offers ready answers with today’s dates', () => {
    const picks = variableQuickPicks({ key: 'd', label: 'Date', type: 'date' }, { now: NOW });
    expect(picks[0]).toEqual({ value: '2026-12-26', label: 'Today' });
    expect(
      variableQuickPicks({ key: 'notice_period', label: 'Notice period' }).length,
    ).toBeGreaterThan(3);
  });

  it('reads names in any style', () => {
    expect(templateLabel('startDate')).toBe('Start date');
    expect(templateLabel('VAT_rate')).toBe('VAT rate');
    expect(templateKey('Company name')).toBe('company_name');
    expect(templateKey('myName')).toBe('myName');
  });
});

describe('search', () => {
  const templates = [
    { id: '1', title: 'Thank-you note', payload: 'after the interview' },
    { id: '2', title: 'Interview confirmation', payload: 'see you' },
    { id: '3', title: 'Résumé summary', payload: 'x', tags: ['cv'] },
  ];

  it('needs every word and puts title matches first', () => {
    expect(searchTemplates(templates, 'interview').map((item) => item.id)).toEqual(['2', '1']);
    expect(searchTemplates(templates, 'interview note').map((item) => item.id)).toEqual(['1']);
    expect(searchTemplates(templates, 'resume cv').map((item) => item.id)).toEqual(['3']);
  });
});

describe('a required choice nobody made', () => {
  const source =
    "Hello,\n\n{{#if stage == 'starts'}}\nIt starts.\n{{else}}\nIt ends.\n{{/if}}\n\n{{#if stage == 'ends'}}\nHurry.\n{{/if}}\nBye";
  const stage = {
    key: 'stage',
    label: 'When you send it',
    type: 'choice' as const,
    optional: false,
    options: [{ value: 'starts' }, { value: 'ends' }],
  };

  it('is an open blank once, in place of the words that wait for it', () => {
    expect(renderTemplate(source, {}, { variables: [stage] })).toBe(
      'Hello,\n\n[[When you send it]]\nBye',
    );
    expect(renderTemplate(source, { stage: 'ends' }, { variables: [stage] })).toBe(
      'Hello,\n\nIt ends.\n\nHurry.\nBye',
    );
  });

  it('stays out where a gap prints nothing, or where the choice is optional', () => {
    for (const options of [
      { variables: [stage], missing: 'blank' as const },
      { variables: [{ ...stage, optional: true }] },
    ]) {
      expect(renderTemplate(source, {}, options)).toBe('Hello,\n\nIt ends.\n\nBye');
    }
  });
});

describe('parser safety', () => {
  it('stays fast on hostile input', () => {
    const started = performance.now();
    parseTemplate('{{'.repeat(20_000));
    parseTemplate(`{{${'a is '.repeat(5_000)}}}`);
    parseTemplate('{{#if a}}'.repeat(3_000));
    expect(performance.now() - started).toBeLessThan(1_500);
  });

  const LONG = 24_000;
  const fill = (part: string) => part.repeat(Math.ceil(LONG / part.length)).slice(0, LONG);
  const dates = Array.from(
    { length: 1_500 },
    (_, index) => `${(index % 28) + 1} March ${2000 + index}`,
  ).join('; ');

  it.each<[string, () => unknown]>([
    ['spaces in a condition', () => parseTemplate(`{{#if a${fill(' ')}b}}`)],
    ['spaces after "is"', () => parseTemplate(`{{#if a is${fill(' ')}not}}`)],
    ['apostrophes in a tag', () => parseTemplate(`{{${fill("a'")}}}`)],
    ['a long name', () => templateVariables({ payload: `{{${fill('due ')}}}` })],
    ['blank lines', () => templateExcerpt(`a${fill('\n')}b`, 200)],
    [
      'blank lines before many conditions',
      () => renderTemplate(`${fill('\n')}x${fill('{{#if a}}b{{/if}}c\n')}`, {}),
    ],
    ['one long word', () => suggestTemplateVariables(fill('a'))],
    ['separated digits', () => suggestTemplateVariables(fill('1,'))],
    ['digits with dashes', () => suggestTemplateVariables(fill(' 1-'))],
    ['a different date every time', () => suggestTemplateVariables(dates)],
    ['one short word everywhere', () => suggestTemplateVariables(fill('ab '), { a: 'ab' })],
    ['a moving date with many times', () => resolveDynamicValue(`@today${fill('T09:00')}`)],
  ])('reads 24,000 characters at once: %s', (_name, read) => {
    const started = performance.now();
    read();
    expect(performance.now() - started).toBeLessThan(600);
  });
});
