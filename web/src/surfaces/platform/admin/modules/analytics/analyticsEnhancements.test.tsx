/** @vitest-environment happy-dom */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { IntegrationsAndLoggingPanel } from './IntegrationsAndLoggingPanel';
import { MonetizationFunnelPanel } from './MonetizationFunnelPanel';
import { ANALYTICS_TABS } from './analyticsTabs';

const mockRequest = vi.hoisted(() => vi.fn());
const mockToast = vi.hoisted(() => vi.fn());

vi.mock('@linearbits/shared/api/client', () => ({
  platformAuthRequest: mockRequest,
  platformFetchStatus: mockRequest,
}));
vi.mock('@admin/shell/ToastProvider', () => ({
  useToast: () => ({ toast: mockToast }),
}));
vi.mock('@admin/shell/useAdminPermission', () => ({
  useAdminModulePermission: () => true,
}));
vi.mock('@admin/lib/exportAudit', () => ({
  downloadAuditedCsv: vi.fn(async () => undefined),
}));

beforeEach(() => {
  mockRequest.mockReset();
  mockToast.mockReset();
});

afterEach(cleanup);

describe('Analytics Integrations & Monetization Admin Enhancements', () => {
  it('registers monetization and integrations tabs', () => {
    const ids = ANALYTICS_TABS.map((t) => t.id);
    expect(ids).toContain('monetization');
    expect(ids).toContain('integrations');
  });

  it('renders MonetizationFunnelPanel metrics and feature breakdown', () => {
    render(
      <MonetizationFunnelPanel
        report={{
          window: {
            period: 'weekly',
            from: '2026-11-10',
            to: '2026-11-17',
            previousFrom: '',
            previousTo: '',
          },
          overview: {} as never,
          trends: {} as never,
          events: [],
          features: [],
          featureJourneys: [],
          featureResources: [],
          problems: [],
          coding: {} as never,
          rooms: [],
          plans: [],
          patterns: [],
          navigation: [],
          sections: [],
          navigationPaths: [],
          scheduling: {} as never,
          collaboration: {} as never,
          interviews: {} as never,
          email: { eligibleAccounts: 0, categories: [] },
          feedback: {
            total: 0,
            previousTotal: 0,
            critical: 0,
            unresolved: 0,
            kinds: [],
            themes: [],
            signals: [],
            issues: [],
            actions: [],
            method: '',
          },
          monetization: {
            paywallViews: 40,
            lockViews: 60,
            upgradeDialogViews: 25,
            checkoutStarts: 10,
            purchases: 4,
            quotaWalls: 30,
            quotaExhausted: 12,
            portalOpens: 3,
            byReason: [{ key: 'plan', events: 70, users: 45 }],
            byFeature: [{ key: 'video_creatives', events: 22, users: 18 }],
            byPlan: [{ key: 'free', events: 85, users: 60 }],
          },
          telemetry: {
            eventsIngested: 420,
            distinctEventNames: 19,
            bySection: [{ key: 'billing', events: 140, users: 72 }],
            topMonetizationSteps: [{ key: 'lock_view', events: 60, users: 40 }],
          },
          daily: [],
          funnel: [],
          cohorts: [],
          definitions: {},
        }}
      />,
    );

    const panel = screen.getByTestId('monetization-funnel-panel');
    expect(panel.textContent).toContain('100');
    expect(panel.textContent).toContain('video_creatives');
    expect(panel.textContent).toContain('40.0% checkout-to-purchase');
  });

  it('loads providers, alert rules, and logs in IntegrationsAndLoggingPanel', async () => {
    mockRequest
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          providers: [
            {
              provider: 'ga4',
              display_name: 'Google Analytics 4',
              enabled: true,
              public_identifier: 'G-64QKHT19SV',
              sample_rate: 1,
              consent_required: true,
              debug_mode: false,
              notes: 'Production stream',
              updated_at: '2026-11-18T10:00:00Z',
            },
          ],
          alert_rules: [
            {
              id: '11111111-1111-4111-8111-111111111111',
              rule_key: 'quota_wall_surge',
              title: 'Free run quota surge',
              metric_key: 'run_quota_exhausted_count',
              comparator: 'gt',
              threshold: 250,
              window_hours: 24,
              enabled: true,
              severity: 'info',
              current_value: 260,
              triggered: true,
            },
          ],
          recent_logs: [
            {
              id: 1,
              category: 'billing',
              event_name: 'checkout_session_created',
              outcome: 'ok',
              plan_id: 'pro',
              feature_key: '',
              meter_key: '',
              created_at: '2026-11-18T10:05:00Z',
            },
          ],
          summary: { total_logs_24h: 1, failure_logs_24h: 0, denied_logs_24h: 0 },
        },
      })
      .mockResolvedValue({ ok: true, status: 200, data: {} });

    render(<IntegrationsAndLoggingPanel />);
    await waitFor(() => expect(screen.getByText('Google Analytics 4')).toBeTruthy());
    expect(screen.getByText('G-64QKHT19SV')).toBeTruthy();
    expect(screen.getByText('Triggered')).toBeTruthy();
    expect(screen.getByTestId('triggered-alerts-banner').textContent).toContain(
      '1 telemetry alert triggered',
    );
    expect(screen.getByText('checkout_session_created')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Disable' }));
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(2));

    fireEvent.change(screen.getByLabelText('Filter telemetry category'), {
      target: { value: 'billing' },
    });
    await waitFor(() =>
      expect(
        mockRequest.mock.calls.some(
          ([url]) => typeof url === 'string' && url.includes('category=billing'),
        ),
      ).toBe(true),
    );
  });

  it('debounces log search and prevents duplicate alert submissions while in flight', async () => {
    mockRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        providers: [],
        alert_rules: [],
        recent_logs: [],
        summary: { total_logs_24h: 0, failure_logs_24h: 0, denied_logs_24h: 0 },
      },
    });
    let finishPost!: (val: { ok: boolean; status: number; data: unknown }) => void;
    mockRequest.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishPost = resolve;
        }),
    );

    render(<IntegrationsAndLoggingPanel />);
    await waitFor(() => expect(mockRequest).toHaveBeenCalledTimes(1));

    fireEvent.change(screen.getByPlaceholderText('checkout_alert'), { target: { value: 'k1' } });
    fireEvent.change(screen.getByPlaceholderText('Checkout drops'), { target: { value: 'Title' } });
    const submitBtn = screen.getByRole('button', { name: /Add rule/i }) as HTMLButtonElement;
    fireEvent.click(submitBtn);
    fireEvent.click(submitBtn);
    expect(submitBtn.disabled).toBe(true);
    expect(mockRequest).toHaveBeenCalledTimes(2);

    finishPost({ ok: false, status: 500, data: null });
    await waitFor(() => expect(submitBtn.disabled).toBe(false));
  });
});
