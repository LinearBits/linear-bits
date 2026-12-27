import { describe, expect, it } from 'vitest';
import { renderTemplate, templateProblems, templateVariables } from '@linearbits/shared/templates';
import {
  fillSavedReply,
  READY_REPLIES,
  SAVED_REPLY_VARIABLES,
  savedReplyHasBlanks,
  savedReplyTemplate,
} from './savedReplyTemplates';

/** The filler every reply was stored for, before the shared engine took over. */
function fillBefore(body: string, record: { profileName?: string; reference: string }): string {
  const first = record.profileName?.trim().split(/\s+/)[0] ?? '';
  return body
    .replace(/\{\{\s*name\s*\}\}/g, () => first || 'there')
    .replace(/\{\{\s*reference\s*\}\}/g, () => record.reference);
}

const STORED = [
  'Hi {{name}}, {{reference}} is fixed.',
  'Which browser, {{ name }}?',
  '{{name}}{{name}} and {{  reference  }}{{reference}}',
  'No placeholder at all.',
  'Line one\n\n  {{name}}\n\nLine three\n',
  'Set {"theme": {"dark": true}} and use {braces} or {{}} in the file.',
  'Run `if [[ -f app.log ]]; then` and send us the output, {{name}}.',
  'Paste {{ user.id }} from the page, then tell us the {{reference}}.',
  'Prices in $ and 100% of it: $& $1 {{name}}',
  'Arrow -> <b>bold</b> & more, {{name}}',
];

const RECORDS = [
  { profileName: 'Ada Lovelace', reference: 'FB-7K2QMX' },
  { profileName: '   ', reference: 'FB-1' },
  { reference: 'FB-2' },
  { profileName: "D'Arcy {{reference}}", reference: 'FB-3' },
];

describe('fillSavedReply', () => {
  it('reads every reply stored before exactly as it always did', () => {
    for (const body of STORED) {
      for (const record of RECORDS) {
        // A name is data: a tag typed into one must not be filled in turn.
        if (record.profileName?.includes('{{')) continue;
        expect(fillSavedReply(body, record), body).toBe(fillBefore(body, record));
      }
    }
  });

  it('never fills a tag that came from the reporter', () => {
    expect(
      fillSavedReply('{{name}} / {{reference}}', {
        profileName: '{{reference}}',
        reference: 'FB-3',
      }),
    ).toBe('{{reference}} / FB-3');
  });
});

describe('savedReplyHasBlanks', () => {
  it('asks only when the report cannot answer', () => {
    const stored = (body: string) => savedReplyTemplate({ id: 'sr', title: 'Reply', body });
    expect(savedReplyHasBlanks(stored('Hi {{name}}, {{ reference }} is fixed.'))).toBe(false);
    expect(savedReplyHasBlanks(stored('Hi {{name}}, we will write by {{reply_by}}.'))).toBe(true);
  });
});

describe('ready replies', () => {
  it('ships ten distinct replies that fit the saved reply limits', () => {
    expect(READY_REPLIES).toHaveLength(10);
    expect(new Set(READY_REPLIES.map((item) => item.id)).size).toBe(READY_REPLIES.length);
    for (const item of READY_REPLIES) {
      expect(item.title.length, item.id).toBeLessThanOrEqual(80);
      expect(item.payload.body.length, item.id).toBeLessThanOrEqual(4000);
      expect(templateProblems(item.payload), item.id).toEqual([]);
      expect(item.payload.body, item.id).toContain('{{name}}');
      expect(item.when, item.id).toBeTruthy();
    }
  });

  it('asks for the currency of a refund, and shows the amount as it was typed', () => {
    const refund = READY_REPLIES.find((item) => item.id === 'ready-refund-sent')!;
    const variables = templateVariables(refund);
    expect(variables.find((item) => item.key === 'amount')?.label).toBe('Amount and currency');
    expect(renderTemplate(refund.payload.body, { amount: 'EGP 950.50' }, { variables })).toContain(
      'We sent your refund of EGP 950.50.',
    );
  });

  it('describes every blank it asks for', () => {
    const described = new Set(SAVED_REPLY_VARIABLES.map((variable) => variable.key));
    for (const item of READY_REPLIES) {
      for (const variable of templateVariables(item)) {
        expect(described.has(variable.key), `${item.id}: ${variable.key}`).toBe(true);
      }
    }
  });
});
