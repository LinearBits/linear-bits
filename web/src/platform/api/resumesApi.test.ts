import { describe, expect, it } from 'vitest';
import { joinPresent, tidyResumeText } from './resumesApi';

describe('tidyResumeText', () => {
  it('drops the empty brackets a lifted-out date range leaves behind', () => {
    expect(tidyResumeText('Northwind Payments ()')).toBe('Northwind Payments');
    expect(tidyResumeText('Contoso ( ) [ ]')).toBe('Contoso');
    expect(tidyResumeText('Acme ( () )')).toBe('Acme');
  });

  it('trims dangling separators and collapses whitespace', () => {
    expect(tidyResumeText('  Acme   Corp  ·  ')).toBe('Acme Corp');
    expect(tidyResumeText('| Remote')).toBe('Remote');
    expect(tidyResumeText('Staff Engineer —')).toBe('Staff Engineer');
  });

  it('keeps meaningful parentheses and inner separators', () => {
    expect(tidyResumeText('Contoso (Remote)')).toBe('Contoso (Remote)');
    expect(tidyResumeText('B.S. — Computer Science')).toBe('B.S. — Computer Science');
  });

  it('treats missing values as empty', () => {
    expect(tidyResumeText(undefined)).toBe('');
    expect(tidyResumeText(null)).toBe('');
    expect(tidyResumeText('()')).toBe('');
  });
});

describe('joinPresent', () => {
  it('joins only the parts that remain after tidying', () => {
    expect(joinPresent(['Northwind Payments ()', ''], ' · ')).toBe('Northwind Payments');
    expect(joinPresent(['', 'B.S. Computer Science'], ' — ')).toBe('B.S. Computer Science');
    expect(joinPresent([undefined, '  ', '()'], ' – ')).toBe('');
    expect(joinPresent(['2019', '2023'], ' – ')).toBe('2019 – 2023');
  });
});
