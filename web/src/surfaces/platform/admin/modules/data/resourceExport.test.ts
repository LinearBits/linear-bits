import { describe, expect, it } from 'vitest';
import { buildExportFile } from './resourceExport';

const meta = { name: 'ledger', fields: [{ name: 'delta' }, { name: 'note' }] } as Parameters<
  typeof buildExportFile
>[0];

function csvRow(row: Record<string, unknown>): string {
  return buildExportFile(meta, [row], 'csv').content.split('\n')[1] ?? '';
}

describe('buildExportFile csv', () => {
  it('keeps negative numbers numeric', () => {
    expect(csvRow({ delta: -25, note: 'refund' })).toBe('-25,refund');
    expect(csvRow({ delta: '-3.5', note: '' })).toBe('-3.5,');
  });

  it('still neutralises formula leads in authored text', () => {
    expect(csvRow({ delta: 1, note: '=HYPERLINK("x")' })).toBe(`1,"'=HYPERLINK(""x"")"`);
    expect(csvRow({ delta: 1, note: '-cmd|calc' })).toBe("1,'-cmd|calc");
    expect(csvRow({ delta: 1, note: '+1 then more' })).toBe("1,'+1 then more");
  });
});
