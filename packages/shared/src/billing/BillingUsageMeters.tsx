import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchBillingUsage, type BillingUsageResponse } from './api';
import {
  billingAmount,
  billingBorder,
  billingButton,
  billingCard as sectionStyle,
  billingHeading,
} from './billingStyles';
import { downloadCsvFile, formatBillingDate as formatDate } from './billingHistoryDisplay';
import { QuotaBar } from './components';
import { useEntitlementsContext } from './EntitlementsProvider';
import type { EntitlementDef } from './types';

type MeterProps = {
  includeMeter: ((key: string, def?: EntitlementDef) => boolean) | undefined;
  usageSummary: ReactNode;
  surface: 'learn' | 'jobs' | undefined;
};

export function BillingUsageMeters({ includeMeter, usageSummary, surface }: MeterProps) {
  const { accountKey, fullCatalog, me } = useEntitlementsContext();
  const entitlementsByKey = useMemo(() => {
    const map = new Map<string, EntitlementDef>();
    for (const e of fullCatalog?.entitlements ?? []) map.set(e.key, e);
    return map;
  }, [fullCatalog?.entitlements]);

  const meterKeys = useMemo(() => {
    const keys = Object.keys(me?.limits ?? {});
    if (!includeMeter) return keys;
    return keys.filter((key) => includeMeter(key, entitlementsByKey.get(key)));
  }, [me?.limits, includeMeter, entitlementsByKey]);

  const [ledgerChoice, setSelectedLedgerMeter] = useState<string>(
    surface === 'learn' ? 'sandbox_runs' : 'job_applies',
  );
  const selectedLedgerMeter = meterKeys.includes(ledgerChoice) ? ledgerChoice : meterKeys[0];
  const meterLabel = selectedLedgerMeter
    ? (entitlementsByKey.get(selectedLedgerMeter)?.display_name ?? selectedLedgerMeter)
    : '';
  const [ledgerAttempt, setLedgerAttempt] = useState(0);
  const [expandedLedger, setExpandedLedger] = useState<string | null>(null);
  const hasPlan = Boolean(me);
  // Keyed like purchase history: a failed fetch for another account or meter
  // used to leave the previous ledger (and its CSV export) under the new label.
  const usageKey = `${accountKey}\n${selectedLedgerMeter}\n${surface ?? ''}`;
  const [usage, setUsage] = useState<{ key: string; data: BillingUsageResponse | null }>({
    key: '',
    data: null,
  });
  const usageData = usage.key === usageKey ? usage.data : null;
  const [loadingLedger, setLoadingLedger] = useState(false);
  useEffect(() => {
    if (!hasPlan) return;
    const controller = new AbortController();
    setLoadingLedger(true);
    async function loadLedger() {
      let data: BillingUsageResponse | null;
      try {
        data = await fetchBillingUsage(selectedLedgerMeter, surface, controller.signal);
      } catch {
        data = null;
      }
      if (!controller.signal.aborted) {
        setUsage({ key: usageKey, data });
        setLoadingLedger(false);
      }
    }
    void loadLedger();
    return () => controller.abort();
  }, [selectedLedgerMeter, surface, usageKey, ledgerAttempt, hasPlan]);

  const ledgerUnavailable =
    !usageData || (usageData.ledger_meter && usageData.ledger_meter !== selectedLedgerMeter);
  const ledgerRows = ledgerUnavailable ? [] : (usageData?.ledger ?? []);
  const ledgerExpanded = expandedLedger === usageKey;
  return (
    <>
      {usageSummary}

      {meterKeys.length ? (
        <section>
          {usageSummary ? null : (
            <>
              <h3 style={billingHeading}>Usage</h3>
              <div
                style={{
                  display: 'grid',
                  gap: 12,
                  gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 210px),1fr))',
                }}
              >
                {meterKeys.map((key) => {
                  const def = entitlementsByKey.get(key);
                  return (
                    <div key={key} style={sectionStyle}>
                      <QuotaBar meter={key} label={def?.display_name ?? key} />
                    </div>
                  );
                })}
              </div>
            </>
          )}

          <section
            aria-label="Usage ledger"
            data-testid="usage-ledger-explorer"
            style={{ ...sectionStyle, marginTop: usageSummary ? 0 : 12 }}
          >
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <strong style={{ fontSize: 13 }}>Usage ledger history</strong>
              <div
                style={{
                  display: 'flex',
                  gap: 8,
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  minWidth: 0,
                }}
              >
                <select
                  aria-label="Select usage meter ledger"
                  value={selectedLedgerMeter}
                  onChange={(e) => setSelectedLedgerMeter(e.target.value)}
                  style={{ ...billingButton(), minWidth: 0, maxWidth: '100%' }}
                >
                  {meterKeys.map((key) => {
                    const def = entitlementsByKey.get(key);
                    return (
                      <option key={key} value={key}>
                        Ledger: {def?.display_name ?? key}
                      </option>
                    );
                  })}
                </select>
                {ledgerRows.length > 0 ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() =>
                      downloadCsvFile(
                        `usage-ledger-${selectedLedgerMeter}.csv`,
                        ['Created At', 'Reason', 'Delta', 'Period Ref', 'Ref ID'],
                        ledgerRows.map((row) => [
                          row.created_at ?? row.createdAt ?? '',
                          row.reason ?? '',
                          row.delta ?? '',
                          row.period_ref ?? row.periodRef ?? '',
                          row.ref_id ?? row.refId ?? '',
                        ]),
                      )
                    }
                    style={billingButton()}
                  >
                    Export CSV
                  </button>
                ) : null}
              </div>
            </div>
            {loadingLedger ? (
              <p role="status" style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>
                Loading meter ledger…
              </p>
            ) : ledgerUnavailable ? (
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                  borderTop: billingBorder,
                  paddingTop: 12,
                }}
              >
                <p role="status" style={{ margin: 0, fontSize: 13 }}>
                  Usage history is unavailable for {meterLabel}.
                </p>
                <button
                  tabIndex={0}
                  type="button"
                  style={billingButton()}
                  onClick={() => setLedgerAttempt((attempt) => attempt + 1)}
                >
                  Retry ledger
                </button>
              </div>
            ) : ledgerRows.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12, opacity: 0.75 }}>
                No ledger activity recorded yet for {meterLabel}.
              </p>
            ) : (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
                {ledgerRows.slice(0, ledgerExpanded ? undefined : 15).map((row, i) => {
                  const delta = Number(row.delta ?? 0);
                  const created = String(row.created_at ?? row.createdAt ?? '');
                  return (
                    <li
                      key={String(row.id ?? i)}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 8,
                        fontSize: 12,
                        borderBottom: '1px solid rgba(148,163,184,0.16)',
                        paddingBottom: 6,
                      }}
                    >
                      <span>
                        <strong>{String(row.reason ?? 'usage')}</strong>
                        {created ? ` · ${formatDate(created) ?? created}` : ''}
                      </span>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          color: delta > 0 ? 'var(--good,#168c5a)' : 'var(--text-2,inherit)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {delta > 0 ? `+${delta}` : delta}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {!loadingLedger && ledgerRows.length > 15 ? (
              <button
                tabIndex={0}
                type="button"
                style={{ ...billingButton(), marginTop: 10 }}
                aria-expanded={ledgerExpanded}
                onClick={() => setExpandedLedger(ledgerExpanded ? null : usageKey)}
              >
                {ledgerExpanded ? 'Show first 15 entries' : `Show all ${ledgerRows.length} entries`}
              </button>
            ) : null}
          </section>
        </section>
      ) : null}

      {!usageSummary &&
      usageData?.standing_limits &&
      Object.keys(usageData.standing_limits).length > 0 ? (
        <section data-testid="usage-standing-limits">
          <h3 style={billingHeading}>Plan capacities</h3>
          <div
            style={{
              ...sectionStyle,
              display: 'grid',
              gap: 12,
              gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%, 160px),1fr))',
            }}
          >
            {Object.entries(usageData.standing_limits).map(([key, limit]) => (
              <div key={key}>
                <div style={{ fontSize: 12, opacity: 0.75 }}>
                  {entitlementsByKey.get(key)?.display_name ?? key.replace(/_/g, ' ')}
                </div>
                <div style={{ ...billingAmount, marginTop: 2 }}>
                  {limit < 0 ? 'Unlimited' : limit}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
