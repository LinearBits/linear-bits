/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  Badge,
  Callout,
  Card,
  Select,
  StatCard,
  Tabs,
  tabPanelProps,
  type TabItem,
} from './primitives';

afterEach(cleanup);

it.each(['good', 'warn', 'bad', 'accent'] as const)('uses theme-aware %s badge ink', (tone) => {
  const { getByText } = render(<Badge tone={tone}>Status</Badge>);
  expect(getByText('Status').classList.contains(`text-${tone}`)).toBe(true);
});

describe('Card', () => {
  it('titles with an h3 by default and takes a heading level', () => {
    const { getByRole, rerender } = render(<Card title="Workbench" />);
    expect(getByRole('heading', { name: 'Workbench' }).tagName).toBe('H3');
    rerender(<Card title="Workbench" headingLevel={1} />);
    expect(getByRole('heading', { name: 'Workbench', level: 1 })).toBeTruthy();
  });

  it('supports collapsible default-closed state with persistence and summary', () => {
    localStorage.removeItem('test:card-collapse');
    const { getByRole, queryByRole, getByText } = render(
      <Card
        title="Metrics"
        collapsible
        defaultOpen={false}
        persistKey="test:card-collapse"
        summary="4 active"
      >
        <input aria-label="Details" />
      </Card>,
    );
    expect(getByText('4 active')).toBeTruthy();
    const expand = getByRole('button', { name: 'Expand section' });
    expect(document.getElementById(expand.getAttribute('aria-controls')!)).toHaveProperty(
      'hidden',
      true,
    );
    expect(queryByRole('textbox')).toBeNull();
    fireEvent.click(getByRole('button', { name: 'Expand section' }));
    fireEvent.change(getByRole('textbox', { name: 'Details' }), { target: { value: 'Draft' } });
    expect(localStorage.getItem('test:card-collapse')).toBe('1');
    fireEvent.click(getByRole('button', { name: 'Collapse section' }));
    fireEvent.click(getByRole('button', { name: 'Expand section' }));
    expect(getByRole('textbox', { name: 'Details' })).toHaveProperty('value', 'Draft');
    localStorage.removeItem('test:card-collapse');
  });
});

describe('StatCard', () => {
  it('renders inline delta, sparkline SVG, and progress ring SVG', () => {
    const { container, getByText, rerender } = render(
      <StatCard
        label="Revenue"
        value="$12,400"
        delta={{ value: '+14%', tone: 'good' }}
        sparkline={[10, 12, 11, 15]}
      />,
    );
    expect(getByText('+14%')).toBeTruthy();
    expect(container.querySelector('svg')).toBeTruthy();
    rerender(<StatCard label="Completion" value="80%" progress={80} />);
    expect(container.querySelector('svg text')?.textContent).toBe('80');
  });
});

describe('Callout', () => {
  it('keeps status icon decoration out of the announced title and leaves actions available', () => {
    const { getByRole } = render(
      <Callout tone="warn" title="Refresh needed" role="status">
        <button tabIndex={0} type="button">
          Refresh
        </button>
      </Callout>,
    );
    const status = getByRole('status');
    expect(status.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(status.contains(getByRole('button', { name: 'Refresh' }))).toBe(true);
  });

  it('passes role and aria attributes through', () => {
    const { getByRole } = render(
      <Callout tone="bad" role="alert" aria-live="assertive" aria-labelledby="t">
        Could not load the journal.
      </Callout>,
    );
    const alert = getByRole('alert');
    expect(alert.getAttribute('aria-live')).toBe('assertive');
    expect(alert.getAttribute('aria-labelledby')).toBe('t');
  });
});

it('preserves the label and validation state of a disabled native select', () => {
  const { getByRole } = render(
    <Select label="Currency" aria-invalid disabled options={[{ value: 'usd', label: 'USD' }]} />,
  );
  const input = getByRole('combobox', { name: 'Currency' });
  expect(input.getAttribute('aria-invalid')).toBe('true');
  expect(input.hasAttribute('disabled')).toBe(true);
});

type View = 'notes' | 'tests' | 'runs';
const ITEMS: readonly TabItem<View>[] = [
  { id: 'notes', label: 'Notes' },
  { id: 'tests', label: 'Tests' },
  { id: 'runs', label: 'Runs' },
];

function Bar({ idPrefix, dir }: { readonly idPrefix?: string; readonly dir?: 'rtl' }) {
  const [value, setValue] = useState<View>('notes');
  return (
    <div dir={dir} style={dir ? { direction: 'rtl' } : undefined}>
      <Tabs
        items={ITEMS}
        value={value}
        onChange={setValue}
        aria-label="Workbench views"
        {...(idPrefix ? { idPrefix } : {})}
      />
      {idPrefix && <div {...tabPanelProps(idPrefix, value)}>{value} panel</div>}
    </div>
  );
}

describe('Tabs', () => {
  it('ties each tab to its panel through idPrefix', () => {
    const { getByRole } = render(<Bar idPrefix="wb" />);
    const tab = getByRole('tab', { name: 'Notes' });
    expect(tab.id).toBe('wb-tab-notes');
    expect(tab.getAttribute('aria-controls')).toBe('wb-panel-notes');
    const panel = getByRole('tabpanel', { name: 'Notes' });
    expect(panel.id).toBe('wb-panel-notes');
    expect(getByRole('tablist', { name: 'Workbench views' })).toBeTruthy();
  });

  it('renders no ids without idPrefix', () => {
    const { getByRole } = render(<Bar />);
    expect(getByRole('tab', { name: 'Notes' }).hasAttribute('id')).toBe(false);
    expect(getByRole('tab', { name: 'Notes' }).hasAttribute('aria-controls')).toBe(false);
  });

  it('keeps one tab stop and moves with arrows, Home, and End', () => {
    const { getByRole } = render(<Bar />);
    const notes = getByRole('tab', { name: 'Notes' });
    expect(notes.tabIndex).toBe(0);
    expect(getByRole('tab', { name: 'Tests' }).tabIndex).toBe(-1);
    notes.focus();
    fireEvent.keyDown(notes, { key: 'ArrowRight' });
    const tests = getByRole('tab', { name: 'Tests' });
    expect(document.activeElement).toBe(tests);
    expect(tests.getAttribute('aria-selected')).toBe('true');
    expect(tests.tabIndex).toBe(0);
    fireEvent.keyDown(tests, { key: 'End' });
    expect(document.activeElement).toBe(getByRole('tab', { name: 'Runs' }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(getByRole('tab', { name: 'Notes' }));
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(getByRole('tab', { name: 'Runs' }));
    fireEvent.keyDown(document.activeElement!, { key: 'Home' });
    expect(getByRole('tab', { name: 'Notes' }).getAttribute('aria-selected')).toBe('true');
  });

  it('mirrors the arrows right to left', () => {
    const { getByRole } = render(<Bar dir="rtl" />);
    const notes = getByRole('tab', { name: 'Notes' });
    notes.focus();
    fireEvent.keyDown(notes, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(getByRole('tab', { name: 'Tests' }));
  });

  it('wraps each group, and the arrows cross from one to the next', () => {
    const onChange = vi.fn();
    const { getByRole, container } = render(
      <Tabs
        items={[
          { id: 'cast', label: 'Cast', group: 'room' },
          {
            id: 'notes',
            label: 'Notes',
            group: 'room',
            icon: <svg data-icon aria-hidden="true" />,
            badge: <svg data-lock aria-hidden="true" />,
            buttonProps: { 'aria-label': 'Notes (locked)', id: 'my-notes', className: 'held' },
          },
          { id: 'map', label: 'Map', group: 'house' },
        ]}
        value="notes"
        onChange={onChange}
        unstyled
        className="own"
        groupProps={(group) => ({ className: 'cluster', 'data-cluster': group })}
      />,
    );
    expect(getByRole('tablist').className).toBe('own');
    expect(
      [...container.querySelectorAll('.cluster')].map((wrapper) => [
        wrapper.getAttribute('data-cluster'),
        wrapper.textContent,
      ]),
    ).toEqual([
      ['room', 'CastNotes'],
      ['house', 'Map'],
    ]);
    const notes = getByRole('tab', { name: 'Notes (locked)' });
    expect(notes.id).toBe('my-notes');
    expect(notes.className).toBe('held');
    expect(notes.querySelector('[data-icon]')).toBeTruthy();
    expect(notes.querySelector('[data-lock]')).toBeTruthy();
    notes.focus();
    fireEvent.keyDown(notes, { key: 'ArrowRight' });
    expect(document.activeElement).toBe(getByRole('tab', { name: 'Map' }));
    expect(onChange).toHaveBeenLastCalledWith('map');
  });

  it('marks no tab as selected when the open view is elsewhere, and stays reachable', () => {
    const onChange = vi.fn();
    const { getAllByRole, getByRole } = render(
      <Tabs items={ITEMS} value="tests" onChange={onChange} noneSelected />,
    );
    expect(getAllByRole('tab').map((tab) => tab.getAttribute('aria-selected'))).toEqual([
      'false',
      'false',
      'false',
    ]);
    const tests = getByRole('tab', { name: 'Tests' });
    expect(tests.tabIndex).toBe(0);
    fireEvent.click(tests);
    expect(onChange).toHaveBeenCalledWith('tests');
  });
});
