/**
 * Panel calibration — each interviewer submits their scorecard rollup; the host
 * reveals the spread so the panel can see where it disagrees before debrief.
 * The detailed scorecard stays private on each interviewer's device.
 */
import { isRecord } from '@/lib/utils/isRecord';
import { cleanText, clampInt, isFiniteNumber } from '../shared';
import type { ToolContext, ToolDef } from '../toolkitStore';

interface CalibrationEntry {
  name: string;
  pct: number;
  label: string;
  templateId: string;
  at: number;
  /**
   * Submitted, but the score never reached this host: it took over an
   * unrevealed round from the room's projection. Counts as submitted, never
   * as a 0% score; the interviewer's next submit replaces it.
   */
  withheld?: boolean;
}

export interface CalibrationState {
  entries: Record<string, CalibrationEntry>;
  revealed: boolean;
}

export function initialCalibrationState(): CalibrationState {
  return { entries: {}, revealed: false };
}

function isEntry(value: unknown): value is CalibrationEntry {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    isFiniteNumber(value.pct) &&
    typeof value.label === 'string' &&
    typeof value.templateId === 'string' &&
    isFiniteNumber(value.at)
  );
}

function isCalibrationState(value: unknown): value is CalibrationState {
  return (
    isRecord(value) &&
    isRecord(value.entries) &&
    Object.values(value.entries).every(isEntry) &&
    typeof value.revealed === 'boolean'
  );
}

export type CalibrationAction =
  | { type: 'submit'; pct: number; label: string; templateId: string }
  | { type: 'withdraw' }
  | { type: 'setRevealed'; revealed: boolean }
  | { type: 'clear' };

function isCalibrationAction(value: unknown): value is CalibrationAction {
  if (!isRecord(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'submit':
      return (
        isFiniteNumber(value.pct) &&
        typeof value.label === 'string' &&
        typeof value.templateId === 'string'
      );
    case 'withdraw':
    case 'clear':
      return true;
    case 'setRevealed':
      return typeof value.revealed === 'boolean';
    default:
      return false;
  }
}

export function reduceCalibration(
  state: CalibrationState,
  action: CalibrationAction,
  ctx: ToolContext,
): CalibrationState {
  const host = ctx.role === 'host';
  switch (action.type) {
    case 'submit': {
      // Once the spread is visible a late (or changed) score would anchor on
      // the others: entries are frozen until the host hides or clears it.
      if (state.revealed) return state;
      const entry: CalibrationEntry = {
        name: ctx.fromName,
        pct: clampInt(action.pct, 0, 100),
        label: cleanText(action.label, 40) ?? 'Scored',
        templateId: cleanText(action.templateId, 40) ?? 'balanced',
        at: ctx.now,
      };
      return { ...state, entries: { ...state.entries, [ctx.fromId]: entry } };
    }
    case 'withdraw': {
      if (state.revealed || !(ctx.fromId in state.entries)) return state;
      const entries = { ...state.entries };
      delete entries[ctx.fromId];
      return { ...state, entries };
    }
    case 'setRevealed':
      if (!host || state.revealed === action.revealed) return state;
      return { ...state, revealed: action.revealed };
    case 'clear':
      if (!host) return state;
      return Object.keys(state.entries).length === 0 && !state.revealed
        ? state
        : initialCalibrationState();
    default:
      return state;
  }
}

export interface CalibrationSpread {
  count: number;
  min: number;
  max: number;
  avg: number;
  /** Difference between the top and bottom score, in points. */
  spread: number;
  agreement: 'aligned' | 'close' | 'split';
}

export function calibrationSpread(state: CalibrationState): CalibrationSpread | null {
  const values = Object.values(state.entries)
    .filter((entry) => !entry.withheld)
    .map((entry) => entry.pct);
  if (values.length === 0) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const avg = Math.round(values.reduce((sum, v) => sum + v, 0) / values.length);
  const spread = max - min;
  return {
    count: values.length,
    min,
    max,
    avg,
    spread,
    agreement: spread <= 10 ? 'aligned' : spread <= 25 ? 'close' : 'split',
  };
}

function adoptCalibration(state: CalibrationState): CalibrationState {
  return Object.keys(state.entries).length === 0 ? state : initialCalibrationState();
}

/** Until the host reveals, the room sees who submitted, not what they scored. */
function publishCalibration(state: CalibrationState): CalibrationState {
  if (state.revealed) return state;
  const entries: Record<string, CalibrationEntry> = {};
  for (const [peerId, entry] of Object.entries(state.entries))
    entries[peerId] = { ...entry, pct: 0, label: '', templateId: '' };
  return { ...state, entries };
}

/**
 * A host taking over an unrevealed round holds only `publishCalibration`'s
 * shells: who submitted, every score blanked to 0. Those are unknown, not 0%.
 */
export function reclaimCalibration(state: CalibrationState): CalibrationState {
  if (state.revealed) return state;
  const entries: Record<string, CalibrationEntry> = {};
  for (const [peerId, entry] of Object.entries(state.entries))
    entries[peerId] = { ...entry, pct: 0, label: '', templateId: '', withheld: true };
  return { ...state, entries };
}

export const CALIBRATION_TOOL: ToolDef<CalibrationState, CalibrationAction> = {
  slot: 'calibration',
  initial: initialCalibrationState,
  isState: isCalibrationState,
  isAction: isCalibrationAction,
  reduce: reduceCalibration,
  adopt: adoptCalibration,
  publish: publishCalibration,
  reclaim: reclaimCalibration,
};
