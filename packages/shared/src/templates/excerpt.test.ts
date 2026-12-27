import { describe, expect, it } from 'vitest';
import { templateExcerpt } from './excerpt';
import type { TemplateVariable } from './types';

const read = (source: string, variables: readonly TemplateVariable[] = [], length = 220) =>
  templateExcerpt(source, length, variables)
    .map((part) => (part.kind === 'missing' ? `<${part.text}>` : part.text))
    .join('');

const variable = (key: string, over: Partial<TemplateVariable> = {}): TemplateVariable => ({
  key,
  label: key,
  type: 'text',
  ...over,
});

describe('templateExcerpt', () => {
  it('reads as one line, with the gaps marked and no markup', () => {
    expect(read('# News\n\nHello {{name}},\n\n**Both** for {{price}}.\n- One\n- [ ] Two')).toBe(
      'News Hello <Name>, Both for <Price>. • One • Two',
    );
  });

  it('shows a paragraph that waits for an answer', () => {
    expect(read('Hi.\n\n{{#if offer}}\nTake {{offer}} off.\n{{/if}}\n\nBye')).toBe(
      'Hi. Take <Offer> off. Bye',
    );
  });

  it('shows one of the choices, the default if there is one', () => {
    const source =
      '{{#unless why}}\n{{why}}\n{{/unless}}\n{{#if why is "pay"}}\nPay.\n{{/if}}\n{{#if why is "role"}}\nRole.\n{{/if}}';
    expect(read(source).trim()).toBe('Pay.');
    expect(read(source, [variable('why', { defaultValue: 'role' })]).trim()).toBe('Role.');
  });

  it('leaves out what a switch that starts off would add', () => {
    expect(read('A{{#if seal}} seal{{/if}}.', [variable('seal', { type: 'toggle' })])).toBe('A.');
  });

  it('stops soon after the length asked for', () => {
    expect(read('{{a}} {{b}} {{c}}', [], 3)).toBe('<A> <B>');
  });
});
