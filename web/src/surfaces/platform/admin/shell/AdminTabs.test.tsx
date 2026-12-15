/**
 * @vitest-environment happy-dom
 */
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminTabs } from './AdminTabs';

const tabs = [
  { id: 'accounts', label: 'Accounts', badge: 12 },
  { id: 'disabled', label: 'Disabled', disabled: true },
  { id: 'security', label: 'Security' },
  { id: 'credentials', label: 'Credential trust' },
] as const;

type TabId = (typeof tabs)[number]['id'];

function TabsHarness({ onChange }: { onChange?: (value: TabId) => void }) {
  const [value, setValue] = useState<TabId>('accounts');

  return (
    <>
      <AdminTabs
        id="users"
        label="User management views"
        tabs={tabs}
        value={value}
        onValueChange={(next) => {
          setValue(next);
          onChange?.(next);
        }}
      />
      {tabs.map((tab) => (
        <section
          key={tab.id}
          id={`users-panel-${tab.id}`}
          role="tabpanel"
          aria-labelledby={`users-tab-${tab.id}`}
          hidden={value !== tab.id}
        >
          {tab.label} panel
        </section>
      ))}
    </>
  );
}

describe('AdminTabs', () => {
  afterEach(() => cleanup());

  it('connects the selected tab to its controlled panel', () => {
    render(<TabsHarness />);

    const tablist = screen.getByRole('tablist', { name: 'User management views' });
    const accounts = screen.getByRole('tab', { name: /Accounts/ });
    const security = screen.getByRole('tab', { name: 'Security' });

    expect(tablist.contains(accounts)).toBe(true);
    expect(accounts.id).toBe('users-tab-accounts');
    expect(accounts.getAttribute('aria-controls')).toBe('users-panel-accounts');
    expect(accounts.getAttribute('aria-selected')).toBe('true');
    expect(accounts.tabIndex).toBe(0);
    expect(security.getAttribute('aria-selected')).toBe('false');
    // Only the selected tab's panel is in the document, so only it is controlled.
    expect(security.getAttribute('aria-controls')).toBeNull();
    expect(security.tabIndex).toBe(-1);
    expect(screen.getByRole('tabpanel').id).toBe('users-panel-accounts');
  });

  it('changes the controlled selection when a tab is clicked', () => {
    const onChange = vi.fn();
    render(<TabsHarness onChange={onChange} />);

    const credentials = screen.getByRole('tab', { name: 'Credential trust' });
    fireEvent.click(credentials);

    expect(onChange).toHaveBeenCalledWith('credentials');
    expect(credentials.getAttribute('aria-selected')).toBe('true');
    expect(credentials.tabIndex).toBe(0);
    expect(screen.getByRole('tabpanel').id).toBe('users-panel-credentials');
  });

  it('moves selection and focus with Arrow, Home, and End keys', async () => {
    render(<TabsHarness />);

    const accounts = screen.getByRole('tab', { name: /Accounts/ });
    const security = screen.getByRole('tab', { name: 'Security' });
    const credentials = screen.getByRole('tab', { name: 'Credential trust' });

    accounts.focus();
    fireEvent.keyDown(accounts, { key: 'ArrowRight' });
    await waitFor(() => expect(document.activeElement).toBe(security));
    expect(security.getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(security, { key: 'ArrowDown' });
    await waitFor(() => expect(document.activeElement).toBe(credentials));

    fireEvent.keyDown(credentials, { key: 'ArrowRight' });
    await waitFor(() => expect(document.activeElement).toBe(accounts));

    fireEvent.keyDown(accounts, { key: 'ArrowLeft' });
    await waitFor(() => expect(document.activeElement).toBe(credentials));

    fireEvent.keyDown(credentials, { key: 'ArrowUp' });
    await waitFor(() => expect(document.activeElement).toBe(security));

    fireEvent.keyDown(security, { key: 'Home' });
    await waitFor(() => expect(document.activeElement).toBe(accounts));

    fireEvent.keyDown(accounts, { key: 'End' });
    await waitFor(() => expect(document.activeElement).toBe(credentials));
    expect(credentials.getAttribute('aria-selected')).toBe('true');
  });

  it('keeps an enabled tab reachable when controlled state points at a disabled tab', async () => {
    const onChange = vi.fn();
    render(
      <AdminTabs
        id="users"
        label="User management views"
        tabs={tabs}
        value="disabled"
        onValueChange={onChange}
      />,
    );

    const accounts = screen.getByRole('tab', { name: /Accounts/ });
    const security = screen.getByRole('tab', { name: 'Security' });
    expect(accounts.tabIndex).toBe(0);
    accounts.focus();
    fireEvent.keyDown(accounts, { key: 'ArrowRight' });

    await waitFor(() => expect(document.activeElement).toBe(security));
    expect(onChange).toHaveBeenCalledWith('security');
  });
});
