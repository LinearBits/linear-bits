/**
 * Metric node — a metrics-tree card (input → KPI → north star) that doubles as
 * an interview evidence tree (evidence and score inputs → rubric criterion →
 * hire signal). The static card shows the value, its rollup, three period
 * columns with deltas and goal progress; double-click opens a compact form.
 * Settings live in `note.meta` (see `ideaMetricNode.ts`).
 */
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import {
  ArrowDownRightIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  ArrowDownUpIcon,
  ClipboardCheckIcon,
  ClipboardListIcon,
  CopyIcon,
  EraserIcon,
  FileInputIcon,
  GaugeIcon,
  GitMergeIcon,
  HandIcon,
  ListPlusIcon,
  NetworkIcon,
  SlidersHorizontalIcon,
  UserRoundCheckIcon,
} from 'lucide-react';
import { copyTextToClipboard } from '../interviewControls';
import {
  IDEA_META_VALUE_LIMIT,
  type IdeaNote,
  type IdeaNoteMetaPatch,
  type IdeaNotePreset,
} from './ideaBoardDocument';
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
  inputTierFor,
  lastMetricRollup,
  metricInputs,
  metricConfig,
  metricTierPatch,
  metricPeriods,
  metricSummary,
  parentTierFor,
  rollupLine,
  rollupMetric,
  sparklinePoints,
  splitMetricUnit,
  type MetricAgg,
  type MetricCadence,
  type MetricConfig,
  type MetricRollup,
  type MetricTier,
} from './ideaMetricNode';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import type { IdeaNodeAction, IdeaNodeBodyProps, IdeaNodeKindModule } from './ideaNodeTypes';
import { readScorecardDraft } from './scorecardDraft';
import { dockPanelForTool } from './ideaInterviewPanels';
import { readStudioRubric } from '../console/studioStore';
import { SettingsRow, SettingsSelect, SettingsSwitch, SettingsText } from './IdeaSettingsControls';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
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

function useMetric(
  note: IdeaNote,
  board: IdeaBoardApi,
): { config: MetricConfig; rollup: MetricRollup } {
  const config = useMemo(() => metricConfig(note), [note]);
  const rollup = useMemo(
    () => rollupMetric(note.id, metricInputs(note, board.notes), board.links),
    [note, board.notes, board.links],
  );
  return { config, rollup };
}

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

function numberDraft(value: number | null): string {
  return value === null ? '' : String(value);
}

/** '' clears the key; a partial number ("-", "1e") writes nothing yet. */
function parseDraftNumber(raw: string): number | null | undefined {
  if (!raw.trim()) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function MetricEditor({ note, board, setEditing }: IdeaNodeBodyProps) {
  const { config, rollup } = useMetric(note, board);
  // Seeded once on mount; later remote edits don't yank the caret.
  const [draft, setDraft] = useState(() => ({
    value: numberDraft(config.value),
    unit: config.unit,
    goal: numberDraft(config.goal),
    goalLabel: config.goalLabel,
    scale: numberDraft(typeof note.meta.scale === 'number' ? note.meta.scale : null),
  }));
  const firstRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    firstRef.current?.focus();
    firstRef.current?.select();
  }, []);

  const finish = (target: HTMLElement) => {
    setEditing(false);
    focusCard(target);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const field = event.target as HTMLElement;
    if (
      event.key === 'Escape' ||
      (event.key === 'Enter' && (event.metaKey || event.ctrlKey || field.tagName === 'INPUT'))
    ) {
      event.preventDefault();
      finish(field);
    }
  };
  // A press on a label or a gap would move focus to the card and close the form.
  const keepFocus = (event: MouseEvent<HTMLDivElement>) => {
    if (!(event.target as Element).closest('input, select, textarea, button'))
      event.preventDefault();
  };
  const onBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (blurLeavesCard(event)) setEditing(false);
  };
  const setNumber = (key: 'value' | 'goal' | 'scale', field: HTMLInputElement) => {
    const raw = field.value;
    setDraft((current) => ({ ...current, [key]: raw }));
    // A number field reports '' for a half-typed "-" or "1e": that must not clear the key.
    if (field.validity?.badInput) return;
    const parsed = parseDraftNumber(raw);
    if (parsed === undefined) return;
    board.setNoteMeta(note.id, {
      [key]: key === 'scale' && parsed !== null && parsed <= 0 ? null : parsed,
    });
  };
  const setText = (key: 'unit' | 'goalLabel', raw: string) => {
    setDraft((current) => ({ ...current, [key]: raw }));
    board.setNoteMeta(note.id, { [key]: raw.trim() ? raw : null });
  };
  const rolled = rollup.source === 'rollup' || rollup.source === 'count';

  return (
    <div
      className="idea-metric idea-metric--editing nodrag"
      onKeyDown={onKeyDown}
      onBlur={onBlur}
      onMouseDown={keepFocus}
    >
      <div className="idea-metric__form">
        <label className="idea-metric__field">
          <span>{rolled ? 'Fallback' : 'Value'}</span>
          <input
            ref={firstRef}
            type="number"
            inputMode="decimal"
            aria-label="Value"
            placeholder={rolled ? formatMetricNumber(rollup.value) : '0'}
            value={draft.value}
            onChange={(event) => setNumber('value', event.target)}
          />
        </label>
        <label className="idea-metric__field">
          <span>Unit</span>
          <input
            maxLength={12}
            aria-label="Unit"
            placeholder="users, $, %"
            value={draft.unit}
            onChange={(event) => setText('unit', event.target.value)}
          />
        </label>
        <label className="idea-metric__field">
          <span>Goal</span>
          <input
            type="number"
            inputMode="decimal"
            aria-label="Goal"
            placeholder="None"
            value={draft.goal}
            onChange={(event) => setNumber('goal', event.target)}
          />
        </label>
        <label className="idea-metric__field">
          <span>Goal label</span>
          <input
            maxLength={32}
            aria-label="Goal label"
            placeholder="for 2026"
            value={draft.goalLabel}
            onChange={(event) => setText('goalLabel', event.target.value)}
          />
        </label>
        <label className="idea-metric__field">
          <span>Tier</span>
          <select
            aria-label="Tier"
            value={config.tier}
            onChange={(event) => {
              const tier = METRIC_TIERS.find((value) => value === event.target.value);
              if (tier) board.setNoteMeta(note.id, metricTierPatch(note.meta, tier));
            }}
          >
            {METRIC_TIERS.map((tier) => (
              <option key={tier} value={tier}>
                {METRIC_TIER_LABEL[tier]}
              </option>
            ))}
          </select>
        </label>
        <label className="idea-metric__field">
          <span>Rollup</span>
          <select
            aria-label="Aggregation"
            value={config.agg}
            onChange={(event) =>
              board.setNoteMeta(note.id, { agg: event.target.value as MetricAgg })
            }
          >
            {METRIC_AGGS.map((agg) => (
              <option key={agg} value={agg}>
                {METRIC_AGG_LABEL[agg]}
              </option>
            ))}
          </select>
        </label>
        <label className="idea-metric__field">
          <span>Scale</span>
          <input
            type="number"
            inputMode="numeric"
            min={1}
            aria-label="Scale"
            placeholder={config.agg === 'score' ? String(config.scale) : 'None'}
            value={draft.scale}
            onChange={(event) => setNumber('scale', event.target)}
          />
        </label>
        <label className="idea-metric__field">
          <span>Periods</span>
          <select
            aria-label="Periods"
            value={config.cadence}
            onChange={(event) =>
              board.setNoteMeta(note.id, { cadence: event.target.value as MetricCadence })
            }
          >
            {METRIC_CADENCES.map((cadence) => (
              <option key={cadence} value={cadence}>
                {METRIC_CADENCE_LABEL[cadence]}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="idea-metric__check">
        <input
          type="checkbox"
          checked={config.invert}
          onChange={(event) => board.setNoteMeta(note.id, { invert: event.target.checked || null })}
        />
        Lower is better
      </label>
      <small className="idea-metric__hint">
        {rolled ? 'Inputs set the value · ' : ''}Esc or ⏎ to finish
      </small>
    </div>
  );
}

function MetricBody(props: IdeaNodeBodyProps) {
  const { note, board, editing, far } = props;
  const { config, rollup } = useMetric(note, board);
  if (editing && board.canEdit) return <MetricEditor {...props} />;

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
      ) : (
        <p className="idea-metric__empty">
          {board.canEdit ? 'No readings yet · Log reading to track the trend' : 'No readings yet.'}
        </p>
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

/** An input or evidence card on the left that points into this one (weight 1, "supports"). */
function addFeeder(
  { note, board, env }: IdeaNodeBodyProps,
  preset: IdeaNotePreset,
  label: string,
): string | undefined {
  if (!board.canEdit) return undefined;
  return env.addLinked(
    note.id,
    { color: note.color, ...preset },
    { side: 'left', label, direction: 'into', style: { weight: 1, relation: 'supports' } },
  );
}

function metricActions(props: IdeaNodeBodyProps): IdeaNodeAction[] {
  const { note, board, env, setEditing } = props;
  const canEdit = board.canEdit;
  const config = metricConfig(note);
  const rollup = rollupMetric(note.id, metricInputs(note, board.notes), board.links);
  const title =
    note.title || (config.tier === 'criterion' ? 'Untitled criterion' : 'Untitled metric');
  const criterion = config.tier === 'criterion';
  const scored = criterion || config.agg === 'score';
  const childTier = inputTierFor(config.tier);
  const parentTier = parentTierFor(config.tier);
  const summary = () => `${title}: ${metricSummary(note, rollup)}`;

  const actions: IdeaNodeAction[] = [
    {
      id: 'edit',
      label: criterion ? 'Edit criterion' : 'Edit metric',
      icon: SlidersHorizontalIcon,
      group: 'edit',
      primary: true,
      shortcut: 'Enter',
      disabled: !canEdit,
      run: () => setEditing(true),
    },
    {
      id: 'log',
      label: 'Log reading',
      icon: ListPlusIcon,
      group: 'edit',
      primary: !criterion,
      disabled: !canEdit || rollup.value === null,
      run: () => {
        if (rollup.value === null) return;
        const history = appendMetricHistory(config.history, rollup.value);
        // The list is capped, but a refused write must never pass silently.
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
      },
    },
    {
      id: 'add-input',
      label: scored ? 'Add score input' : 'Add input metric',
      icon: NetworkIcon,
      group: 'create',
      primary: !criterion,
      disabled: !canEdit,
      run: () => {
        const meta: Record<string, string | number> = {
          tier: childTier,
          agg: childTier === 'kpi' ? 'sum' : 'manual',
        };
        if (scored) meta.scale = config.scale ?? 4;
        else if (config.unit && config.agg !== 'count') meta.unit = config.unit;
        addFeeder(
          props,
          { kind: 'metric', title: scored ? 'Score input' : 'Input metric', meta },
          'input',
        );
      },
    },
    {
      id: 'add-evidence',
      label: 'Add evidence',
      icon: FileInputIcon,
      group: 'create',
      primary: criterion,
      disabled: !canEdit,
      run: () => {
        addFeeder(
          props,
          { kind: 'idea', title: 'Evidence', tags: ['evidence'], color: 'mint' },
          'evidence',
        );
      },
    },
    ...(parentTier === null
      ? []
      : [
          {
            id: 'roll-up',
            label:
              parentTier === 'kpi'
                ? 'Roll up into a KPI'
                : criterion
                  ? 'Roll up into a hire signal'
                  : 'Roll up into the north star',
            icon: GitMergeIcon,
            group: 'create' as const,
            disabled: !canEdit,
            run: () => {
              const meta: Record<string, string | number> = {
                tier: parentTier,
                agg: scored ? 'score' : 'sum',
              };
              if (scored) meta.scale = config.scale ?? 4;
              else if (config.unit) meta.unit = config.unit;
              env.addLinked(
                note.id,
                {
                  kind: 'metric',
                  title: criterion ? 'Hire signal' : parentTier === 'kpi' ? 'KPI' : 'North star',
                  meta,
                },
                { side: 'right', label: 'rolls up' },
              );
            },
          },
        ]),
    {
      id: 'invert',
      label: 'Lower is better',
      icon: ArrowDownUpIcon,
      group: 'edit',
      active: config.invert,
      disabled: !canEdit,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { invert: config.invert ? null : true });
      },
    },
    {
      id: 'clear-history',
      label: 'Clear readings',
      icon: EraserIcon,
      group: 'edit',
      disabled: !canEdit || config.history.length === 0,
      run: () => {
        board.checkpoint();
        board.setNoteMeta(note.id, { history: null });
      },
    },
    {
      id: 'score-room',
      label: 'Score with the room',
      icon: HandIcon,
      group: 'session',
      primary: criterion,
      run: () =>
        env.sendToToolkit(
          {
            intents: [
              {
                type: 'poll',
                kind: 'fist',
                question: criterion
                  ? `Fist of five: how strong is the evidence for ${title}?`
                  : `Fist of five: how are we tracking on ${title}?`,
              },
            ],
            open: 'polls',
          },
          'Fist-of-five poll started',
        ),
    },
  ];

  if (config.tier === 'north-star') {
    actions.push({
      id: 'hire-poll',
      label: 'Hire / no-hire poll',
      icon: UserRoundCheckIcon,
      group: 'session',
      run: () =>
        env.sendToToolkit(
          {
            intents: [{ type: 'poll', kind: 'hire', question: `Hire signal: ${title}` }],
            open: 'polls',
          },
          'Hire poll started',
        ),
    });
  }

  actions.push({
    id: 'share-notes',
    label: 'Share in Session Notes',
    icon: ClipboardListIcon,
    group: 'session',
    run: () =>
      env.sendToToolkit(
        { intents: [{ type: 'note', list: 'decisions', text: summary() }] },
        'Shared in Session Notes → Decisions',
      ),
  });

  if (scored) {
    actions.push({
      id: 'import-score',
      label: 'Import scorecard score',
      icon: ClipboardCheckIcon,
      group: 'edit',
      disabled: !canEdit,
      run: () => {
        const wanted = title.trim().toLowerCase();
        let score: number | undefined;
        let scale = config.scale ?? 4;
        if (dockPanelForTool('rubric')) {
          // An interview's scorecard lives in the dock (the studio session): 1–5, 0 unscored.
          const criterion = readStudioRubric()?.find(
            (entry) => entry.label.trim().toLowerCase() === wanted,
          );
          score = criterion && criterion.score > 0 ? criterion.score : undefined;
          scale = 5;
        } else {
          const draft = readScorecardDraft();
          const label = draft
            ? Object.keys(draft.scores).find((key) => key.trim().toLowerCase() === wanted)
            : undefined;
          score = label && draft ? draft.scores[label] : undefined;
        }
        if (typeof score !== 'number' || !Number.isFinite(score)) {
          env.notify(`No scorecard score for “${title}” yet`);
          return;
        }
        board.checkpoint();
        board.setNoteMeta(note.id, { value: score, scale });
        env.notify(`Imported ${score} / ${scale} from the scorecard`);
      },
    });
  }

  actions.push(
    {
      id: 'scorecard',
      label: 'Open scorecard',
      icon: GaugeIcon,
      group: 'app',
      run: () => env.openTool('rubric'),
    },
    {
      id: 'copy',
      label: 'Copy summary',
      icon: CopyIcon,
      group: 'share',
      run: () => {
        void copyTextToClipboard(summary()).then((ok) =>
          env.notify(ok ? 'Metric summary copied' : 'Could not reach the clipboard'),
        );
      },
    },
  );
  return actions;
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
  summary: (note) => metricSummary(note, lastMetricRollup(note)),
};
