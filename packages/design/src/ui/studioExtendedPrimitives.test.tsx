// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlertError, formatAlertErrorDiagnostics } from './AlertError';
import { AuditDiffViewer, computeSimpleLineDiff } from './AuditDiffViewer';
import { BannerStack, BannerStackCard, BannerStackProvider, useBannerStack } from './BannerStack';
import { LiveButton } from './LiveButton';
import { NoPermission } from './NoPermission';
import { NoSearchResults } from './NoSearchResults';
import { SkipToContent } from './SkipToContent';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

function BannerSeeder() {
  const { addBanner, dismissBanner } = useBannerStack();
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={() =>
        addBanner({
          id: 'notice-1',
          priority: 5,
          content: (
            <BannerStackCard
              title="System notice"
              description="Maintenance tonight"
              onDismiss={() => dismissBanner('notice-1')}
            />
          ),
        })
      }
    >
      Push notice
    </button>
  );
}

describe('promoted studio primitives', () => {
  it('LiveButton polls onRefresh at interval when live', async () => {
    vi.useFakeTimers();
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    render(
      <LiveButton
        live
        onToggle={() => undefined}
        onRefresh={onRefresh}
        refreshOnStart={false}
        intervalMs={2000}
      />,
    );
    expect(onRefresh).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2100);
    expect(onRefresh).toHaveBeenCalledTimes(1);
  });

  it('SkipToContent targets main landmark', () => {
    render(<SkipToContent href="#main" />);
    expect(screen.getByRole('link', { name: 'Skip to content' }).getAttribute('href')).toBe(
      '#main',
    );
  });

  it('NoPermission surfaces action and permission key', () => {
    render(<NoPermission resourceText="export ledger" permission="ledger:export" isFullPage />);
    expect(screen.getByRole('alert').textContent).toContain('ledger:export');
  });

  it('NoSearchResults echoes query and resets filter', () => {
    const onReset = vi.fn();
    render(<NoSearchResults searchString="SKU-42" onResetFilter={onReset} />);
    expect(screen.getByRole('status').textContent).toContain('SKU-42');
    fireEvent.click(screen.getByRole('button', { name: 'Reset filter' }));
    expect(onReset).toHaveBeenCalledOnce();
  });

  it('AlertError normalizes 503 and builds diagnostics', () => {
    expect(formatAlertErrorDiagnostics({ message: 'boom', requestId: 'r1' })).toContain('r1');
    render(<AlertError subject="Load failed" error="HTTP 503 unavailable" requestId="r1" />);
    expect(screen.getByRole('alert').textContent).toContain('503 Service Temporarily Unavailable');
  });

  it('BannerStack adds and dismisses notices', () => {
    render(
      <BannerStackProvider>
        <BannerSeeder />
        <BannerStack />
      </BannerStackProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Push notice' }));
    expect(screen.getByText('System notice')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));
    expect(screen.queryByText('System notice')).toBeNull();
  });

  it('AuditDiffViewer compares fields and raw lines', () => {
    expect(computeSimpleLineDiff('a', 'b')).toEqual([
      { kind: 'removed', text: 'a' },
      { kind: 'added', text: 'b' },
    ]);
    render(<AuditDiffViewer fields={[{ path: 'rate', before: 5, after: 10 }]} />);
    expect(screen.getByText('rate')).toBeTruthy();
    expect(screen.getByText('5')).toBeTruthy();
    expect(screen.getByText('10')).toBeTruthy();
  });
});
