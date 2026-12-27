import { describe, expect, it } from 'vitest';
import { renderTemplate, suggestTemplateVariables, templatizePayload } from './index';

describe('making a template from finished text', () => {
  const text = [
    'Hi Sara,',
    '',
    'Thank you for the call on 14 March 2026 about the Product Designer role at Northwind Traders.',
    'I would love to join Northwind Traders. My range is $90,000, and my work is at https://sara.design/work.',
    'Reach me at me@example.com.',
  ].join('\n');

  it('finds what the app knows first, then dates, amounts, links and names', () => {
    const found = suggestTemplateVariables(text, {
      company: 'Northwind Traders',
      role: 'Product Designer',
      myName: 'X',
    });
    expect(found.map((item) => [item.key, item.text, item.count])).toEqual([
      ['company', 'Northwind Traders', 2],
      ['role', 'Product Designer', 1],
      ['email', 'me@example.com', 1],
      ['link', 'https://sara.design/work', 1],
      ['date', '14 March 2026', 1],
      ['amount', '$90,000', 1],
      ['contact', 'Sara', 1],
    ]);
  });

  it('rebuilds the same text from the template and its examples', () => {
    const found = suggestTemplateVariables(text, { company: 'Northwind Traders' });
    const made = templatizePayload(text, found);
    expect(made.payload).toContain('Hi {{contact}},');
    expect(made.payload).not.toContain('Northwind');
    const values = Object.fromEntries(found.map((item) => [item.key, item.text]));
    expect(renderTemplate(made.payload, values, { variables: made.variables })).toBe(text);
  });

  it('leaves part-words and existing tags alone', () => {
    const made = templatizePayload('Art of {{Art}} in Arthur', [
      { key: 'topic', label: 'Topic', type: 'text', text: 'Art', count: 1, source: 'known' },
    ]);
    expect(made.payload).toBe('{{topic}} of {{Art}} in Arthur');
  });

  it('does not take a group greeting for a name', () => {
    expect(suggestTemplateVariables('Hi team,\nHello')).toEqual([]);
  });

  it('works on a record', () => {
    const payload = { subject: 'Offer for Sara', lines: [{ text: 'Dear Sara,' }] };
    const made = templatizePayload(payload, suggestTemplateVariables(payload, { contact: 'Sara' }));
    expect(made.payload).toEqual({
      subject: 'Offer for {{contact}}',
      lines: [{ text: 'Dear {{contact}},' }],
    });
  });
});

describe('accepting suggestions one at a time', () => {
  interface Draft {
    readonly text: string;
    readonly replaced: Readonly<Record<string, string>>;
  }
  const accept = ({ text, replaced }: Draft, words: string): Draft => {
    const item = suggestTemplateVariables(text, {}, replaced).find((one) => one.text === words);
    return item
      ? {
          text: templatizePayload(text, [item]).payload,
          replaced: { ...replaced, [item.key]: item.text },
        }
      : { text, replaced };
  };

  it('gives every value a variable of its own', () => {
    const text = 'From 3 March 2026 to 5 April 2026: $500 now, $900 later.';
    const draft = ['3 March 2026', '$500', '5 April 2026', '$900'].reduce(accept, {
      text,
      replaced: {},
    });
    expect(draft.text).toBe('From {{date}} to {{date2}}: {{amount}} now, {{amount2}} later.');
    expect(suggestTemplateVariables('{{date}} or 5 April 2026')[0]).toMatchObject({
      key: 'date2',
      label: 'Date 2',
    });
  });

  it('uses the same variable for the same words typed again', () => {
    const first = accept({ text: 'Start 3 March 2026.', replaced: {} }, '3 March 2026');
    const again = accept({ ...first, text: `${first.text} So: 3 March 2026.` }, '3 March 2026');
    expect(again.text).toBe('Start {{date}}. So: {{date}}.');
  });

  it('keeps the app’s own name for a fact it knows', () => {
    const [item] = suggestTemplateVariables('For {{company}}. Thanks, Northwind', {
      company: 'Northwind',
    });
    expect(item).toMatchObject({ key: 'company', text: 'Northwind' });
  });
});

describe('the example a new variable shows', () => {
  it('is never a person, a contact, a link or an amount from the finished text', () => {
    const text = [
      'Hi Omar Nasser,',
      'Laila Aziz from Contoso will pay $4,250 on 14 March 2026 at 10:30, less 15%.',
      'Write to omar@contoso.example or +20 100 555 0142, or see https://contoso.example/omar.',
      'Your order is SO-98765.',
    ].join('\n');
    const found = suggestTemplateVariables(text, {
      customer: 'Laila Aziz',
      company: 'Contoso',
    });
    const { variables } = templatizePayload(text, found);
    const examples = Object.fromEntries(variables.map((item) => [item.key, item.placeholder]));
    expect(examples).toEqual({
      customer: undefined,
      company: 'Northwind',
      email: 'name@example.com',
      link: 'https://example.com',
      date: '14 March 2026',
      amount: '1,200',
      time: '10:30',
      percent: '15%',
      phone: '+1 555 010 0199',
      reference: 'INV-1042',
      contact: 'Sara',
    });
    expect(JSON.stringify(variables)).not.toMatch(/Omar|Laila|Contoso|4,250|98765|0142/i);
  });
});

describe('a weekday beside a date', () => {
  const marked = (text: string, known = {}) =>
    templatizePayload(text, suggestTemplateVariables(text, known)).payload;

  it.each([
    'Sunday, January 10, 2027',
    'Sun, Jan 10',
    'Sun. Jan 10',
    'Sunday 10 January 2027',
    'Sunday, 10 January',
    'Sunday the 10th January',
    'Sunday 10/01/2027',
    'January 10 (Sunday)',
    '10 January 2027 (Sun)',
    '2027-01-10 (Sunday)',
    'January 10, 2027, Sunday',
  ])('is part of "%s"', (words) => {
    expect(marked(`The sale ends on ${words}.`)).toBe('The sale ends on {{date}}.');
    expect(marked(`Ends ${words}, at noon`)).toBe('Ends {{date}}, at noon');
  });

  it.each([
    [
      'We open every Sunday. From January 10 we close.',
      'We open every Sunday. From {{date}} we close.',
    ],
    ['Open every Sunday. January 10 is a holiday.', 'Open every Sunday. {{date}} is a holiday.'],
    ['On January 10 Sunday hours apply.', 'On {{date}} Sunday hours apply.'],
    ['On January 10, Sunday hours apply.', 'On {{date}}, Sunday hours apply.'],
    ['January 3, Sunday, January 10', '{{date}}, {{date2}}'],
    ['Monday to Friday, 9 to 5', 'Monday to Friday, 9 to 5'],
  ])('is left alone elsewhere: %s', (text, expected) => {
    expect(marked(text)).toBe(expected);
  });

  it('goes with a date the app knows as well', () => {
    const known = { end_date: 'January 10, 2027' };
    expect(marked('Ends on Sunday, January 10, 2027.', known)).toBe('Ends on {{date}}.');
    expect(marked('Ends on January 10, 2027.', known)).toBe('Ends on {{end_date}}.');
  });
});
