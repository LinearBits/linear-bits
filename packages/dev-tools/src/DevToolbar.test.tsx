// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DevToolbar } from './DevToolbar';

afterEach(cleanup);

describe('DevToolbar', () => {
  it('renders nothing when disabled (production tree-shake contract)', () => {
    const { container } = render(<DevToolbar enabled={false} appSuite="learn" />);
    expect(container.firstChild).toBeNull();
  });

  it('opens, filters telemetry events, and toggles flag overrides', () => {
    const onToggleFlag = vi.fn();
    render(
      <DevToolbar
        enabled
        appSuite="erp"
        scopeLabel="tenant:acme"
        telemetryEntries={[
          { id: 1, ts: '2026-12-18T00:00:00Z', event: 'invoice_created', status: 'sent' },
          {
            id: 2,
            ts: '2026-12-18T00:00:01Z',
            event: 'report_exported',
            status: 'dropped_no_consent',
          },
        ]}
        flagKeys={['erp_v2']}
        flagOverrides={{}}
        onToggleFlag={onToggleFlag}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Open LinearBits DevToolbar' }));
    fireEvent.change(screen.getByLabelText('Filter telemetry events'), {
      target: { value: 'invoice' },
    });
    expect(screen.getByText('invoice_created')).toBeTruthy();
    expect(screen.queryByText('report_exported')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Flags/ }));
    fireEvent.click(screen.getByRole('button', { name: 'erp_v2: default' }));
    expect(onToggleFlag).toHaveBeenCalledWith('erp_v2', true);
    expect(screen.getByRole('button', { name: /Flags/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('says when there is nothing to show and returns focus after Escape', () => {
    render(<DevToolbar enabled appSuite="learn" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open LinearBits DevToolbar' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Close' }));
    expect(screen.getByText('No events sent yet.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Flags/ }));
    expect(screen.getByText('This app has no flags to override.')).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Open LinearBits DevToolbar' }),
    );
  });
});
