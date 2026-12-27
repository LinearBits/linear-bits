import { isImeComposing } from '@/lib/utils/keyboard';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
} from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { IdeaNote } from './ideaBoardDocument';
import {
  METRIC_AGGS,
  METRIC_AGG_LABEL,
  METRIC_CADENCES,
  METRIC_CADENCE_LABEL,
  METRIC_TIERS,
  METRIC_TIER_LABEL,
  formatMetricNumber,
  metricConfig,
  metricInputs,
  metricTierPatch,
  rollupMetric,
  type MetricAgg,
  type MetricCadence,
  type MetricConfig,
  type MetricRollup,
} from './ideaMetricNode';
import { blurLeavesCard, focusCard } from './ideaCardBodyKit';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

export function useMetric(
  note: IdeaNote,
  board: IdeaBoardApi,
): { config: MetricConfig; rollup: MetricRollup } {
  const runtime = useAppRuntime();
  const config = useMemo(() => metricConfig(note), [note]);
  const rollup = useMemo(
    () => rollupMetric(note.id, metricInputs(note, board.notes, runtime), board.links, runtime),
    [note, board.notes, board.links, runtime],
  );
  return { config, rollup };
}

export function numberDraft(value: number | null): string {
  return value === null ? '' : String(value);
}

/** '' clears the key; a partial number ("-", "1e") writes nothing yet. */
export function parseDraftNumber(raw: string): number | null | undefined {
  if (!raw.trim()) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function MetricEditor({ note, board, setEditing }: IdeaNodeBodyProps) {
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
    if (isImeComposing(event)) return;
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
