// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createFieldRow,
  createSingleValueRow,
  findDuplicateKeys,
  KeyValueFieldArray,
  SingleValueFieldArray,
  type FieldRow,
  type KeyValueFieldArrayProps,
  type SingleFieldRow,
} from './KeyValueFieldArray';

afterEach(() => {
  cleanup();
});

function KvHarness({
  initial = [],
  onRows,
  ...rest
}: Partial<KeyValueFieldArrayProps> & {
  readonly initial?: FieldRow[];
  readonly onRows?: (rows: FieldRow[]) => void;
}) {
  const [rows, setRows] = useState<FieldRow[]>(initial);
  return (
    <KeyValueFieldArray
      label="Headers"
      keyPlaceholder="Header name"
      valuePlaceholder="Header value"
      {...rest}
      value={rows}
      onChange={(next) => {
        setRows(next);
        onRows?.(next);
      }}
    />
  );
}

function SingleHarness({
  initial = [],
  pasteSeparator,
}: {
  readonly initial?: SingleFieldRow[];
  readonly pasteSeparator?: RegExp;
}) {
  const [rows, setRows] = useState<SingleFieldRow[]>(initial);
  return (
    <SingleValueFieldArray
      label="URLs"
      valueLabel="URL"
      addLabel="Add URL"
      pasteSeparator={pasteSeparator}
      value={rows}
      onChange={setRows}
    />
  );
}

describe('createFieldRow / findDuplicateKeys', () => {
  it('creates rows with unique ids', () => {
    const a = createFieldRow();
    const b = createFieldRow('k', 'v');
    expect(a.id).not.toBe(b.id);
    expect(b).toMatchObject({ key: 'k', value: 'v' });
    expect(createSingleValueRow('x').value).toBe('x');
  });

  it('flags later rows that repeat a trimmed key, optionally case-insensitively', () => {
    const rows = [
      { id: 'a', key: 'Accept', value: '' },
      { id: 'b', key: ' Accept ', value: '' },
      { id: 'c', key: 'accept', value: '' },
      { id: 'd', key: '', value: '' },
      { id: 'e', key: '', value: '' },
    ];
    expect([...findDuplicateKeys(rows)]).toEqual([['b', 1]]);
    expect([...findDuplicateKeys(rows, true)]).toEqual([
      ['b', 1],
      ['c', 1],
    ]);
  });
});

describe('KeyValueFieldArray', () => {
  it('adds a labelled row and focuses its key input', () => {
    const onRows = vi.fn();
    render(<KvHarness onRows={onRows} />);
    expect(screen.getByRole('group', { name: 'Headers' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Add row' }));
    const key = screen.getByRole('textbox', { name: 'Key 1' });
    expect(screen.getByRole('textbox', { name: 'Value 1' })).toBeTruthy();
    expect(document.activeElement).toBe(key);
    expect(key.getAttribute('placeholder')).toBe('Header name');
    expect(onRows).toHaveBeenCalledTimes(1);
  });

  it('edits key and value of the targeted row only', () => {
    const onRows = vi.fn();
    render(
      <KvHarness
        onRows={onRows}
        initial={[
          { id: 'a', key: 'a', value: '1' },
          { id: 'b', key: 'b', value: '2' },
        ]}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Value 2' }), {
      target: { value: '22' },
    });
    expect(onRows).toHaveBeenLastCalledWith([
      { id: 'a', key: 'a', value: '1' },
      { id: 'b', key: 'b', value: '22' },
    ]);
  });

  it('removing a row focuses the next row, then the previous, then the add button', () => {
    render(
      <KvHarness
        initial={[
          { id: 'a', key: 'first', value: '' },
          { id: 'b', key: 'second', value: '' },
          { id: 'c', key: 'third', value: '' },
        ]}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 1' }));
    expect((document.activeElement as HTMLInputElement).value).toBe('second');
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 2' }));
    expect((document.activeElement as HTMLInputElement).value).toBe('second');
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 1' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add row' }));
  });

  it('shows a duplicate-key warning linked to the offending input', () => {
    render(
      <KvHarness
        initial={[
          { id: 'a', key: 'x-id', value: '' },
          { id: 'b', key: 'x-id', value: '' },
        ]}
      />,
    );
    const second = screen.getByRole('textbox', { name: 'Key 2' });
    const warnId = second.getAttribute('aria-describedby');
    expect(warnId).toBeTruthy();
    expect(document.getElementById(warnId!)?.textContent).toMatch(/already used in row 1/);
    expect(screen.getByRole('textbox', { name: 'Key 1' }).hasAttribute('aria-describedby')).toBe(
      false,
    );
  });

  it('disables adding at maxRows and removing at minRows', () => {
    render(<KvHarness maxRows={1} minRows={1} initial={[createFieldRow('k', 'v')]} />);
    const add = screen.getByRole('button', { name: 'Add row' }) as HTMLButtonElement;
    expect(add.disabled).toBe(true);
    expect(screen.getByText('Maximum of 1 row')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: 'Remove row 1' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('respects disabled', () => {
    render(<KvHarness disabled initial={[createFieldRow('k', 'v')]} />);
    expect((screen.getByRole('textbox', { name: 'Key 1' }) as HTMLInputElement).disabled).toBe(
      true,
    );
    expect((screen.getByRole('button', { name: 'Add row' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });
});

describe('SingleValueFieldArray', () => {
  it('adds, focuses, and removes rows with custom labels', () => {
    render(<SingleHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'Add URL' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add URL' }));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'URL 2' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove row 2' }));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'URL 1' }));
    expect(screen.queryByRole('textbox', { name: 'URL 2' })).toBeNull();
  });

  it('fans a separated paste out into new rows', () => {
    render(<SingleHarness pasteSeparator={/[\s,]+/} initial={[{ id: 'a', value: '' }]} />);
    const input = screen.getByRole('textbox', { name: 'URL 1' });
    fireEvent.paste(input, {
      clipboardData: { getData: () => 'https://a.dev, https://b.dev https://c.dev' },
    });
    expect((screen.getByRole('textbox', { name: 'URL 1' }) as HTMLInputElement).value).toBe(
      'https://a.dev',
    );
    expect((screen.getByRole('textbox', { name: 'URL 3' }) as HTMLInputElement).value).toBe(
      'https://c.dev',
    );
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'URL 3' }));
  });
});
