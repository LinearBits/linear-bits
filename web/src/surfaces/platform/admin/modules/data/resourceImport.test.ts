import { describe, expect, it } from 'vitest';
import type { ResourceMeta } from './resourceApi';
import { importTemplate, parseResourceImport } from './resourceImport';

const meta = {
  name: 'tags',
  label: 'Tags',
  pk: 'id',
  fields: [
    { name: 'id', type: 'text', editable: true, required: true },
    { name: 'label', type: 'text', editable: true, required: false },
    { name: 'sort_order', type: 'int', editable: true, required: false },
    { name: 'enabled', type: 'bool', editable: true, required: false },
    { name: 'aliases', type: 'text[]', editable: true, required: false },
    { name: 'created_at', type: 'timestamptz', editable: false, required: false },
  ],
} as ResourceMeta;

describe('database import preview', () => {
  it('parses quoted CSV cells and typed values before any write', () => {
    const result = parseResourceImport(
      'tags.csv',
      'id,label,sort_order,enabled,aliases\r\narrays,"Array, methods",3,yes,"[""list"",""scan""]"\r\ndp,"Dynamic\nprogramming",4,false,\r\n',
      meta,
    );
    expect(result.columns).toEqual(['id', 'label', 'sort_order', 'enabled', 'aliases']);
    expect(result.rows).toEqual([
      {
        id: 'arrays',
        label: 'Array, methods',
        sort_order: 3,
        enabled: true,
        aliases: ['list', 'scan'],
      },
      { id: 'dp', label: 'Dynamic\nprogramming', sort_order: 4, enabled: false },
    ]);
  });

  it('rejects readonly columns and incomplete rows in both formats', () => {
    expect(() => parseResourceImport('tags.csv', 'id,created_at\na,2026-01-01', meta)).toThrow(
      'not a writable column',
    );
    expect(() => parseResourceImport('tags.csv', 'id,label\n,Missing id', meta)).toThrow(
      'id is required',
    );
    expect(() =>
      parseResourceImport('tags.json', '[{"id":"a","created_at":"2026-01-01"}]', meta),
    ).toThrow('not a writable column');
    expect(() => parseResourceImport('tags.json', '[{"label":"Missing id"}]', meta)).toThrow(
      'id is required',
    );
  });

  it('rejects malformed or oversized batches and provides a writable template', () => {
    expect(() => parseResourceImport('tags.csv', 'id,enabled\na,maybe', meta)).toThrow(
      'true or false',
    );
    expect(() => parseResourceImport('tags.csv', 'id\n"unfinished', meta)).toThrow('unclosed');
    expect(() =>
      parseResourceImport(
        'tags.json',
        JSON.stringify(Array.from({ length: 101 }, (_, id) => ({ id: String(id) }))),
        meta,
      ),
    ).toThrow('1 to 100 rows');
    expect(importTemplate(meta)).toBe('id,label,sort_order,enabled,aliases\n');
  });

  it('finds duplicate primary keys before submitting either file format', () => {
    expect(() => parseResourceImport('tags.csv', 'id,label\na,First\na,Second\n', meta)).toThrow(
      'Rows 1 and 2 have the same id',
    );
    expect(() =>
      parseResourceImport('tags.json', '[{"id":"a"},{"id":"b"},{"id":"a"}]', meta),
    ).toThrow('Rows 1 and 3 have the same id');
  });
});
