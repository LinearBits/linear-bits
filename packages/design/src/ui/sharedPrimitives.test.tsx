// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { HomeIcon } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Accordion, AccordionItem } from './Accordion';
import { ButtonGroup } from './ButtonGroup';
import { DisableInteraction } from './DisableInteraction';
import { DocsButton } from './DocsButton';
import { ExportMenu, rowsToCsv, rowsToMarkdown, toCsvCell } from './ExportMenu';
import { FilterPopover } from './FilterPopover';
import { LoadMoreSentinel } from './LoadMoreSentinel';
import { ProfileImage } from './ProfileImage';
import { RawJsonView } from './RawJsonView';
import { ResourceItem, ResourceList } from './ResourceList';
import { SidebarFrame, SidebarGroup, SidebarRowIcon, SidebarRowLabel } from './SidebarFrame';
import { SortDropdown } from './SortDropdown';
import { TextLink } from './TextLink';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SortDropdown', () => {
  it('keeps the direction when the column changes and returns focus to its trigger', () => {
    const onChange = vi.fn();
    render(
      <SortDropdown
        label="Sort library"
        options={[
          { value: 'title', label: 'Title' },
          { value: 'created_at', label: 'Created' },
        ]}
        value="created_at_desc"
        onChange={onChange}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Sort library: Created, descending' });
    fireEvent.click(trigger);
    expect(document.activeElement?.textContent).toBe('Created');
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowUp' });
    expect(document.activeElement?.textContent).toBe('Title');
    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Title' }));
    expect(onChange).toHaveBeenCalledWith('title_desc');
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('FilterPopover', () => {
  const options = [
    { id: 'paid', label: 'Paid' },
    { id: 'open', label: 'Open' },
    { id: 'void', label: 'Void' },
  ];

  it('saves in option order and drops an unsaved draft on Escape', () => {
    const onSave = vi.fn();
    render(
      <FilterPopover
        name="Status"
        options={options}
        activeOptions={['open']}
        valueKey="id"
        labelKey="label"
        onSaveFilters={onSave}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Status: Open' });
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Void' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onSave).not.toHaveBeenCalled();

    fireEvent.click(trigger);
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Void' }).checked).toBe(false);
    fireEvent.click(screen.getByRole('checkbox', { name: 'Paid' }));
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSave).toHaveBeenCalledWith(['paid', 'open']);
  });
});

describe('tabbing out of a popover', () => {
  it('closes a menu and hands focus back to its trigger', () => {
    render(
      <SortDropdown
        options={[{ value: 'title', label: 'Title' }]}
        value="title_asc"
        onChange={() => {}}
      />,
    );
    const trigger = screen.getByRole('button');
    fireEvent.click(trigger);
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps a filter open until Tab leaves its last control', () => {
    render(
      <FilterPopover
        name="Status"
        options={[{ id: 'paid', label: 'Paid' }]}
        activeOptions={[]}
        valueKey="id"
        labelKey="label"
        onSaveFilters={() => {}}
      />,
    );
    const trigger = screen.getByRole('button', { name: 'Status' });
    fireEvent.click(trigger);
    fireEvent.keyDown(screen.getByRole('checkbox'), { key: 'Tab' });
    expect(screen.getByRole('dialog')).toBeTruthy();
    const save = screen.getByRole('button', { name: 'Save' });
    save.focus();
    fireEvent.keyDown(save, { key: 'Tab' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

describe('ResourceList', () => {
  it('opens a row and keeps its menu outside the row button', () => {
    const onOpen = vi.fn();
    const onArchive = vi.fn();
    render(
      <ResourceList aria-label="Warehouses">
        <ResourceItem onClick={onOpen} actions={[{ label: 'Archive', onClick: onArchive }]}>
          Cairo
        </ResourceItem>
      </ResourceList>,
    );
    const row = screen.getByRole('button', { name: 'Cairo' });
    const more = screen.getByRole('button', { name: 'More actions' });
    expect(row.contains(more)).toBe(false);
    fireEvent.click(more);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(onArchive).toHaveBeenCalledOnce();
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.click(row);
    expect(onOpen).toHaveBeenCalledOnce();
  });
});

describe('ExportMenu', () => {
  it('opens a typed formula as text and quotes separators', () => {
    expect(toCsvCell('=HYPERLINK("http://x","y")')).toBe('"\'=HYPERLINK(""http://x"",""y"")"');
    expect(toCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(toCsvCell('a,b@example.com')).toBe('"a,b@example.com"');
    expect(toCsvCell(-4)).toBe('-4');
    expect(toCsvCell(null)).toBe('');
  });

  it('writes CSV and Markdown from the first row’s columns', () => {
    const rows = [
      { name: 'A|B', total: 2 },
      { name: 'C', total: null },
    ];
    expect(rowsToCsv(rows)).toBe('name,total\nA|B,2\nC,');
    expect(rowsToMarkdown(rows)).toBe('| name | total |\n| --- | --- |\n| A\\|B | 2 |\n| C |  |');
  });

  it('copies in the chosen format and says so', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText }, userAgent: '' });
    const getRows = vi.fn(() => [{ name: 'Ada' }]);
    render(<ExportMenu getRows={getRows} fileName="people" />);
    expect(getRows).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Export' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('menuitem', { name: 'Copy as CSV' }));
    });
    expect(getRows).toHaveBeenCalledOnce();
    expect(await screen.findByRole('button', { name: 'Copied CSV' })).toBeTruthy();
  });
});

describe('DisableInteraction', () => {
  it('ignores clicks and Enter while disabled, without moving focus', () => {
    const onClick = vi.fn();
    const onKeyDown = vi.fn();
    const ui = (disabled: boolean) => (
      <DisableInteraction disabled={disabled}>
        <button type="button" tabIndex={0} onClick={onClick} onKeyDown={onKeyDown}>
          Vote
        </button>
      </DisableInteraction>
    );
    const { rerender } = render(ui(true));
    const button = screen.getByRole('button', { name: 'Vote' });
    button.focus();
    fireEvent.click(button);
    fireEvent.keyDown(button, { key: 'Enter' });
    expect(onClick).not.toHaveBeenCalled();
    expect(onKeyDown).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button);
    rerender(ui(false));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe('LoadMoreSentinel', () => {
  it('loads once per page when it scrolls near and still works as a button', () => {
    let notify: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe() {}
        disconnect() {
          notify = undefined;
        }
      },
    );
    const onLoadMore = vi.fn();
    const { rerender } = render(
      <LoadMoreSentinel loadedCount={10} remaining={5} onLoadMore={onLoadMore} />,
    );
    act(() => notify?.([{ isIntersecting: true }]));
    act(() => notify?.([{ isIntersecting: true }]));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    rerender(<LoadMoreSentinel loadedCount={20} remaining={5} onLoadMore={onLoadMore} />);
    act(() => notify?.([{ isIntersecting: true }]));
    expect(onLoadMore).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'Load more (5 remaining)' }));
    expect(onLoadMore).toHaveBeenCalledTimes(3);
  });

  it('waits for a click after a page fails instead of asking again by itself', () => {
    let notify: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe() {}
        disconnect() {}
      },
    );
    const onLoadMore = vi.fn();
    const ui = (loading: boolean) => (
      <LoadMoreSentinel loadedCount={10} loading={loading} onLoadMore={onLoadMore} />
    );
    const { rerender } = render(ui(false));
    act(() => notify?.([{ isIntersecting: true }]));
    rerender(ui(true));
    rerender(ui(false));
    act(() => notify?.([{ isIntersecting: true }]));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));
    expect(onLoadMore).toHaveBeenCalledTimes(2);
  });
});

describe('small display parts', () => {
  it('ProfileImage falls back to initials when the picture fails', () => {
    const { container } = render(<ProfileImage name="Ada Lovelace" src="/a.png" labelled />);
    fireEvent.error(container.querySelector('img')!);
    expect(screen.getByRole('img', { name: 'Ada Lovelace' }).textContent).toBe('AL');
  });

  it('TextLink opens other sites in a new tab and keeps app links in place', () => {
    render(
      <>
        <TextLink href="https://example.com">Posting</TextLink>
        <TextLink href="/jobs">Jobs</TextLink>
      </>,
    );
    const external = screen.getByRole('link', { name: /Posting.*opens in a new tab/ });
    expect(external.getAttribute('rel')).toContain('noopener');
    expect(screen.getByRole('link', { name: 'Jobs' }).getAttribute('target')).toBeNull();
  });

  it('DocsButton names its topic', () => {
    render(<DocsButton href="https://react.dev" topic="React" />);
    expect(screen.getByRole('link', { name: 'Docs: React (opens in a new tab)' })).toBeTruthy();
  });

  it('RawJsonView prints JSON with a copy button', () => {
    const { container } = render(<RawJsonView data={{ a: 1 }} />);
    expect(container.querySelector('pre')?.textContent).toBe('{\n  "a": 1\n}');
    expect(screen.getByRole('button', { name: 'Copy JSON' })).toBeTruthy();
  });

  it('Accordion shares one name only when exclusive', () => {
    const items = (
      <>
        <AccordionItem title="One">1</AccordionItem>
        <AccordionItem title="Two">2</AccordionItem>
      </>
    );
    const { container, rerender } = render(<Accordion exclusive>{items}</Accordion>);
    const names = [...container.querySelectorAll('details')].map((d) => d.getAttribute('name'));
    expect(names[0]).toBeTruthy();
    expect(names[0]).toBe(names[1]);
    rerender(<Accordion>{items}</Accordion>);
    expect(container.querySelector('details')?.hasAttribute('name')).toBe(false);
  });

  it('ButtonGroup is a named group', () => {
    render(
      <ButtonGroup aria-label="Scope">
        <button type="button" tabIndex={0}>
          All
        </button>
      </ButtonGroup>,
    );
    expect(screen.getByRole('group', { name: 'Scope' })).toBeTruthy();
  });
});

describe('SidebarFrame', () => {
  it('names its navigation and folds a group without losing the heading', () => {
    const onToggle = vi.fn();
    const ui = (folded: boolean) => (
      <SidebarFrame collapsed={false} label="Workspace apps">
        <SidebarGroup label="Sales" collapsed={false} folded={folded} onToggle={onToggle}>
          <a href="/orders">
            <SidebarRowIcon icon={HomeIcon} />
            <SidebarRowLabel collapsed={false}>Orders</SidebarRowLabel>
          </a>
        </SidebarGroup>
      </SidebarFrame>
    );
    const { rerender } = render(ui(false));
    expect(screen.getByRole('navigation', { name: 'Workspace apps' })).toBeTruthy();
    const heading = screen.getByRole('button', { name: /Sales/ });
    expect(heading.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(heading);
    expect(onToggle).toHaveBeenCalledOnce();
    rerender(ui(true));
    expect(screen.getByRole('button', { name: /Sales/ }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(screen.queryByRole('link', { name: 'Orders' })).toBeNull();
  });
});
