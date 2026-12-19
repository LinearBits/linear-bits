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
    fireEvent.click(screen.getByRole('button', { name: 'default' }));
    expect(onToggleFlag).toHaveBeenCalledWith('erp_v2', true);
  });
});
