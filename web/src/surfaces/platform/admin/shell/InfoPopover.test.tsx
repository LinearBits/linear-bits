/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { UsersIcon } from 'lucide-react';
import { AdminTabs } from './AdminTabs';
import { AdminDisclosure, InfoButton } from './InfoPopover';
import { StatCard } from './StatCard';

afterEach(cleanup);

describe('InfoButton', () => {
  it('opens the explanation below its eye button and closes on a second press', () => {
    render(
      <InfoButton
        label="About refunds"
        info={{
          title: 'Refunds',
          summary: 'Every refund across customers.',
          points: ['Filter by date', 'Export CSV'],
          note: 'Needs Revenue view.',
        }}
      />,
    );
    const button = screen.getByRole('button', { name: 'About refunds' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    const dialog = screen.getByRole('dialog', { name: 'About refunds' });
    expect(within(dialog).getByText('Every refund across customers.')).toBeTruthy();
    expect(within(dialog).getByText('Export CSV')).toBeTruthy();
    expect(within(dialog).getByText('Needs Revenue view.')).toBeTruthy();
    fireEvent.click(button);
    expect(screen.queryByRole('dialog', { name: 'About refunds' })).toBeNull();
  });
});

describe('AdminTabs info', () => {
  function Harness() {
    const [value, setValue] = useState<'a' | 'b'>('a');
    return (
      <AdminTabs
        id="t"
        label="Views"
        value={value}
        onValueChange={setValue}
        tabs={[
          { id: 'a', label: 'Overview', info: { summary: 'Headline numbers.' } },
          { id: 'b', label: 'Refunds', info: { summary: 'Every refund.' } },
        ]}
      />
    );
  }

  it('explains the selected tab and lists the others on demand', () => {
    render(<Harness />);
    // The eye button sits outside the tablist so the list holds only tabs.
    expect(within(screen.getByRole('tablist')).queryByRole('button', { name: /About/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'About the Overview tab' }));
    const dialog = screen.getByRole('dialog', { name: 'About the Overview tab' });
    expect(within(dialog).getByText('Headline numbers.')).toBeTruthy();
    expect(within(dialog).queryByText('Every refund.')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: /Show the other views/ }));
    expect(within(dialog).getByText('Every refund.')).toBeTruthy();
  });

  it('follows the selected tab', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('tab', { name: 'Refunds' }));
    expect(screen.getByRole('button', { name: 'About the Refunds tab' })).toBeTruthy();
  });

  it('renders no eye button when no tab has info', () => {
    render(
      <AdminTabs
        id="t"
        label="Views"
        value="a"
        onValueChange={() => {}}
        tabs={[{ id: 'a', label: 'Overview' }]}
      />,
    );
    expect(screen.queryByRole('button', { name: /About/ })).toBeNull();
  });
});

describe('AdminDisclosure', () => {
  it('keeps its content hidden until asked', () => {
    render(
      <AdminDisclosure summary="Advanced filters">
        <p>Date range</p>
      </AdminDisclosure>,
    );
    expect(screen.queryByText('Date range')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Advanced filters/ }));
    expect(screen.getByText('Date range')).toBeTruthy();
  });
});

describe('StatCard', () => {
  it('shows the value, a signed delta and a labelled trend', () => {
    render(
      <StatCard
        label="Signups"
        value="1,204"
        sub="Last 30 days"
        icon={UsersIcon}
        trend={[1, 4, 2, 8]}
        delta={{ value: 12, label: 'vs prior' }}
      />,
    );
    expect(screen.getByText('1,204')).toBeTruthy();
    expect(screen.getByText('+12')).toBeTruthy();
    expect(screen.getByRole('img', { name: 'Signups: 1, 4, 2, 8' })).toBeTruthy();
  });

  it('becomes a link, announces an alarm, and carries its own eye button', () => {
    render(
      <MemoryRouter>
        <StatCard
          label="Past due"
          value="3"
          icon={UsersIcon}
          alarm
          to="/billing"
          info={{ summary: 'Subscriptions whose last charge failed.' }}
        />
      </MemoryRouter>,
    );
    const link = screen.getByRole('link');
    expect(link.getAttribute('href')).toBe('/billing');
    expect(link.textContent).toContain('Needs attention');
    fireEvent.click(screen.getByRole('button', { name: 'About Past due' }));
    expect(screen.getByText('Subscriptions whose last charge failed.')).toBeTruthy();
  });

  it('draws a ring for a ratio', () => {
    render(
      <StatCard label="Conversion" value="25%" icon={UsersIcon} ring={{ value: 1, max: 4 }} />,
    );
    expect(screen.getByRole('img', { name: 'Conversion: 25%' })).toBeTruthy();
  });
});
