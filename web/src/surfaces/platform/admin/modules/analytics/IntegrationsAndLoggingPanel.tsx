import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { platformAuthRequest, platformFetchStatus } from '@linearbits/shared/api/client';
import {
  ActivityIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  DownloadIcon,
  PlusIcon,
  RefreshCwIcon,
  Trash2Icon,
} from 'lucide-react';
import {
  patchAnalyticsProviderConfig,
  type AnalyticsProviderKey,
} from '@/lib/analytics/runtimeConfig';
import { getTelemetrySnapshot, subscribeTelemetryLog } from '@/lib/analytics/telemetryLog';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { downloadAuditedCsv } from '@admin/lib/exportAudit';
import { cn } from '@linearbits/shared/ui/cn';
import { btnCls, inputCls, primaryBtnCls } from '@admin/shell/forms/adminFormUi';
import { useToast } from '@admin/shell/ToastProvider';
import { useAdminModulePermission } from '@admin/shell/useAdminPermission';
import { TelemetryLogsCard, type TelemetryLogRow } from './TelemetryLogsCard';

type ProviderConfig = {
  provider: string;
  display_name: string;
  enabled: boolean;
  public_identifier: string;
  sample_rate: number;
  consent_required: boolean;
  debug_mode: boolean;
  notes: string;
  updated_at: string;
};

type AlertRule = {
  id: string;
  rule_key: string;
  title: string;
  metric_key: string;
  comparator: 'lt' | 'lte' | 'gt' | 'gte';
  threshold: number;
  window_hours: number;
  enabled: boolean;
  severity: 'info' | 'warn' | 'critical';
  current_value: number;
  triggered: boolean;
};

type IntegrationsPayload = {
  providers: ProviderConfig[];
  alert_rules: AlertRule[];
  recent_logs: TelemetryLogRow[];
  summary: {
    total_logs_24h: number;
    failure_logs_24h: number;
    denied_logs_24h: number;
  };
};

export function IntegrationsAndLoggingPanel() {
  const runtime = useAppRuntime();
  const { toast } = useToast();
  const canManage = useAdminModulePermission('analytics', 'manage');
  const subscribeTelemetry = useCallback(
    (listener: () => void) => subscribeTelemetryLog(listener, runtime),
    [runtime],
  );
  const getTelemetry = useCallback(() => getTelemetrySnapshot(runtime), [runtime]);
  const clientTelemetry = useSyncExternalStore(subscribeTelemetry, getTelemetry, getTelemetry);
  const [data, setData] = useState<IntegrationsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [savingProvider, setSavingProvider] = useState('');
  const [exporting, setExporting] = useState(false);

  const [newRuleKey, setNewRuleKey] = useState('');
  const [newRuleTitle, setNewRuleTitle] = useState('');
  const [newMetricKey, setNewMetricKey] = useState('run_quota_exhausted_count');
  const [newComparator, setNewComparator] = useState<'gt' | 'lt'>('gt');
  const [newThreshold, setNewThreshold] = useState('100');

  const [logCategory, setLogCategory] = useState('all');
  const [logOutcome, setLogOutcome] = useState('all');
  const [logQuery, setLogQuery] = useState('');
  const [debouncedLogQuery, setDebouncedLogQuery] = useState('');
  const [logLimit, setLogLimit] = useState(50);
  const [addingRule, setAddingRule] = useState(false);
  const [removingRuleId, setRemovingRuleId] = useState<string | null>(null);
  const loadSeqRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const trimmed = logQuery.trim();
    if (!trimmed) {
      setDebouncedLogQuery('');
      return;
    }
    const timer = window.setTimeout(() => setDebouncedLogQuery(trimmed), 200);
    return () => window.clearTimeout(timer);
  }, [logQuery]);

  const load = useCallback(async () => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    const params = new URLSearchParams();
    if (logCategory !== 'all') params.set('category', logCategory);
    if (logOutcome !== 'all') params.set('outcome', logOutcome);
    if (debouncedLogQuery) params.set('q', debouncedLogQuery);
    if (logLimit !== 50) params.set('limit', String(logLimit));
    const qs = params.toString();
    const path = qs
      ? `/api/admin/analytics/integrations?${qs}`
      : '/api/admin/analytics/integrations';
    const res = await platformFetchStatus<IntegrationsPayload>(path);
    if (!mountedRef.current || seq !== loadSeqRef.current) return;
    setLoading(false);
    if (!res.ok) {
      setError(res.error || 'Could not load integrations status.');
      return;
    }
    setError('');
    setData(res.data);
  }, [logCategory, logOutcome, debouncedLogQuery, logLimit]);

  useEffect(() => {
    void load();
  }, [load]);

  const toggleProvider = async (p: ProviderConfig, patch: Partial<ProviderConfig>) => {
    setSavingProvider(p.provider);
    try {
      const res = await platformAuthRequest<ProviderConfig>(
        `/api/admin/analytics/integrations/${encodeURIComponent(p.provider)}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            enabled: patch.enabled ?? p.enabled,
            public_identifier: patch.public_identifier ?? p.public_identifier,
            sample_rate: patch.sample_rate ?? p.sample_rate,
            consent_required: patch.consent_required ?? p.consent_required,
            debug_mode: patch.debug_mode ?? p.debug_mode,
            notes: patch.notes ?? p.notes,
          }),
        },
      );
      if (!res?.ok) {
        toast(res?.error || 'Could not update provider.', 'bad');
        return;
      }
      if (res.data) {
        patchAnalyticsProviderConfig(p.provider as AnalyticsProviderKey, res.data, runtime);
      }
      toast(`${p.display_name} updated.`, 'good');
      void load();
    } finally {
      setSavingProvider('');
    }
  };

  const addAlertRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (addingRule) return;
    const thresholdNum = Number(newThreshold);
    if (!newRuleKey.trim() || !newRuleTitle.trim() || !Number.isFinite(thresholdNum)) {
      toast('Enter a valid key, title, and numeric threshold.', 'bad');
      return;
    }
    setAddingRule(true);
    try {
      const res = await platformAuthRequest<AlertRule>('/api/admin/analytics/alert-rules', {
        method: 'POST',
        body: JSON.stringify({
          rule_key: newRuleKey.trim(),
          title: newRuleTitle.trim(),
          metric_key: newMetricKey.trim(),
          comparator: newComparator,
          threshold: thresholdNum,
          window_hours: 24,
          severity: 'warn',
          enabled: true,
        }),
      });
      if (!mountedRef.current) return;
      if (!res.ok) {
        toast(res.error || 'Could not create alert rule.', 'bad');
        return;
      }
      toast('Telemetry alert rule saved.', 'good');
      setNewRuleKey('');
      setNewRuleTitle('');
      void load();
    } finally {
      if (mountedRef.current) setAddingRule(false);
    }
  };

  const removeAlertRule = async (id: string) => {
    if (removingRuleId === id) return;
    setRemovingRuleId(id);
    try {
      const res = await platformAuthRequest<unknown>(
        `/api/admin/analytics/alert-rules/${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      if (!mountedRef.current) return;
      if (!res.ok) {
        toast(res.error || 'Could not delete rule.', 'bad');
        return;
      }
      toast('Alert rule removed.', 'good');
      void load();
    } finally {
      if (mountedRef.current) setRemovingRuleId((cur) => (cur === id ? null : cur));
    }
  };

  return (
    <div className="space-y-5" data-testid="analytics-integrations-panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-ink">
            GA4, GTM, PostHog &amp; Structured Telemetry
          </h3>
          <p className="text-xs text-ink3">
            Zero-PII integration controls, Consent Mode v2 diagnostics, funnel alerts, and backend
            logs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            tabIndex={exporting || !data?.recent_logs?.length ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={exporting || !data?.recent_logs?.length}
            onClick={() => {
              if (!data?.recent_logs) return;
              setExporting(true);
              void downloadAuditedCsv(
                'analytics_telemetry',
                'telemetry-logs.csv',
                ['ID', 'Time', 'Category', 'Event', 'Outcome', 'Plan', 'Feature', 'Meter'],
                data.recent_logs.map((r) => [
                  r.id,
                  r.created_at,
                  r.category,
                  r.event_name,
                  r.outcome,
                  r.plan_id,
                  r.feature_key,
                  r.meter_key,
                ]),
              )
                .then(() => toast('Telemetry logs exported.', 'good'))
                .catch((err) => toast(err instanceof Error ? err.message : 'Export failed.', 'bad'))
                .finally(() => setExporting(false));
            }}
          >
            <DownloadIcon className="h-3.5 w-3.5" /> Export Logs CSV
          </button>
          <button
            tabIndex={loading ? -1 : 0}
            type="button"
            className={btnCls}
            disabled={loading}
            onClick={() => void load()}
          >
            <RefreshCwIcon className={cn('h-3.5 w-3.5', loading && 'animate-spin')} /> Refresh
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="text-xs text-bad">
          {error}
        </p>
      ) : null}

      {(() => {
        const triggeredRules = (data?.alert_rules ?? []).filter((r) => r.enabled && r.triggered);
        if (triggeredRules.length === 0) return null;
        return (
          <div
            role="status"
            data-testid="triggered-alerts-banner"
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warn/40 bg-warn/10 px-3.5 py-2.5 text-xs text-ink"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertTriangleIcon className="h-4 w-4 text-warn shrink-0" />
              {triggeredRules.length} telemetry alert{triggeredRules.length === 1 ? '' : 's'}{' '}
              triggered: {triggeredRules.map((r) => r.title).join(' · ')}
            </span>
          </div>
        );
      })()}

      {/* Configured Analytics Integrations */}
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {(data?.providers ?? []).map((p) => (
          <div key={p.provider} className="rounded-xl border border-edge bg-panel p-3.5 space-y-2">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-ink">{p.display_name}</p>
                <p className="font-mono text-[11px] text-ink3">
                  {p.public_identifier || p.provider}
                </p>
              </div>
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                  p.enabled ? 'border-good/40 bg-good/10 text-good' : 'border-edge text-ink3',
                )}
              >
                {p.enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
            <p className="text-[11px] text-ink3">{p.notes}</p>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-ink2">
              {canManage ? (
                <label className="inline-flex items-center gap-1">
                  <span>Sample:</span>
                  <select
                    aria-label={`Sample rate for ${p.provider}`}
                    disabled={savingProvider === p.provider}
                    value={String(p.sample_rate)}
                    onChange={(e) =>
                      void toggleProvider(p, { sample_rate: Number(e.target.value) })
                    }
                    className={cn(inputCls, 'w-auto px-1.5 py-0.5 text-[11px]')}
                  >
                    <option value="1">100%</option>
                    <option value="0.5">50%</option>
                    <option value="0.25">25%</option>
                    <option value="0.1">10%</option>
                    <option value="0">0%</option>
                  </select>
                </label>
              ) : (
                <span>Sample: {Math.round(p.sample_rate * 100)}%</span>
              )}
              <span>{p.consent_required ? 'Consent Mode v2' : 'Server-side'}</span>
              {canManage ? (
                <div className="flex items-center gap-1.5">
                  <button
                    tabIndex={savingProvider === p.provider ? -1 : 0}
                    type="button"
                    disabled={savingProvider === p.provider}
                    onClick={() => void toggleProvider(p, { debug_mode: !p.debug_mode })}
                    className={btnCls}
                  >
                    {p.debug_mode ? 'Debug: ON' : 'Debug: OFF'}
                  </button>
                  <button
                    tabIndex={savingProvider === p.provider ? -1 : 0}
                    type="button"
                    disabled={savingProvider === p.provider}
                    onClick={() => void toggleProvider(p, { enabled: !p.enabled })}
                    className={btnCls}
                  >
                    {p.enabled ? 'Disable' : 'Enable'}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        ))}
      </div>

      {/* Live Browser Ring Buffer (Consent Mode v2 Diagnostics) */}
      <div className="rounded-xl border border-edge bg-panel p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-ink flex items-center gap-1.5">
              <ActivityIcon className="h-3.5 w-3.5 text-accent" />
              Live Client Telemetry &amp; Consent Mode v2 Inspector
            </h4>
            <p className="text-[11px] text-ink3">
              Consent: <strong>{clientTelemetry.consentState}</strong> · GTM dataLayer:{' '}
              <strong>{clientTelemetry.gtmPresent ? 'Ready' : 'Not loaded on host'}</strong> · Sent:{' '}
              {clientTelemetry.counts.sent} · Dropped (no consent):{' '}
              {clientTelemetry.counts.droppedNoConsent}
            </p>
          </div>
        </div>
        {clientTelemetry.entries.length === 0 ? (
          <p className="text-[11px] text-ink3">
            No client events observed in this browser session yet.
          </p>
        ) : (
          <ul className="max-h-48 space-y-1 overflow-y-auto text-[11px]">
            {clientTelemetry.entries.slice(0, 20).map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded border border-edge/70 bg-panel2/50 px-2.5 py-1"
              >
                <span className="font-mono text-ink">
                  {entry.event}{' '}
                  <span className="text-ink3">
                    ({entry.status}
                    {entry.sinks.ga4Ecommerce ? ' · ga4_ecommerce' : ''})
                  </span>
                </span>
                <span className="text-ink3">{entry.ts.slice(11, 19)} UTC</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Funnel & Telemetry Alert Rules */}
      <div className="rounded-xl border border-edge bg-panel p-4 space-y-3">
        <h4 className="text-xs font-semibold text-ink">Automated Funnel &amp; Ingestion Alerts</h4>
        <div className="space-y-1.5">
          {(data?.alert_rules ?? []).map((rule) => (
            <div
              key={rule.id}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-edge bg-panel2/40 px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2">
                {rule.triggered ? (
                  <AlertTriangleIcon className="h-4 w-4 text-warn shrink-0" />
                ) : (
                  <CheckCircle2Icon className="h-4 w-4 text-good shrink-0" />
                )}
                <div>
                  <p className="font-medium text-ink">
                    {rule.title}{' '}
                    <span className="font-mono text-[10px] text-ink3">({rule.rule_key})</span>
                  </p>
                  <p className="text-[11px] text-ink3">
                    {rule.metric_key} {rule.comparator} {rule.threshold} (window {rule.window_hours}
                    h) · Current: <strong>{rule.current_value.toFixed(2)}</strong>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10px] font-semibold',
                    rule.triggered ? 'bg-warn/15 text-warn' : 'bg-good/15 text-good',
                  )}
                >
                  {rule.triggered ? 'Triggered' : 'Healthy'}
                </span>
                {canManage ? (
                  <button
                    tabIndex={removingRuleId === rule.id ? -1 : 0}
                    type="button"
                    aria-label={`Delete alert ${rule.rule_key}`}
                    disabled={removingRuleId === rule.id}
                    onClick={() => void removeAlertRule(rule.id)}
                    className="rounded p-1 text-ink3 hover:text-bad disabled:opacity-50"
                  >
                    <Trash2Icon className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        {canManage ? (
          <form
            onSubmit={(e) => void addAlertRule(e)}
            className="flex flex-wrap items-end gap-2 pt-2 border-t border-edge"
          >
            <label className="text-[11px] text-ink3">
              Rule key
              <input
                className={cn(inputCls, 'mt-0.5 block w-36 text-xs')}
                placeholder="checkout_alert"
                value={newRuleKey}
                onChange={(e) => setNewRuleKey(e.target.value)}
              />
            </label>
            <label className="text-[11px] text-ink3 flex-1 min-w-[10rem]">
              Title
              <input
                className={cn(inputCls, 'mt-0.5 block w-full text-xs')}
                placeholder="Checkout drops"
                value={newRuleTitle}
                onChange={(e) => setNewRuleTitle(e.target.value)}
              />
            </label>
            <label className="text-[11px] text-ink3">
              Metric
              <input
                className={cn(inputCls, 'mt-0.5 block w-44 text-xs')}
                value={newMetricKey}
                onChange={(e) => setNewMetricKey(e.target.value)}
              />
            </label>
            <select
              aria-label="Comparison"
              className={cn(inputCls, 'w-auto text-xs')}
              value={newComparator}
              onChange={(e) => setNewComparator(e.target.value as 'gt' | 'lt')}
            >
              <option value="gt">&gt;</option>
              <option value="lt">&lt;</option>
            </select>
            <input
              type="number"
              step="any"
              aria-label="Threshold"
              className={cn(inputCls, 'w-20 text-xs')}
              value={newThreshold}
              onChange={(e) => setNewThreshold(e.target.value)}
            />
            <button
              tabIndex={addingRule ? -1 : 0}
              type="submit"
              disabled={addingRule}
              className={primaryBtnCls}
            >
              <PlusIcon className="h-3.5 w-3.5" /> {addingRule ? 'Adding…' : 'Add rule'}
            </button>
          </form>
        ) : null}
      </div>

      {/* Backend Structured Telemetry Log */}
      <TelemetryLogsCard
        recentLogs={data?.recent_logs}
        summary={data?.summary}
        logCategory={logCategory}
        onLogCategoryChange={setLogCategory}
        logOutcome={logOutcome}
        onLogOutcomeChange={setLogOutcome}
        logQuery={logQuery}
        onLogQueryChange={setLogQuery}
        logLimit={logLimit}
        onLogLimitChange={setLogLimit}
      />
    </div>
  );
}
