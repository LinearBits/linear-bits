import { describe, expect, it } from 'vitest';
import { csvCell, csvFilename, toCsv } from './csv';

describe('csv', () => {
  it('quotes separators and doubles embedded quotes', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
  });

  it('neutralises formula leads but keeps plain numbers numeric', () => {
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('@cmd')).toBe("'@cmd");
    expect(csvCell('-25')).toBe('-25');
    expect(csvCell(-25)).toBe('-25');
    expect(csvCell('-x')).toBe("'-x");
  });

  it('renders empty and structured values', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
  });

  it('builds a header row and one line per row', () => {
    const rows = [
      { email: 'a@x.dev', n: 1 },
      { email: '=evil', n: 2 },
    ];
    expect(
      toCsv(
        [
          { header: 'Email', value: (row) => row.email },
          { header: 'Count', value: (row) => row.n },
        ],
        rows,
      ),
    ).toBe("Email,Count\na@x.dev,1\n'=evil,2");
  });

  it('dates the filename with the local day, not the UTC day', () => {
    // Built from local fields, so the expectation holds in every timezone; the
    // UTC day of these instants differs from the local day east or west of UTC.
    expect(csvFilename('accounts', new Date(2026, 9, 21, 0, 15))).toBe('accounts-2026-10-21.csv');
    expect(csvFilename('accounts', new Date(2026, 0, 2, 23, 45))).toBe('accounts-2026-01-02.csv');
  });
});
