import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { BarChart3Icon, RefreshCwIcon } from 'lucide-react';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { cn } from '@linearbits/shared/ui/cn';
import { AdminTabs } from '@admin/shell/AdminTabs';
import { btnCls, ErrorRetry, inputCls, LoadingLine } from '@admin/shell/forms/adminFormUi';
import { InfoButton } from '@admin/shell/InfoPopover';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { ANALYTICS_TABS, type AnalyticsTab } from './analyticsTabs';
import { FeedbackDigestSettings } from './FeedbackDigestSettings';
import { IntegrationsAndLoggingPanel } from './IntegrationsAndLoggingPanel';
import { MonetizationFunnelPanel } from './MonetizationFunnelPanel';
import { ProductUpdateComposer } from './ProductUpdateComposer';
import { fetchEngagementReport, type EngagementPeriod } from './engagementApi';
import {
  CodingPanel,
  OverviewPanel,
  PlansPanel,
  RoomsPanel,
  SessionPanel,
  UsersPanel,
} from './AnalyticsCorePanels';
import {
  ContentPanel,
  FeaturesPanel,
  JourneysPanel,
  SchedulingPanel,
} from './AnalyticsActivityPanels';
import { CloudsPanel, EmailPanel, FeedbackPanel, ReportWindow } from './AnalyticsReportPanels';

type Tab = AnalyticsTab;

function periodOf(value: string | null): EngagementPeriod {
  return value === 'daily' || value === 'monthly' || value === 'custom' ? value : 'weekly';
}

function tabOf(value: string | null): Tab {
  return ANALYTICS_TABS.some((tab) => tab.id === value) ? (value as Tab) : 'overview';
}

export function AnalyticsWorkbench() {
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.toString();
  const period = periodOf(searchParams.get('period'));
  const tab = tabOf(searchParams.get('tab'));
  const filterQuery = useMemo(() => {
    const next = new URLSearchParams(query);
    next.delete('tab');
    next.delete('theme');
    next.delete('feature');
    return next.toString();
  }, [query]);
  const [draft, setDraft] = useState({
    from: searchParams.get('from') ?? '',
    to: searchParams.get('to') ?? '',
    problem: searchParams.get('problem') ?? '',
    pattern: searchParams.get('pattern') ?? '',
    plan: searchParams.get('plan') ?? '',
  });
  const [reload, setReload] = useState(0);
  // Derived during render, not in an effect: once Feedback has been opened its
  // composer stays mounted for the life of the workbench.
  const [feedbackSeen, setFeedbackSeen] = useState(tab === 'feedback');
  if (tab === 'feedback' && !feedbackSeen) setFeedbackSeen(true);

  useEffect(() => {
    const params = new URLSearchParams(filterQuery);
    setDraft({
      from: params.get('from') ?? '',
      to: params.get('to') ?? '',
      problem: params.get('problem') ?? '',
      pattern: params.get('pattern') ?? '',
      plan: params.get('plan') ?? '',
    });
  }, [filterQuery]);

  const reportQuery = useAccountQuery(
    accountQuery(
      ['admin', 'analytics', 'engagement', filterQuery, reload],
      async (signal) => {
        let result;
        try {
          result = await fetchEngagementReport(new URLSearchParams(filterQuery), signal);
        } catch (err) {
          if (signal.aborted) throw err;
          throw new Error('Analytics could not be loaded.');
        }
        if (!result.ok) throw new Error(result.error);
        return result.data;
      },
      { staleTime: 0 },
    ),
  );
  const report = reportQuery.isFetching ? null : (reportQuery.data ?? null);
  const error = reportQuery.error
    ? reportQuery.error.message || 'Analytics could not be loaded.'
    : '';
  const loading = reportQuery.isFetching;

  const update = (changes: Record<string, string>) =>
    setSearchParams(
      (current) => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value);
          else next.delete(key);
        }
        return next;
      },
      { replace: true },
    );

  const changePeriod = (next: EngagementPeriod) => {
    if (next === 'custom') {
      const today = new Date().toISOString().slice(0, 10);
      const lastWeek = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
      update({ period: next, from: draft.from || lastWeek, to: draft.to || today });
      return;
    }
    update({ period: next, from: '', to: '' });
  };
  const pick = (key: 'problem' | 'pattern' | 'plan', value: string, nextTab: Tab) =>
    update({ [key]: value, tab: nextTab });

  return (
    <div
      className="admin-workbench-shell flex h-full min-h-0 flex-col bg-bg"
      data-admin-workbench="analytics"
    >
      <ModuleHeader
        icon={BarChart3Icon}
        title="Product Analytics"
        subtitle="Learning behavior and feature adoption"
        accent="#38bdf8"
        tabs={
          <AdminTabs
            id="analytics"
            label="Analytics views"
            tabs={ANALYTICS_TABS}
            value={tab}
            onValueChange={(value) => update({ tab: value === 'overview' ? '' : value })}
          />
        }
        actions={
          <>
            <select
              aria-label="Reporting period"
              value={period}
              onChange={(event) => changePeriod(event.target.value as EngagementPeriod)}
              className={cn(inputCls, 'w-auto')}
            >
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="custom">Custom</option>
            </select>
            <button
              tabIndex={loading ? -1 : 0}
              type="button"
              className={btnCls}
              disabled={loading}
              onClick={() => setReload((n) => n + 1)}
            >
              <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} />
              Refresh
            </button>
          </>
        }
      />
      <div className="min-h-0 flex-1 overflow-auto p-4 md:p-6">
        <form
          className="mb-5 flex flex-wrap items-end gap-3 rounded-xl border border-edge bg-panel p-3"
          onSubmit={(event) => {
            event.preventDefault();
            update({ ...draft, period });
          }}
        >
          {period === 'custom' && (
            <>
              <label className="text-[11px] font-semibold text-ink3">
                From
                <input
                  type="date"
                  required
                  value={draft.from}
                  onChange={(event) => setDraft((old) => ({ ...old, from: event.target.value }))}
                  className={cn(inputCls, 'mt-1 block w-auto')}
                />
              </label>
              <label className="text-[11px] font-semibold text-ink3">
                Through
                <input
                  type="date"
                  required
                  value={draft.to}
                  onChange={(event) => setDraft((old) => ({ ...old, to: event.target.value }))}
                  className={cn(inputCls, 'mt-1 block w-auto')}
                />
              </label>
            </>
          )}
          {(['problem', 'pattern', 'plan'] as const).map((key) => (
            <label key={key} className="text-[11px] font-semibold capitalize text-ink3">
              {key}
              <input
                value={draft[key]}
                onChange={(event) => setDraft((old) => ({ ...old, [key]: event.target.value }))}
                placeholder={key + ' ID'}
                className={cn(inputCls, 'mt-1 block w-36')}
              />
            </label>
          ))}
          <button tabIndex={0} type="submit" className={btnCls}>
            Apply filters
          </button>
          {(draft.problem || draft.pattern || draft.plan) && (
            <button
              tabIndex={0}
              type="button"
              className={btnCls}
              onClick={() => {
                // Typed-but-unapplied ids leave the URL unchanged, so the
                // URL→draft sync never fires; clear the draft directly too.
                setDraft((old) => ({ ...old, problem: '', pattern: '', plan: '' }));
                update({ problem: '', pattern: '', plan: '' });
              }}
            >
              Clear content filters
            </button>
          )}
          <InfoButton
            label="About the report filters"
            align="end"
            className="ms-auto"
            info={{
              title: 'Report filters',
              summary:
                'Daily, weekly and monthly windows end now; a custom window can span up to 90 days.',
              points: [
                'Problem, pattern and plan ids narrow the content rows that carry them.',
                'Clicking an id in a table or a word in a cloud sets the same filter.',
              ],
              note: 'Account totals, active users, DAU/WAU/MAU and cohorts stay global; feedback uses matching target ids or tags.',
            }}
          />
        </form>
        {loading && <LoadingLine>Loading analytics…</LoadingLine>}
        {error && (
          <ErrorRetry layout="banner" message={error} onRetry={() => setReload((n) => n + 1)} />
        )}
        <div role="tabpanel" id={'analytics-panel-' + tab} aria-labelledby={'analytics-tab-' + tab}>
          {report && (
            <div>
              <ReportWindow report={report} />
              {tab === 'overview' && <OverviewPanel report={report} />}
              {tab === 'users' && <UsersPanel report={report} />}
              {tab === 'coding' && (
                <CodingPanel report={report} pickProblem={(id) => pick('problem', id, 'coding')} />
              )}
              {tab === 'rooms' && (
                <RoomsPanel report={report} pickRoom={(id) => pick('problem', id, 'rooms')} />
              )}
              {tab === 'plans' && (
                <PlansPanel report={report} pickPlan={(id) => pick('plan', id, 'plans')} />
              )}
              {tab === 'features' && (
                <FeaturesPanel
                  report={report}
                  selectedFeature={searchParams.get('feature') ?? ''}
                  selectFeature={(name) => update({ feature: name })}
                  clearFeature={() => update({ feature: '' })}
                />
              )}
              {tab === 'content' && (
                <ContentPanel
                  report={report}
                  pickPattern={(id) => pick('pattern', id, 'content')}
                />
              )}
              {tab === 'collaboration' && (
                <SessionPanel
                  title="Collaborative study boards"
                  metrics={report.collaboration}
                  note="Session and approved participant records are server-backed. Ending a session records closure; it does not verify that a study task was completed."
                />
              )}
              {tab === 'interviews' && (
                <SessionPanel
                  title="Interview sessions"
                  metrics={report.interviews}
                  note="Session and approved participant records are server-backed. Ending a session records closure; it does not verify that an interview was completed."
                />
              )}
              {tab === 'scheduling' && <SchedulingPanel report={report} />}
              {tab === 'journeys' && <JourneysPanel report={report} />}
              {tab === 'feedback' && (
                <FeedbackPanel
                  report={report}
                  selectedTheme={searchParams.get('theme') ?? ''}
                  clearTheme={() => update({ theme: '' })}
                />
              )}
              {tab === 'clouds' && (
                <CloudsPanel
                  report={report}
                  pick={(key, value) => pick(key, value, 'coding')}
                  openTag={(tag) => update({ tab: 'feedback', theme: tag })}
                  openFeature={(name) => update({ tab: 'features', feature: name })}
                />
              )}
              {tab === 'email' && <EmailPanel report={report} />}
              {tab === 'monetization' && <MonetizationFunnelPanel report={report} />}
            </div>
          )}
          {tab === 'integrations' && <IntegrationsAndLoggingPanel />}
          {/* Outside the report: a refresh or filter change clears the report, and
              unmounting with it dropped an unsent campaign draft and its retry id.
              Mounted on the first Feedback visit and then only hidden, so another
              tab does not throw the draft away either. */}
          {feedbackSeen && (
            <div hidden={tab !== 'feedback'} className={cn('space-y-5', report && 'mt-5')}>
              <FeedbackDigestSettings reload={reload} />
              <ProductUpdateComposer reload={reload} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
