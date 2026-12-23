import React, { useMemo, useState } from 'react';
import { CalculatorIcon, PinIcon } from 'lucide-react';
import { useTransientValue } from '@/hooks/useTransientValue';
import type { SystemNodeNoteTag } from '@/lib/session/systemDesignElement';
import { DraftNumberInput } from './DraftNumberInput';

export interface CapacityEstimatorInput {
  dauMillions: number;
  requestsPerUserDay: number;
  readWriteRatio: number;
  payloadKb: number;
  cacheHitPct: number;
  targetSla: '99.9%' | '99.95%' | '99.99%';
}

export interface CapacityEstimateResult {
  avgQps: number;
  peakQps: number;
  readQps: number;
  writeQps: number;
  originReadQps: number;
  dailyStorageGb: number;
  fiveYearStorageTb: number;
  egressMbps: number;
  cacheRamGb: number;
  suggestedReplicas: number;
  latencyBudgetMs: string;
}

function formatEstimateRate(qps: number): string {
  if (qps >= 1_000_000) return `${(qps / 1_000_000).toFixed(2)}M/s`;
  if (qps >= 1_000) return `${(qps / 1_000).toFixed(1)}K/s`;
  return `${Math.max(1, Math.round(qps))}/s`;
}

export function computeCapacityEstimate(input: CapacityEstimatorInput): CapacityEstimateResult {
  const dau = Math.max(0.01, input.dauMillions) * 1_000_000;
  const reqs = Math.max(1, input.requestsPerUserDay);
  const rwRatio = Math.max(1, input.readWriteRatio);
  const payloadKb = Math.max(0.25, input.payloadKb);
  const cacheHit = Math.min(99, Math.max(0, input.cacheHitPct)) / 100;

  const totalDailyReqs = dau * reqs;
  const avgQps = totalDailyReqs / 86_400;
  const peakQps = avgQps * 3;
  const writeQps = avgQps / (rwRatio + 1);
  const readQps = avgQps - writeQps;
  const originReadQps = readQps * (1 - cacheHit);

  // Storage counts writes only + 2x replication/index overhead.
  const dailyStorageGb = (writeQps * 86_400 * payloadKb * 2) / (1024 * 1024);
  const fiveYearStorageTb = (dailyStorageGb * 365 * 5) / 1024;
  // Network egress Mbps across all responses: KB * 8 bits -> Kbps -> Mbps (/1000).
  const egressMbps = (avgQps * payloadKb * 8) / 1000;
  // 20% daily hot working set in RAM.
  const cacheRamGb = (readQps * 86_400 * 0.2 * payloadKb) / (1024 * 1024);
  const suggestedReplicas = Math.max(2, Math.ceil(peakQps / 1500));
  const latencyBudgetMs =
    input.targetSla === '99.99%'
      ? 'p99 <15ms'
      : input.targetSla === '99.95%'
        ? 'p99 <30ms'
        : 'p99 <50ms';

  return {
    avgQps,
    peakQps,
    readQps,
    writeQps,
    originReadQps,
    dailyStorageGb,
    fiveYearStorageTb,
    egressMbps,
    cacheRamGb,
    suggestedReplicas,
    latencyBudgetMs,
  };
}

export interface PinnedCapacityCardSpec {
  label: string;
  subLabel: string;
  qps: string;
  latency: string;
  note: string;
  noteTag: SystemNodeNoteTag;
}

export const CapacityEstimatorPanel: React.FC<{
  readOnly?: boolean;
  onPinCapacityCard?: ((card: PinnedCapacityCardSpec) => void) | undefined;
}> = ({ readOnly = false, onPinCapacityCard }) => {
  const [dauMillions, setDauMillions] = useState(5);
  const [requestsPerUserDay, setRequestsPerUserDay] = useState(20);
  const [readWriteRatio, setReadWriteRatio] = useState(10);
  const [payloadKb, setPayloadKb] = useState(4);
  const [cacheHitPct, setCacheHitPct] = useState(80);
  const [targetSla, setTargetSla] = useState<'99.9%' | '99.95%' | '99.99%'>('99.95%');
  const [pinned, showPinned] = useTransientValue(false);

  const est = useMemo(
    () =>
      computeCapacityEstimate({
        dauMillions,
        requestsPerUserDay,
        readWriteRatio,
        payloadKb,
        cacheHitPct,
        targetSla,
      }),
    [dauMillions, requestsPerUserDay, readWriteRatio, payloadKb, cacheHitPct, targetSla],
  );

  const handlePin = () => {
    if (!onPinCapacityCard || readOnly) return;
    onPinCapacityCard({
      label: `Capacity · ${dauMillions}M DAU`,
      subLabel: `${est.suggestedReplicas} pods · ${est.fiveYearStorageTb.toFixed(1)} TB / 5yr`,
      qps: `${formatEstimateRate(est.peakQps)} peak`,
      latency: est.latencyBudgetMs,
      note: [
        `Avg QPS: ${formatEstimateRate(est.avgQps)} | Peak (3x): ${formatEstimateRate(est.peakQps)}`,
        `Writes: ${formatEstimateRate(est.writeQps)} | Origin Reads (${cacheHitPct}% cache hit): ${formatEstimateRate(est.originReadQps)}`,
        `Storage: ${est.dailyStorageGb.toFixed(1)} GB/day -> ${est.fiveYearStorageTb.toFixed(1)} TB (5yr w/ 2x rep)`,
        `Egress: ${est.egressMbps.toFixed(1)} Mbps | Hot Cache RAM: ${est.cacheRamGb.toFixed(1)} GB | Target SLA: ${targetSla}`,
      ].join('\n'),
      noteTag: 'sla',
    });
    showPinned(true, 1800);
  };

  return (
    <div className="idea-sketch__deep-section" data-testid="sketch-capacity-estimator">
      <div
        className="idea-sketch__deep-subhead"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <CalculatorIcon size={13} aria-hidden />
          <span>Back-of-the-Envelope Estimator</span>
        </span>
        {!readOnly && onPinCapacityCard ? (
          <button
            tabIndex={0}
            type="button"
            className="idea-sketch__studio-btn"
            data-testid="sketch-pin-capacity-btn"
            onClick={handlePin}
          >
            <PinIcon size={11} aria-hidden />
            <span>{pinned ? 'Pinned to Board!' : 'Pin Capacity Card to Board'}</span>
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2 text-xs">
        <label className="flex flex-col gap-1">
          <span>DAU (millions)</span>
          <DraftNumberInput
            aria-label="DAU in millions"
            min={0.01}
            step={0.5}
            value={dauMillions}
            clamp={(value) => Math.max(0.01, value)}
            onValue={setDauMillions}
            className="h-7 rounded border border-edge bg-panel px-2 text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>Requests / user / day</span>
          <DraftNumberInput
            aria-label="Requests per user per day"
            min={1}
            step={5}
            value={requestsPerUserDay}
            clamp={(value) => Math.max(1, value)}
            onValue={setRequestsPerUserDay}
            className="h-7 rounded border border-edge bg-panel px-2 text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>Read : Write ratio</span>
          <DraftNumberInput
            aria-label="Read to write ratio"
            min={1}
            step={1}
            value={readWriteRatio}
            clamp={(value) => Math.max(1, value)}
            onValue={setReadWriteRatio}
            className="h-7 rounded border border-edge bg-panel px-2 text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>Avg payload (KB)</span>
          <DraftNumberInput
            aria-label="Average payload size in KB"
            min={0.5}
            step={1}
            value={payloadKb}
            clamp={(value) => Math.max(0.5, value)}
            onValue={setPayloadKb}
            className="h-7 rounded border border-edge bg-panel px-2 text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>Cache hit rate (%)</span>
          <DraftNumberInput
            aria-label="Cache hit rate percentage"
            min={0}
            max={99}
            step={5}
            value={cacheHitPct}
            clamp={(value) => Math.min(99, Math.max(0, value))}
            onValue={setCacheHitPct}
            className="h-7 rounded border border-edge bg-panel px-2 text-ink"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>Target SLA</span>
          <select
            aria-label="Target SLA tier"
            value={targetSla}
            onChange={(e) => setTargetSla(e.target.value as '99.9%' | '99.95%' | '99.99%')}
            className="h-7 rounded border border-edge bg-panel px-2 text-ink"
          >
            <option value="99.9%">99.9% (43.8m/mo)</option>
            <option value="99.95%">99.95% (21.9m/mo)</option>
            <option value="99.99%">99.99% (4.3m/mo)</option>
          </select>
        </label>
      </div>

      <div className="idea-sketch__deep-kpis" data-testid="capacity-estimator-kpis">
        <div className="idea-sketch__deep-kpi">
          <span className="idea-sketch__deep-kpi-label">Avg / Peak QPS</span>
          <span className="idea-sketch__deep-kpi-val">
            {formatEstimateRate(est.avgQps)} / {formatEstimateRate(est.peakQps)}
          </span>
        </div>
        <div className="idea-sketch__deep-kpi">
          <span className="idea-sketch__deep-kpi-label">Origin Reads / Writes</span>
          <span className="idea-sketch__deep-kpi-val">
            {formatEstimateRate(est.originReadQps)} / {formatEstimateRate(est.writeQps)}
          </span>
        </div>
        <div className="idea-sketch__deep-kpi">
          <span className="idea-sketch__deep-kpi-label">5-Year Storage</span>
          <span className="idea-sketch__deep-kpi-val">
            {est.fiveYearStorageTb.toFixed(1)} TB ({est.dailyStorageGb.toFixed(1)} GB/d)
          </span>
        </div>
        <div className="idea-sketch__deep-kpi">
          <span className="idea-sketch__deep-kpi-label">Egress · Hot Cache</span>
          <span className="idea-sketch__deep-kpi-val">
            {est.egressMbps.toFixed(1)} Mbps · {est.cacheRamGb.toFixed(1)} GB RAM
          </span>
        </div>
      </div>

      <div className="idea-sketch__deep-card">
        <div className="idea-sketch__deep-card-head">Sizing Recommendation</div>
        <div className="idea-sketch__deep-result">
          Provision ~{est.suggestedReplicas} stateless pods for peak ({est.latencyBudgetMs}) with{' '}
          {Math.max(1, Math.ceil(est.cacheRamGb / 32))}× 32GB cache shard(s).
        </div>
      </div>
    </div>
  );
};
