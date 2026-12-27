import { describe, expect, it } from 'vitest';
import type { SavedTemplate } from '@linearbits/shared/templates';
import { TEMPLATE_FILE_LIMIT, readTemplateFile, templateFile } from './templateFile';
import { readTemplateLibrary } from './templateLibraryState';

const file = (templates: readonly unknown[]) =>
  new Blob([JSON.stringify({ format: 'linearbits-templates', version: 1, templates })]);
const entry = (more: object = {}) => ({
  app: 'jobs',
  surface: 'writing',
  title: 'Hello',
  payload: { body: 'Hi {{name}}' },
  ...more,
});
const nested = (levels: number): unknown => (levels === 0 ? 'x' : { a: nested(levels - 1) });

const hostileVariables = [
  { key: 'due', label: 'Due', type: { a: 1 }, placeholder: 7, defaultValue: ['@today'], help: {} },
  { key: 'tone', label: 'Tone', type: 'choice', options: [{ value: 'warm' }, { value: 3 }, null] },
  { key: 'tone', label: 'Tone again' },
  { key: 'plan', label: 'Plan', options: 'pro', sources: ['plan', 5], optional: 'yes' },
  { key: 'x', label: { toString: 1 } },
  { key: '', label: 'No name' },
  'name',
];
const cleanVariables = [
  { key: 'due', label: 'Due' },
  { key: 'tone', label: 'Tone', type: 'choice', options: [{ value: 'warm' }] },
  { key: 'plan', label: 'Plan', sources: ['plan'] },
];

describe('a template file', () => {
  it('brings back what was written to it', async () => {
    const variables = [
      {
        key: 'when',
        label: 'When',
        type: 'date',
        options: [{ value: '@today+7d', label: 'In a week' }, { value: '@monthEnd' }],
        defaultValue: '@today',
        placeholder: '14 March 2026',
        help: 'The last day to pay',
        group: 'Dates',
        sources: ['due'],
        optional: true,
        remember: true,
      },
    ] as const;
    const template: SavedTemplate = {
      id: 'my-1',
      surface: 'writing',
      title: 'Hello',
      payload: { body: 'Hi' },
      tags: ['new'],
      variables,
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
    };
    const read = await readTemplateFile(new Blob([templateFile([{ app: 'jobs', template }])]));
    expect(read).toMatchObject({ unreadable: 0, over: 0 });
    expect(read.templates[0]?.input).toMatchObject({ tags: ['new'], variables });
  });

  it('keeps only the parts of a variable that are what they should be', async () => {
    const read = await readTemplateFile(
      file([entry({ description: { a: 1 }, tags: [1, 'warm'], variables: hostileVariables })]),
    );
    expect(read.templates[0]?.input.variables).toEqual(cleanVariables);
    expect(read.templates[0]?.input.description).toBeUndefined();
    expect(read.templates[0]?.input.tags).toEqual(['warm']);
  });

  it('says how many it could not read, and how many were too many', async () => {
    const read = await readTemplateFile(
      file([entry(), 'junk', entry({ app: 'other' }), entry({ payload: nested(5_000) })]),
    );
    expect(read).toMatchObject({ unreadable: 3, over: 0 });
    const many = await readTemplateFile(
      file(Array.from({ length: TEMPLATE_FILE_LIMIT + 12 }, () => entry())),
    );
    expect(many).toMatchObject({ unreadable: 0, over: 12 });
    expect(many.templates).toHaveLength(TEMPLATE_FILE_LIMIT);
  });

  it('refuses a very large file before reading it', async () => {
    const huge = { size: 2_000_001, text: () => Promise.reject(new Error('read')) };
    await expect(readTemplateFile(huge as unknown as Blob)).rejects.toThrow(/too large/);
  });
});

describe('a stored library', () => {
  it('is read with the same care as a file', () => {
    const stored = (more: object) => ({
      ...entry(),
      id: 'my-1',
      createdAt: '2026-01-01',
      updatedAt: '2026-01-01',
      ...more,
    });
    const { items } = readTemplateLibrary({
      items: [
        stored({ description: ['a'], when: 5, tags: 'x', variables: hostileVariables }),
        stored({ id: 'my-2', payload: nested(5_000) }),
      ],
    });
    expect(items).toHaveLength(1);
    expect(items[0]?.variables).toEqual(cleanVariables);
    expect([items[0]?.description, items[0]?.when, items[0]?.tags]).toEqual([
      undefined,
      undefined,
      undefined,
    ]);
  });
});
