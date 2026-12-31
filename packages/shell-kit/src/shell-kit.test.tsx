/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import {
  AppHeaderProvider,
  FeatureGate,
  JobsAdminHostProvider,
  RuntimeProvider,
  SiteConfigContext,
  ToastProvider,
  createAppRuntime,
  createModuleStateStore,
  productModeForPathname,
  publishAccountSession,
  resetAccountSessionForTests,
  useJobsAdminHost,
  useToast,
} from './index';

describe('@linearbits/shell-kit', () => {
  it('isolates account session epochs and cloud module state endpoints', async () => {
    resetAccountSessionForTests();
    publishAccountSession({ id: 'user-1', anonymous: false });

    const calls: string[] = [];
    const store = createModuleStateStore('erp.sales', {
      fetchImpl: async (url) => {
        calls.push(String(url));
        return new Response(JSON.stringify({ value: { filter: 'open' } }), { status: 200 });
      },
    });
    expect(store.available).toBe(true);
    const val = await store.readCloud<{ filter: string }>('prefs');
    expect(val).toEqual({ filter: 'open' });
    expect(calls[0]).toContain('/api/extension-storage/erp.sales/prefs');

    resetAccountSessionForTests();
  });

  it('derives product modes cleanly for learn, jobs, and erp', () => {
    expect(productModeForPathname('/erp/invoices')).toBe('erp');
    expect(productModeForPathname('/jobs/search')).toBe('jobs');
    expect(productModeForPathname('/r/abc123def456')).toBe('jobs');
    expect(productModeForPathname('/learn/map')).toBe('learn');
  });

  it('gates features via SiteConfigContext and renders ToastProvider', () => {
    function Demo() {
      const toast = useToast();
      return (
        <button type="button" onClick={() => toast.push('Saved', 'good')}>
          Save
        </button>
      );
    }

    render(
      <RuntimeProvider runtime={createAppRuntime()}>
        <SiteConfigContext.Provider
          value={{
            config: { featureFlags: { erp: true, jobs: false } },
            loading: false,
            settled: true,
            error: null,
            fromRemote: true,
            configTrusted: true,
            refresh: async () => {},
          }}
        >
          <AppHeaderProvider>
            <ToastProvider>
              <FeatureGate flags={['erp']} fallback={<span>erp-off</span>}>
                <span>erp-on</span>
              </FeatureGate>
              <FeatureGate flags={['jobs']} fallback={<span>jobs-off</span>}>
                <span>jobs-on</span>
              </FeatureGate>
              <Demo />
            </ToastProvider>
          </AppHeaderProvider>
        </SiteConfigContext.Provider>
      </RuntimeProvider>,
    );

    expect(screen.getByText('erp-on')).toBeTruthy();
    expect(screen.getByText('jobs-off')).toBeTruthy();
    fireEvent.click(screen.getByText('Save'));
    expect(screen.getByTestId('toast-item').textContent).toContain('Saved');
  });

  it('provides JobsAdminHost cleanly without web host imports', () => {
    const spy = vi.fn();
    function Consumer() {
      const host = useJobsAdminHost();
      return (
        <button type="button" onClick={() => host.useToast().toast('ok', 'good')}>
          CheckHost
        </button>
      );
    }
    const stub = {
      useToast: () => ({ toast: spy }),
    } as unknown as Parameters<typeof JobsAdminHostProvider>[0]['host'];

    render(
      <JobsAdminHostProvider host={stub}>
        <Consumer />
      </JobsAdminHostProvider>,
    );
    fireEvent.click(screen.getByText('CheckHost'));
    expect(spy).toHaveBeenCalledWith('ok', 'good');
  });
});
