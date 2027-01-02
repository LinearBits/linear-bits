import { describe, expect, it } from 'vitest';
import { pageTitle } from './useDocumentTitle';

describe('pageTitle', () => {
  it('keeps a single brand on formatted ERP titles and matching workspace names', () => {
    expect(pageTitle(pageTitle('Sales orders · Sales'))).toBe('Sales orders · Sales · LinearBits');
    expect(pageTitle('Apps · LinearBits')).toBe('Apps · LinearBits');
    expect(pageTitle('LinearBits')).toBe('LinearBits');
  });

  it('preserves different workspace names and custom brands', () => {
    expect(pageTitle('Apps · Moon', 'Moon Shop')).toBe('Apps · Moon · Moon Shop');
    expect(pageTitle('Apps · Moon Shop', 'Moon Shop')).toBe('Apps · Moon Shop');
    expect(pageTitle('  ', 'Moon Shop')).toBe('Moon Shop');
  });
});
