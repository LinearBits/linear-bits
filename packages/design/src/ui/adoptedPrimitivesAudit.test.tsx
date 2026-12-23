import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computeSimpleLineDiff } from './AuditDiffViewer';
import { BannerStack, BannerStackCard, BannerStackProvider, useBannerStack } from './BannerStack';
import { KeyboardShortcut } from './ChromePolish';
import { Dropzone, type DropzoneFileItem } from './Dropzone';
import { FilterBar, type FilterBarValue } from './FilterBar';
import { FormItemLayout } from './FormCard';
import { MultiSelect } from './MultiSelect';
import { SkipToContent } from './SkipToContent';
import { TreeView, type TreeNode } from './TreeView';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Regression tests for behaviour fixed while auditing the adopted Supabase primitives. */

describe('MultiSelect keyboard listbox', () => {
  function Harness({ onChange }: { readonly onChange: (v: string[]) => void }) {
    const [values, setValues] = useState<string[]>([]);
    return (
      <MultiSelect
        ariaLabel="Tags"
        options={[
          { value: 'a', label: 'Arrays' },
          { value: 'b', label: 'Graphs', disabled: true },
          { value: 'c', label: 'Heaps' },
        ]}
        values={values}
        onValuesChange={(next) => {
          setValues(next);
          onChange(next);
        }}
      />
    );
  }

  it('moves the active option with arrows (skipping disabled), commits with Enter, and restores focus on Escape', async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const trigger = screen.getByRole('combobox', { name: 'Tags' });
    fireEvent.keyDown(trigger, { key: 'ArrowDown' });
    act(() => {
      vi.runAllTimers();
    });
    const search = screen.getByRole('searchbox');
    expect(search.getAttribute('aria-activedescendant')).toBe(
      screen.getByRole('option', { name: /Arrays/ }).id,
    );
    fireEvent.keyDown(search, { key: 'ArrowDown' });
    expect(search.getAttribute('aria-activedescendant')).toBe(
      screen.getByRole('option', { name: /Heaps/ }).id,
    );
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onChange).toHaveBeenLastCalledWith(['c']);
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('TreeView roving focus', () => {
  const data: TreeNode[] = [
    { id: 'root', name: 'src', children: [{ id: 'leaf', name: 'index.ts' }] },
    { id: 'other', name: 'README.md' },
  ];

  it('keeps exactly one tab stop and supports parent/child/Home/End navigation', () => {
    render(<TreeView data={data} selectedId="other" defaultExpandedIds={['root']} />);
    const items = screen.getAllByRole('treeitem');
    expect(items.filter((el) => el.tabIndex === 0)).toHaveLength(1);
    expect(items.find((el) => el.tabIndex === 0)?.textContent).toContain('README.md');

    const root = screen.getByRole('treeitem', { name: /src/ });
    root.focus();
    fireEvent.keyDown(root, { key: 'ArrowRight' });
    expect(document.activeElement?.textContent).toContain('index.ts');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(root);
    fireEvent.keyDown(root, { key: 'End' });
    expect(document.activeElement?.textContent).toContain('README.md');
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(root);
  });

  it('submits a cancelled rename once, without the unmount blur re-submitting the draft', async () => {
    vi.useFakeTimers();
    const onRename = vi.fn();
    render(<TreeView data={data} editingId="other" onRenameSubmit={onRename} />);
    act(() => {
      vi.runAllTimers();
    });
    const input = screen.getByRole('textbox', { name: 'Rename README.md' });
    fireEvent.change(input, { target: { value: 'CHANGED.md' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);
    expect(onRename).toHaveBeenCalledTimes(1);
    expect(onRename).toHaveBeenCalledWith('other', 'README.md');
  });
});

describe('Dropzone queue ids', () => {
  it('gives the same file a distinct id each time it is added', () => {
    const file = new File(['x'], 'a.txt', { type: 'text/plain', lastModified: 1 });
    let queue: DropzoneFileItem[] = [];
    const { rerender, container } = render(
      <Dropzone files={queue} onFilesChange={(next) => (queue = next)} />,
    );
    const input = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(input, { target: { files: [file] } });
    rerender(<Dropzone files={queue} onFilesChange={(next) => (queue = next)} />);
    fireEvent.change(input, { target: { files: [file] } });
    expect(queue).toHaveLength(2);
    expect(new Set(queue.map((item) => item.id)).size).toBe(2);
  });
});

describe('computeSimpleLineDiff', () => {
  it('aligns on common lines so one insertion is one added line', () => {
    const diff = computeSimpleLineDiff('a\nb\nc', 'new\na\nb\nc');
    expect(diff.filter((l) => l.kind !== 'unchanged')).toEqual([{ kind: 'added', text: 'new' }]);
    expect(diff.filter((l) => l.kind === 'unchanged').map((l) => l.text)).toEqual(['a', 'b', 'c']);
  });

  it('reports a replaced middle line as one removal and one addition', () => {
    const diff = computeSimpleLineDiff('a\nb\nc', 'a\nB\nc');
    expect(diff).toEqual([
      { kind: 'unchanged', text: 'a' },
      { kind: 'removed', text: 'b' },
      { kind: 'added', text: 'B' },
      { kind: 'unchanged', text: 'c' },
    ]);
  });
});

describe('BannerStack dismissal', () => {
  it('calls onDismiss exactly once under StrictMode', () => {
    const onDismiss = vi.fn();
    function Seeder() {
      const { addBanner, dismissBanner } = useBannerStack();
      return (
        <>
          <button
            tabIndex={0}
            type="button"
            onClick={() =>
              addBanner({
                id: 'n1',
                onDismiss,
                content: <BannerStackCard title="Heads up" />,
              })
            }
          >
            add
          </button>
          <button tabIndex={0} type="button" onClick={() => dismissBanner('n1')}>
            dismiss
          </button>
        </>
      );
    }
    render(
      <StrictMode>
        <BannerStackProvider>
          <Seeder />
          <BannerStack />
        </BannerStackProvider>
      </StrictMode>,
    );
    fireEvent.click(screen.getByText('add'));
    fireEvent.click(screen.getByText('dismiss'));
    fireEvent.click(screen.getByText('dismiss'));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});

describe('FilterBar property pick after typing', () => {
  it('Enter picks the arrow-highlighted property even while free text is typed', () => {
    function Harness() {
      const [value, setValue] = useState<FilterBarValue>({ freeform: '', conditions: [] });
      return (
        <FilterBar
          label="Filter problems"
          properties={[
            { key: 'status', label: 'Status' },
            { key: 'topic', label: 'Topic' },
          ]}
          value={value}
          onChange={setValue}
        />
      );
    }
    render(<Harness />);
    const input = screen.getByRole('combobox', { name: 'Filter problems' });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'sta' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect((input as HTMLInputElement).placeholder).not.toMatch(/Status/);
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect((input as HTMLInputElement).placeholder).toMatch(/Operator for Status/);
  });

  it('keeps the suggestions listbox open when picking property then operator with mouse', () => {
    function Harness() {
      const [value, setValue] = useState<FilterBarValue>({ freeform: '', conditions: [] });
      return (
        <FilterBar
          label="Filter problems"
          properties={[
            {
              key: 'status',
              label: 'Status',
              options: [{ value: 'solved', label: 'Solved' }],
            },
          ]}
          value={value}
          onChange={setValue}
        />
      );
    }
    render(<Harness />);
    const input = screen.getByRole('combobox', { name: 'Filter problems' });
    fireEvent.focus(input);
    // Real browser click dispatches a bubbling mousedown onto document; usePopoverDismiss must not
    // see the newly unmounted property option as an outside click.
    fireEvent.mouseDown(screen.getByRole('option', { name: /Status/ }));
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole('option', { name: /^=/ }));
    expect(screen.getByRole('listbox')).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole('option', { name: /^Solved/i }));
    expect(screen.getByText('Solved')).toBeTruthy();

    // Clicking the already-focused input reopens suggestions after Escape dismissed them.
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    fireEvent.click(input);
    expect(screen.getByRole('listbox')).toBeTruthy();
  });
});

describe('SkipToContent', () => {
  it('moves focus to the hash target and makes it programmatically focusable', () => {
    render(
      <>
        <SkipToContent href="#main-content" />
        <main id="main-content">content</main>
      </>,
    );
    fireEvent.click(screen.getByRole('link', { name: 'Skip to content' }));
    const main = document.getElementById('main-content')!;
    expect(main.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(main);
  });
});

describe('FormItemLayout', () => {
  it('describes its control with the description and error and marks it invalid', () => {
    render(
      <FormItemLayout
        label="Display name"
        htmlFor="name"
        description="Shown on your profile"
        error="Required"
      >
        <input id="name" />
      </FormItemLayout>,
    );
    const input = screen.getByLabelText('Display name');
    const ids = (input.getAttribute('aria-describedby') ?? '').split(' ');
    expect(ids.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'Shown on your profile',
      'Required',
    ]);
    expect(input.getAttribute('aria-invalid')).toBe('true');
  });
});

describe('KeyboardShortcut preformatted', () => {
  it('renders labels verbatim instead of re-mapping Shift/Alt', () => {
    render(<KeyboardShortcut keys={['Ctrl', 'Shift', 'K']} preformatted />);
    expect(screen.getByText('Ctrl Shift K')).toBeTruthy();
  });
});
