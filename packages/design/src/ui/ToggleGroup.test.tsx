// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToggleGroup, ToggleGroupItem, useTabIndicator } from './ToggleGroup';

const LEFT: Record<string, number> = { list: 2, grid: 60, table: 130 };
const WIDTH: Record<string, number> = { list: 56, grid: 68, table: 50 };

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return LEFT[this.getAttribute('data-indicator-key') ?? ''] ?? 0;
  });
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return WIDTH[this.getAttribute('data-indicator-key') ?? ''] ?? 0;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function SingleHarness({
  initial = 'list',
  onChange,
}: {
  readonly initial?: string | null;
  readonly onChange?: (v: string) => void;
}) {
  const [value, setValue] = useState<string | null>(initial);
  return (
    <ToggleGroup
      type="single"
      aria-label="View"
      value={value}
      onValueChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    >
      <ToggleGroupItem value="list">List</ToggleGroupItem>
      <ToggleGroupItem value="grid">Grid</ToggleGroupItem>
      <ToggleGroupItem value="disabled" disabled>
        Off
      </ToggleGroupItem>
      <ToggleGroupItem value="table">Table</ToggleGroupItem>
    </ToggleGroup>
  );
}

describe('ToggleGroup single', () => {
  it('renders a radiogroup with a single roving tab stop on the selected item', () => {
    render(<SingleHarness initial="grid" />);
    expect(screen.getByRole('radiogroup', { name: 'View' })).toBeTruthy();
    const grid = screen.getByRole('radio', { name: 'Grid' });
    expect(grid.getAttribute('aria-checked')).toBe('true');
    expect(grid.tabIndex).toBe(0);
    expect(screen.getByRole('radio', { name: 'List' }).tabIndex).toBe(-1);
    expect(screen.getByRole('radio', { name: 'Table' }).getAttribute('aria-checked')).toBe('false');
  });

  it('falls back to the first enabled item as tab stop when nothing is selected', () => {
    render(<SingleHarness initial={null} />);
    expect(screen.getByRole('radio', { name: 'List' }).tabIndex).toBe(0);
    expect(screen.getByRole('radio', { name: 'Grid' }).tabIndex).toBe(-1);
  });

  it('arrow keys move focus and selection, skipping disabled items and wrapping', () => {
    const onChange = vi.fn();
    render(<SingleHarness onChange={onChange} />);
    const list = screen.getByRole('radio', { name: 'List' });
    list.focus();
    fireEvent.keyDown(list, { key: 'ArrowRight' });
    const grid = screen.getByRole('radio', { name: 'Grid' });
    expect(document.activeElement).toBe(grid);
    expect(onChange).toHaveBeenLastCalledWith('grid');
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    const table = screen.getByRole('radio', { name: 'Table' });
    expect(document.activeElement).toBe(table);
    expect(table.getAttribute('aria-checked')).toBe('true');
    expect(table.tabIndex).toBe(0);
    fireEvent.keyDown(table, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(list);
    fireEvent.keyDown(list, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(table);
  });

  it('Home and End jump to the first and last enabled items', () => {
    render(<SingleHarness initial="grid" />);
    const grid = screen.getByRole('radio', { name: 'Grid' });
    grid.focus();
    fireEvent.keyDown(grid, { key: 'End' });
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Table' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'List' }));
  });

  it('click selects; clicking the selected item does not re-fire', () => {
    const onChange = vi.fn();
    render(<SingleHarness onChange={onChange} />);
    fireEvent.click(screen.getByRole('radio', { name: 'List' }));
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('radio', { name: 'Grid' }));
    expect(onChange).toHaveBeenCalledWith('grid');
    fireEvent.click(screen.getByRole('radio', { name: 'Off' }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('slides the indicator pill to the measured selected item', () => {
    const { container } = render(<SingleHarness />);
    const pill = container.querySelector<HTMLElement>('[data-slot="toggle-group-indicator"]')!;
    expect(pill.style.width).toBe('56px');
    expect(pill.style.transform).toBe('translateX(2px)');
    fireEvent.click(screen.getByRole('radio', { name: 'Table' }));
    expect(pill.style.width).toBe('50px');
    expect(pill.style.transform).toBe('translateX(130px)');
  });
});

describe('ToggleGroup multiple', () => {
  it('uses aria-pressed toggle buttons in a labelled group', () => {
    const onChange = vi.fn();
    function Harness() {
      const [value, setValue] = useState<string[]>(['bold']);
      return (
        <ToggleGroup
          type="multiple"
          aria-label="Formatting"
          size="sm"
          value={value}
          onValueChange={(v) => {
            setValue(v);
            onChange(v);
          }}
        >
          <ToggleGroupItem value="bold" aria-label="Bold" icon={<svg />} />
          <ToggleGroupItem value="italic" aria-label="Italic" icon={<svg />} />
        </ToggleGroup>
      );
    }
    const { container } = render(<Harness />);
    expect(screen.getByRole('group', { name: 'Formatting' })).toBeTruthy();
    expect(container.querySelector('[data-slot="toggle-group-indicator"]')).toBeNull();
    const bold = screen.getByRole('button', { name: 'Bold' });
    const italic = screen.getByRole('button', { name: 'Italic' });
    expect(bold.getAttribute('aria-pressed')).toBe('true');
    expect(italic.getAttribute('aria-pressed')).toBe('false');
    expect(italic.tabIndex).toBe(0);
    fireEvent.click(italic);
    expect(onChange).toHaveBeenLastCalledWith(['bold', 'italic']);
    fireEvent.click(bold);
    expect(onChange).toHaveBeenLastCalledWith(['italic']);
    expect(bold.getAttribute('aria-pressed')).toBe('false');
  });

  it('group-level disabled disables every item', () => {
    render(
      <ToggleGroup type="multiple" aria-label="Fmt" disabled value={[]} onValueChange={() => {}}>
        <ToggleGroupItem value="a">A</ToggleGroupItem>
      </ToggleGroup>,
    );
    expect((screen.getByRole('button', { name: 'A' }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe('useTabIndicator', () => {
  it('hides when the key is missing and enables animation after first placement', async () => {
    const seen: { visible: boolean; animate: boolean }[] = [];
    function Probe({ active }: { readonly active: string | null }) {
      const ref = useRef<HTMLDivElement>(null);
      const ind = useTabIndicator(ref, active);
      seen.push({ visible: ind.visible, animate: ind.animate });
      return (
        <div ref={ref}>
          <button tabIndex={0} type="button" data-indicator-key="grid">
            g
          </button>
        </div>
      );
    }
    const { rerender } = render(<Probe active="missing" />);
    expect(seen.at(-1)).toEqual({ visible: false, animate: false });
    rerender(<Probe active="grid" />);
    expect(seen.at(-1)?.visible).toBe(true);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(seen.at(-1)).toEqual({ visible: true, animate: true });
  });
});
