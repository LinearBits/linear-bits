/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import * as clipboard from './copyToClipboard';
import { DataInput } from './DataInput';
import { rowsToCsv, rowsToMarkdown } from './ExportMenu';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it('copies what was typed into an uncontrolled field', () => {
  const copy = vi.spyOn(clipboard, 'copyToClipboard').mockImplementation(() => undefined as never);
  render(<DataInput aria-label="Address" defaultValue="old" copy />);
  fireEvent.change(screen.getByLabelText('Address'), { target: { value: 'new' } });
  fireEvent.click(screen.getByRole('button', { name: 'Copy value' }));
  expect(copy.mock.calls[0]![0]).toBe('new');
});

it('exports a column that the first row does not have', () => {
  const rows = [{ a: 1 }, { a: 2, note: 'late' }];
  expect(rowsToCsv(rows)).toBe('a,note\n1,\n2,late');
  expect(rowsToMarkdown(rows)).toContain('| 2 | late |');
});
