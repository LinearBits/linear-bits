/**
 * Metric node — a metrics-tree card (input → KPI → north star) that doubles as
 * an interview evidence tree (evidence and score inputs → rubric criterion →
 * hire signal). The static card shows the value, its rollup, three period
 * columns with deltas and goal progress; double-click opens a compact form.
 * Settings live in `note.meta` (see `ideaMetricNode.ts`).
 */
import { useState } from 'react';
import {
  ArrowDownRightIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  EraserIcon,
  GaugeIcon,
} from 'lucide-react';
import { IDEA_META_VALUE_LIMIT, type IdeaNoteMetaPatch } from './ideaBoardDocument';
import {
  METRIC_AGGS,
  METRIC_AGG_LABEL,
  METRIC_CADENCES,
  METRIC_CADENCE_LABEL,
  METRIC_HISTORY_LIMIT,
  METRIC_TIERS,
  METRIC_TIER_LABEL,
  appendMetricHistory,
  deltaTone,
  formatMetricDelta,
  formatMetricNumber,
  formatMetricValue,
  goalLine,
  goalProgress,
  lastMetricRollup,
  metricConfig,
  metricTierPatch,
  metricPeriods,
  metricSummary,
  rollupLine,
  sparklinePoints,
  splitMetricUnit,
  type MetricAgg,
  type MetricCadence,
  type MetricConfig,
  type MetricTier,
} from './ideaMetricNode';
import type { IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { SettingsRow, SettingsSelect, SettingsSwitch, SettingsText } from './IdeaSettingsControls';
import { buildMetricActions as metricActions } from './ideaMetricActions';
import { MetricEditor, numberDraft, parseDraftNumber, useMetric } from './IdeaMetricEditor';
import './idea-node-metric.css';

const METRIC_SIZE = { width: 288, height: 204 };
/** Decorative sparkline glyph for cards without two readings yet. */
const GLYPH = [2, 3.4, 2.6, 4.2, 3.6, 5];

const TIER_CHIP: Record<MetricTier, string> = {
  input: 'idea-node__chip idea-metric__tier idea-metric__tier--input',
  kpi: 'idea-node__chip idea-metric__tier',
  'north-star': 'idea-node__chip idea-metric__tier idea-node__chip--warn',
  criterion: 'idea-node__chip idea-metric__tier idea-node__chip--good',
};
const TIER_TITLE: Record<MetricTier, string> = {
  input: 'Input metric — feeds a KPI',
  kpi: 'KPI — rolls up its inputs',
  'north-star': 'North star — the top of the tree',
  criterion: 'Rubric criterion — scored from evidence',
};
const TREND_ICON = {
  up: ArrowUpRightIcon,
  down: ArrowDownRightIcon,
  flat: ArrowRightIcon,
} as const;

function Sparkline({
  values,
  width,
  height,
  className,
  tone,
}: {
  values: readonly number[];
  width: number;
  height: number;
  className: string;
  tone?: string | undefined;
}) {
  const points = sparklinePoints(values, width, height);
  if (!points) return null;
  return (
    <svg
      className={className}
      data-tone={tone}
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      aria-hidden
    >
      <polyline points={points} />
    </svg>
  );
}

function MetricValue({
  value,
  config,
  compact,
}: {
  value: number | null;
  config: MetricConfig;
  compact?: boolean;
}) {
  const { prefix, suffix } = splitMetricUnit(config.unit);
  return (
    <strong className="idea-metric__value">
      {prefix}
      {formatMetricNumber(value, compact)}
      {value !== null && suffix ? <small className="idea-metric__unit">{suffix}</small> : null}
      {value !== null && config.scale ? (
        <small className="idea-metric__unit">/ {formatMetricNumber(config.scale)}</small>
      ) : null}
    </strong>
  );
}

function MetricBody(props: IdeaNodeBodyProps) {
  const { note, board, env, editing, setEditing, far } = props;
  const { config, rollup } = useMetric(note, board);
  if (editing && board.canEdit) return <MetricEditor {...props} />;

  const logCurrentReading = () => {
    if (!board.canEdit) return;
    if (rollup.value === null) {
      setEditing(true);
      return;
    }
    const history = appendMetricHistory(config.history, rollup.value);
    if (history.length > IDEA_META_VALUE_LIMIT) {
      env.notify('This metric has too many readings to log another — clear some first');
      return;
    }
    board.checkpoint();
    board.setNoteMeta(note.id, { history });
    const count = history.split(',').length;
    env.notify(
      `Logged ${formatMetricValue(rollup.value, config)} · ${count} ${count === 1 ? 'reading' : 'readings'}`,
    );
  };

  if (far) {
    return (
      <div className="idea-metric idea-metric--far" data-tier={config.tier}>
        <MetricValue value={rollup.value} config={config} compact />
      </div>
    );
  }

  const periods = metricPeriods(config.history, config.cadence);
  const source = rollupLine(rollup, config);
  const progress = goalProgress(rollup.value, config.goal, config.invert);
  const first = config.history[0];
  const last = config.history.at(-1);
  const overall =
    first !== undefined && last !== undefined && config.history.length > 1
      ? deltaTone(first === 0 ? last : (last - first) / Math.abs(first), config.invert).tone
      : undefined;

  return (
    <div
      className="idea-metric"
      data-tier={config.tier}
      data-testid={`idea-metric-card-${note.id}`}
    >
      <p className="idea-metric__agg">
        <Sparkline
          className="idea-metric__glyph"
          values={config.history.length > 1 ? config.history : GLYPH}
          width={18}
          height={10}
        />
        <span>
          Metric ({METRIC_TIER_LABEL[config.tier]}) · {METRIC_AGG_LABEL[config.agg]}
        </span>
      </p>
      <div className="idea-metric__headline">
        <MetricValue value={rollup.value} config={config} />
        <Sparkline
          className="idea-metric__spark"
          values={config.history}
          width={64}
          height={22}
          tone={overall}
        />
      </div>
      {source ? <p className="idea-metric__source">{source}</p> : null}
      {config.history.length ? (
        <dl className="idea-metric__periods">
          {periods.map((period) => {
            const { trend, tone } = deltaTone(period.delta, config.invert);
            const Arrow = TREND_ICON[trend];
            return (
              <div key={period.label} className="idea-metric__period">
                <dt>{period.label}</dt>
                <dd className="idea-metric__period-value">{formatMetricNumber(period.value)}</dd>
                <dd className="idea-metric__delta" data-tone={tone}>
                  {formatMetricDelta(period.delta)}
                  {period.delta !== null ? <Arrow size={10} strokeWidth={2.4} aria-hidden /> : null}
                </dd>
              </div>
            );
          })}
        </dl>
      ) : board.canEdit ? (
        <div className="idea-metric__empty-row">
          <p className="idea-metric__empty">No readings yet</p>
          <button
            tabIndex={0}
            type="button"
            className="idea-metric__empty-btn nodrag"
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => {
              event.stopPropagation();
              logCurrentReading();
            }}
          >
            {rollup.value !== null ? 'Log reading' : 'Set value'}
          </button>
        </div>
      ) : (
        <p className="idea-metric__empty">No readings yet.</p>
      )}
      {config.goal !== null ? (
        <div className="idea-metric__goal">
          <p>{goalLine(config, rollup.value)}</p>
          <div
            className="idea-metric__bar"
            role="progressbar"
            aria-label="Goal progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(1, progress ?? 0) * 100)}
            data-done={(progress ?? 0) >= 1 || undefined}
          >
            <span style={{ width: `${Math.min(1, progress ?? 0) * 100}%` }} />
          </div>
        </div>
      ) : null}
    </div>
  );
}

function MetricBadge({ note }: IdeaNodeBodyProps) {
  const { tier } = metricConfig(note);
  return (
    <span className={TIER_CHIP[tier]} title={TIER_TITLE[tier]}>
      {METRIC_TIER_LABEL[tier]}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------

const TIER_OPTIONS = METRIC_TIERS.map((tier) => ({ value: tier, label: METRIC_TIER_LABEL[tier] }));
const AGG_OPTIONS = METRIC_AGGS.map((agg) => ({ value: agg, label: METRIC_AGG_LABEL[agg] }));
const CADENCE_OPTIONS = METRIC_CADENCES.map((cadence) => ({
  value: cadence,
  label: METRIC_CADENCE_LABEL[cadence],
}));

/**
 * A number setting that may be empty (no goal, no scale): '' clears it, text
 * that is not a number is refused with a note and the field snaps back.
 */
function OptionalNumber({
  label,
  value,
  disabled,
  placeholder,
  positive,
  onCommit,
  onInvalid,
}: {
  label: string;
  value: number | null;
  disabled: boolean;
  placeholder: string;
  /** Only values above zero (a rubric scale). */
  positive?: boolean;
  onCommit: (value: number | null) => void;
  onInvalid: (message: string) => void;
}) {
  const [resets, setResets] = useState(0);
  return (
    <SettingsText
      key={resets}
      label={label}
      value={numberDraft(value)}
      disabled={disabled}
      maxLength={24}
      placeholder={placeholder}
      onCommit={(raw) => {
        const parsed = parseDraftNumber(raw);
        if (parsed === undefined || (positive && parsed !== null && parsed <= 0)) {
          onInvalid(positive ? `${label} must be a number above 0` : `${label} must be a number`);
          setResets((count) => count + 1);
          return;
        }
        if (parsed !== value) onCommit(parsed);
      }}
    />
  );
}

/** Every setting of a metric card (the inline form's fields, as one undo step each). */
function MetricSettings({ note, board, env }: IdeaNodeBodyProps) {
  const config = metricConfig(note);
  const disabled = !board.canEdit;
  const write = (patch: IdeaNoteMetaPatch) => {
    board.checkpoint();
    board.setNoteMeta(note.id, patch);
  };
  const text = (key: 'unit' | 'goalLabel', raw: string) =>
    write({ [key]: raw.trim() ? raw.trim() : null });
  return (
    <>
      <SettingsRow label="Tier" hint="Where the card sits in the tree">
        <SettingsSelect<MetricTier>
          label="Tier"
          value={config.tier}
          options={TIER_OPTIONS}
          disabled={disabled}
          onChange={(tier) => write(metricTierPatch(note.meta, tier))}
        />
      </SettingsRow>
      <SettingsRow label="Rollup" hint="How linked inputs make the value">
        <SettingsSelect<MetricAgg>
          label="Aggregation"
          value={config.agg}
          options={AGG_OPTIONS}
          disabled={disabled}
          onChange={(agg) => write({ agg })}
        />
      </SettingsRow>
      <SettingsRow
        label={config.agg === 'manual' ? 'Value' : 'Fallback value'}
        hint={config.agg === 'manual' ? undefined : 'Used while no input has a value'}
      >
        <OptionalNumber
          label="Value"
          value={config.value}
          disabled={disabled}
          placeholder="None"
          onCommit={(value) => write({ value })}
          onInvalid={env.notify}
        />
      </SettingsRow>
      <SettingsRow label="Unit" hint="users, $, %, ms…">
        <SettingsText
          label="Unit"
          value={config.unit}
          disabled={disabled}
          maxLength={12}
          placeholder="None"
          onCommit={(raw) => text('unit', raw)}
        />
      </SettingsRow>
      <SettingsRow label="Scale" hint="Rubric scale, e.g. 4 for 1–4">
        <OptionalNumber
          label="Scale"
          value={typeof note.meta.scale === 'number' ? note.meta.scale : null}
          disabled={disabled}
          placeholder={config.agg === 'score' ? String(config.scale) : 'None'}
          positive
          onCommit={(scale) => write({ scale })}
          onInvalid={env.notify}
        />
      </SettingsRow>
      <SettingsRow label="Goal">
        <OptionalNumber
          label="Goal"
          value={config.goal}
          disabled={disabled}
          placeholder="None"
          onCommit={(goal) => write({ goal })}
          onInvalid={env.notify}
        />
      </SettingsRow>
      <SettingsRow label="Goal label">
        <SettingsText
          label="Goal label"
          value={config.goalLabel}
          disabled={disabled}
          maxLength={32}
          placeholder="for 2026"
          onCommit={(raw) => text('goalLabel', raw)}
        />
      </SettingsRow>
      <SettingsRow label="Periods" hint="The three columns under the value">
        <SettingsSelect<MetricCadence>
          label="Periods"
          value={config.cadence}
          options={CADENCE_OPTIONS}
          disabled={disabled}
          onChange={(cadence) => write({ cadence })}
        />
      </SettingsRow>
      <SettingsRow label="Lower is better" hint="Latency, time to hire…">
        <SettingsSwitch
          label="Lower is better"
          checked={config.invert}
          disabled={disabled}
          onChange={(invert) => write({ invert: invert || null })}
        />
      </SettingsRow>
      <SettingsRow label="Readings" hint={`Keeps the last ${METRIC_HISTORY_LIMIT}`}>
        <button
          tabIndex={0}
          type="button"
          className="idea-settings__btn"
          disabled={disabled || config.history.length === 0}
          onClick={() => write({ history: null })}
        >
          <EraserIcon size={12} aria-hidden />
          Clear {config.history.length || ''}
        </button>
      </SettingsRow>
    </>
  );
}

export const METRIC_NODE: IdeaNodeKindModule = {
  kind: 'metric',
  label: 'Metric',
  icon: GaugeIcon,
  size: METRIC_SIZE,
  minSize: { width: 200, height: 120 },
  Body: MetricBody,
  Badge: MetricBadge,
  Settings: MetricSettings,
  actions: metricActions,
  edit: 'inline',
  summary: (note, runtime) => metricSummary(note, lastMetricRollup(note, runtime)),
};
