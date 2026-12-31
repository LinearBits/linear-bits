/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

type MockBlock = {
  id: string;
  type: string;
  content: string;
  props?: Record<string, unknown>;
  checked?: boolean;
};

const capturedEditorState = vi.hoisted(() => ({
  lastValue: [] as MockBlock[],
  onChange: null as ((blocks: MockBlock[]) => void) | null,
  flushOnBlur: undefined as boolean | undefined,
  allowedTypes: undefined as readonly string[] | undefined,
}));

vi.mock('@/components/shared/TiptapBlockEditor', () => ({
  TiptapBlockNotesEditor: ({
    value,
    onChange,
    flushOnBlur,
    allowedTypes,
  }: {
    value: string;
    onChange: (json: string) => void;
    readOnly?: boolean;
    flushOnBlur?: boolean;
    allowedTypes?: readonly string[];
  }) => {
    const parsed = JSON.parse(value) as MockBlock[];
    capturedEditorState.lastValue = parsed;
    capturedEditorState.onChange = (nextBlocks) => onChange(JSON.stringify(nextBlocks));
    capturedEditorState.flushOnBlur = flushOnBlur;
    capturedEditorState.allowedTypes = allowedTypes;
    return <div data-testid="mock-block-notes-editor">{value}</div>;
  },
}));

import { SummaryBlockEditor } from './SummaryBlockEditor';

describe('SummaryBlockEditor', () => {
  afterEach(() => {
    cleanup();
    capturedEditorState.lastValue = [];
    capturedEditorState.onChange = null;
    capturedEditorState.flushOnBlur = undefined;
    capturedEditorState.allowedTypes = undefined;
  });

  it('flushes the block editor on blur, so a Save click keeps the last keystrokes', () => {
    render(<SummaryBlockEditor value="Summary" onChange={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    expect(capturedEditorState.flushOnBlur).toBe(true);
  });

  it('syncs external value changes while in Block Editor mode', () => {
    function Harness({ externalValue }: { externalValue: string }) {
      const [val, setVal] = useState(externalValue);
      if (val !== externalValue) setVal(externalValue);
      return <SummaryBlockEditor value={val} onChange={setVal} />;
    }

    const { rerender } = render(<Harness externalValue="Initial course summary" />);
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));

    expect(JSON.stringify(capturedEditorState.lastValue)).toContain('Initial course summary');

    rerender(<Harness externalValue="Second selected course summary" />);
    expect(JSON.stringify(capturedEditorState.lastValue)).toContain(
      'Second selected course summary',
    );
  });

  it('round-trips headings, numbered lists, checklists, fenced code, and dividers between plain and block mode', () => {
    const markdown = [
      '## Key Concepts',
      '1. First step',
      '- [x] Verified invariant',
      '```ts\nconst x = 42;\n```',
      '---',
    ].join('\n\n');

    const onChange = vi.fn();
    render(<SummaryBlockEditor value={markdown} onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    const parsed = capturedEditorState.lastValue;

    expect(parsed.map((b) => b.type)).toEqual([
      'heading-2',
      'numbered-list',
      'check-list',
      'code',
      'divider',
    ]);
    expect(parsed[2]?.props?.checked).toBe(true);

    // Emit the same blocks back from the editor and verify lossless markdown reconstruction
    act(() => {
      capturedEditorState.onChange?.(capturedEditorState.lastValue);
    });
    expect(onChange).toHaveBeenCalledWith(markdown);
  });

  // The to-do renderer reads and writes `props.checked`: a tick read from the
  // top-level field saved every ticked item as `- [ ]`.
  it('saves a ticked to-do from the props the checkbox writes', () => {
    const onChange = vi.fn();
    render(<SummaryBlockEditor value="- [ ] ship it" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    const [todo] = capturedEditorState.lastValue;
    expect(todo?.props?.checked).toBe(false);

    act(() => {
      capturedEditorState.onChange?.([{ ...todo!, props: { ...todo!.props, checked: true } }]);
    });
    expect(onChange).toHaveBeenLastCalledWith('- [x] ship it');
  });

  it('offers only blocks the summary text keeps, and each one reloads as itself', () => {
    const onChange = vi.fn();
    render(<SummaryBlockEditor value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    const allowed = capturedEditorState.allowedTypes ?? [];
    for (const lost of ['table', 'image', 'toggle', 'callout']) {
      expect(allowed).not.toContain(lost);
    }

    act(() => {
      capturedEditorState.onChange?.(
        allowed.map((type, i) => ({
          id: `b${i}`,
          type,
          content: type === 'divider' ? '' : `item ${i}`,
          props: {},
        })),
      );
    });
    const saved = onChange.mock.calls.at(-1)?.[0] as string;
    cleanup();
    render(<SummaryBlockEditor value={saved} onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    expect(capturedEditorState.lastValue.map((block) => block.type)).toEqual([...allowed]);
  });

  it('leaves the way back to plain text open when the field turns read-only in block mode', () => {
    const { rerender } = render(<SummaryBlockEditor value="Summary" onChange={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    rerender(<SummaryBlockEditor value="Summary" onChange={vi.fn()} disabled />);

    const plain = screen.getByRole('button', { name: 'Plain text' }) as HTMLButtonElement;
    expect(plain.disabled).toBe(false);
    fireEvent.click(plain);
    expect(screen.queryByTestId('mock-block-notes-editor')).toBeNull();
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).disabled).toBe(true);
    expect(
      (screen.getByRole('button', { name: 'Block Editor' }) as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('keeps snake_case and code spans literal instead of italicizing between underscores', () => {
    render(
      <SummaryBlockEditor
        value="use max_sum and min_sum, `a_b_c` or _really_"
        onChange={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Block Editor' }));
    expect(capturedEditorState.lastValue[0]?.content).toBe(
      'use max_sum and min_sum, <code>a_b_c</code> or <em>really</em>',
    );
  });
});
