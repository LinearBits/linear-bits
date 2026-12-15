/**
 * Random picker — "who goes next?" over the room roster plus any extra names.
 * The host draws the winner and publishes a `spinUntil` so every client plays
 * the same spin and lands on the same name.
 */
import { cleanText, isFiniteNumber, isId, isObj } from '../shared';
import type { ToolContext, ToolDef } from '../toolkitStore';

export interface PickerEntry {
  id: string;
  name: string;
}

export interface PickerState {
  extras: PickerEntry[];
  excluded: string[];
  picked: (PickerEntry & { at: number })[];
  current: PickerEntry | null;
  spinUntil: number | null;
  noRepeat: boolean;
  order: PickerEntry[] | null;
}

export const SPIN_MS = 1800;
const MAX_EXTRAS = 40;
const MAX_PICKED = 60;

export function initialPickerState(): PickerState {
  return {
    extras: [],
    excluded: [],
    picked: [],
    current: null,
    spinUntil: null,
    noRepeat: true,
    order: null,
  };
}

function isEntry(value: unknown): value is PickerEntry {
  return isObj(value) && isId(value.id) && typeof value.name === 'string';
}

function isPickerState(value: unknown): value is PickerState {
  return (
    isObj(value) &&
    Array.isArray(value.extras) &&
    value.extras.every(isEntry) &&
    Array.isArray(value.excluded) &&
    value.excluded.every((id) => typeof id === 'string') &&
    Array.isArray(value.picked) &&
    value.picked.every((item) => isEntry(item) && isFiniteNumber((item as { at?: unknown }).at)) &&
    (value.current === null || isEntry(value.current)) &&
    (value.spinUntil === null || isFiniteNumber(value.spinUntil)) &&
    typeof value.noRepeat === 'boolean' &&
    (value.order === null || (Array.isArray(value.order) && value.order.every(isEntry)))
  );
}

export type PickerAction =
  | { type: 'pick'; winner: PickerEntry; spinUntil: number }
  | { type: 'addExtra'; id: string; name: string }
  | { type: 'removeExtra'; id: string }
  | { type: 'toggleExclude'; id: string }
  | { type: 'setNoRepeat'; noRepeat: boolean }
  | { type: 'resetPicked' }
  | { type: 'setOrder'; order: PickerEntry[] | null };

function isPickerAction(value: unknown): value is PickerAction {
  if (!isObj(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'pick':
      return isEntry(value.winner) && isFiniteNumber(value.spinUntil);
    case 'addExtra':
      return isId(value.id) && typeof value.name === 'string';
    case 'removeExtra':
    case 'toggleExclude':
      return isId(value.id);
    case 'setNoRepeat':
      return typeof value.noRepeat === 'boolean';
    case 'resetPicked':
      return true;
    case 'setOrder':
      return value.order === null || (Array.isArray(value.order) && value.order.every(isEntry));
    default:
      return false;
  }
}

/** Everyone who can be drawn: roster + extras, minus exclusions (and, with noRepeat, minus the already picked). */
export function eligible(state: PickerState, roster: PickerEntry[]): PickerEntry[] {
  const pool = [...roster, ...state.extras].filter((entry) => !state.excluded.includes(entry.id));
  if (!state.noRepeat) return pool;
  const taken = new Set(state.picked.map((item) => item.id));
  return pool.filter((entry) => !taken.has(entry.id));
}

export function drawWinner(
  candidates: PickerEntry[],
  rand: () => number = Math.random,
): PickerEntry | null {
  if (candidates.length === 0) return null;
  return candidates[Math.floor(rand() * candidates.length)] ?? null;
}

export function shuffle<T>(items: T[], rand: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function reducePicker(
  state: PickerState,
  action: PickerAction,
  ctx: ToolContext,
): PickerState {
  if (ctx.role !== 'host') return state;
  switch (action.type) {
    case 'pick': {
      const winner = { id: action.winner.id, name: cleanText(action.winner.name, 40) ?? 'Someone' };
      const picked = [...state.picked, { ...winner, at: ctx.now }].slice(-MAX_PICKED);
      return { ...state, current: winner, spinUntil: action.spinUntil, picked, order: null };
    }
    case 'addExtra': {
      if (state.extras.length >= MAX_EXTRAS || state.extras.some((entry) => entry.id === action.id))
        return state;
      const name = cleanText(action.name, 40);
      if (!name) return state;
      return { ...state, extras: [...state.extras, { id: action.id, name }] };
    }
    case 'removeExtra': {
      const extras = state.extras.filter((entry) => entry.id !== action.id);
      if (extras.length === state.extras.length) return state;
      return { ...state, extras, excluded: state.excluded.filter((id) => id !== action.id) };
    }
    case 'toggleExclude':
      return {
        ...state,
        excluded: state.excluded.includes(action.id)
          ? state.excluded.filter((id) => id !== action.id)
          : [...state.excluded, action.id],
      };
    case 'setNoRepeat':
      return state.noRepeat === action.noRepeat ? state : { ...state, noRepeat: action.noRepeat };
    case 'resetPicked':
      return state.picked.length === 0 && state.current === null
        ? state
        : { ...state, picked: [], current: null, spinUntil: null };
    case 'setOrder':
      return { ...state, order: action.order };
    default:
      return state;
  }
}

/** A room snapshot carried into a solo session: excluded/picked peers are gone with the room. */
function adoptPicker(state: PickerState): PickerState {
  return { ...state, spinUntil: null };
}

/** The host ends a finished spin, so nobody keeps re-rendering for it. */
export function tickPicker(state: PickerState, now: number): PickerState | null {
  return state.spinUntil != null && now > state.spinUntil + 300
    ? { ...state, spinUntil: null }
    : null;
}

function pickerDue(state: PickerState): number | null {
  return state.spinUntil != null ? state.spinUntil + 301 : null;
}

export const PICKER_TOOL: ToolDef<PickerState, PickerAction> = {
  slot: 'picker',
  initial: initialPickerState,
  isState: isPickerState,
  isAction: isPickerAction,
  reduce: reducePicker,
  adopt: adoptPicker,
  tick: tickPicker,
  due: pickerDue,
};
