/**
 * Team pulse — a prompt from the icebreaker library plus a 1–5 mood check-in
 * from everyone. Rounds archive into a small history so the host can compare
 * the start and end of a session.
 */
import { isRecord } from '@/lib/utils/isRecord';
import { anonKey, cleanOptionalText, clampInt, isFiniteNumber, isId } from '../shared';
import type { ToolContext, ToolDef } from '../toolkitStore';
import { icebreakerById } from './icebreakers';

export type Mood = 1 | 2 | 3 | 4 | 5;

export interface PulseCheckin {
  mood: Mood;
  word: string;
  name: string;
  at: number;
}

interface PulseRound {
  round: number;
  promptId: string | null;
  avg: number;
  count: number;
  endedAt: number;
}

export interface PulseState {
  round: number;
  promptId: string | null;
  anonymous: boolean;
  checkins: Record<string, PulseCheckin>;
  history: PulseRound[];
}

const MAX_HISTORY = 12;

export function initialPulseState(): PulseState {
  return { round: 1, promptId: null, anonymous: false, checkins: {}, history: [] };
}

function isCheckin(value: unknown): value is PulseCheckin {
  return (
    isRecord(value) &&
    isFiniteNumber(value.mood) &&
    Number.isInteger(value.mood) &&
    value.mood >= 1 &&
    value.mood <= 5 &&
    typeof value.word === 'string' &&
    typeof value.name === 'string' &&
    isFiniteNumber(value.at)
  );
}

function isRound(value: unknown): value is PulseRound {
  return (
    isRecord(value) &&
    isFiniteNumber(value.round) &&
    (value.promptId === null || typeof value.promptId === 'string') &&
    isFiniteNumber(value.avg) &&
    isFiniteNumber(value.count) &&
    isFiniteNumber(value.endedAt)
  );
}

function isPulseState(value: unknown): value is PulseState {
  return (
    isRecord(value) &&
    isFiniteNumber(value.round) &&
    (value.promptId === null || typeof value.promptId === 'string') &&
    typeof value.anonymous === 'boolean' &&
    isRecord(value.checkins) &&
    Object.values(value.checkins).every(isCheckin) &&
    Array.isArray(value.history) &&
    value.history.every(isRound)
  );
}

export type PulseAction =
  | { type: 'setPrompt'; promptId: string | null }
  | { type: 'checkin'; mood: number; word: string }
  | { type: 'retract' }
  | { type: 'newRound' }
  | { type: 'setAnonymous'; anonymous: boolean }
  | { type: 'clearHistory' };

function isPulseAction(value: unknown): value is PulseAction {
  if (!isRecord(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'setPrompt':
      return value.promptId === null || isId(value.promptId);
    case 'checkin':
      return isFiniteNumber(value.mood) && typeof value.word === 'string';
    case 'retract':
    case 'newRound':
    case 'clearHistory':
      return true;
    case 'setAnonymous':
      return typeof value.anonymous === 'boolean';
    default:
      return false;
  }
}

export function pulseAverage(checkins: Record<string, PulseCheckin>): {
  avg: number;
  count: number;
} {
  const values = Object.values(checkins);
  if (values.length === 0) return { avg: 0, count: 0 };
  const avg = values.reduce((sum, item) => sum + item.mood, 0) / values.length;
  return { avg: Math.round(avg * 10) / 10, count: values.length };
}

/** Archive the round in progress (when anyone checked in) and open the next one. */
function closeRound(state: PulseState, now: number): PulseState {
  const { avg, count } = pulseAverage(state.checkins);
  const history =
    count > 0
      ? [
          ...state.history,
          { round: state.round, promptId: state.promptId, avg, count, endedAt: now },
        ].slice(-MAX_HISTORY)
      : state.history;
  return { ...state, round: state.round + 1, checkins: {}, history };
}

export function reducePulse(state: PulseState, action: PulseAction, ctx: ToolContext): PulseState {
  const host = ctx.role === 'host';
  switch (action.type) {
    case 'setPrompt': {
      if (!host) return state;
      if (action.promptId !== null && !icebreakerById(action.promptId)) return state;
      return state.promptId === action.promptId ? state : { ...state, promptId: action.promptId };
    }
    case 'checkin': {
      const mood = clampInt(action.mood, 1, 5) as Mood;
      const word = cleanOptionalText(action.word, 24);
      const current = state.checkins[ctx.fromId];
      if (current && current.mood === mood && current.word === word) return state;
      return {
        ...state,
        checkins: {
          ...state.checkins,
          // An anonymous check-in never stores a name, so turning anonymity
          // off later cannot unmask it.
          [ctx.fromId]: { mood, word, name: state.anonymous ? '' : ctx.fromName, at: ctx.now },
        },
      };
    }
    case 'retract': {
      if (!(ctx.fromId in state.checkins)) return state;
      const checkins = { ...state.checkins };
      delete checkins[ctx.fromId];
      return { ...state, checkins };
    }
    case 'newRound':
      if (!host) return state;
      return closeRound(state, ctx.now);
    case 'setAnonymous':
      if (!host || state.anonymous === action.anonymous) return state;
      return { ...state, anonymous: action.anonymous };
    case 'clearHistory':
      if (!host || state.history.length === 0) return state;
      return { ...state, history: [] };
    default:
      return state;
  }
}

export const MOOD_META: Record<Mood, { emoji: string; label: string }> = {
  1: { emoji: '😫', label: 'Drained' },
  2: { emoji: '😕', label: 'Low' },
  3: { emoji: '😐', label: 'Okay' },
  4: { emoji: '🙂', label: 'Good' },
  5: { emoji: '🤩', label: 'Great' },
};

export function energyLabel(avg: number): string {
  if (avg === 0) return 'No check-ins yet';
  if (avg >= 4.3) return 'High energy';
  if (avg >= 3.5) return 'Good energy';
  if (avg >= 2.5) return 'Mixed energy';
  return 'Low energy — check in with the team';
}

/** Peer-keyed check-ins mean nothing outside the room they were taken in. */
export function adoptPulse(state: PulseState): PulseState {
  return Object.keys(state.checkins).length === 0 ? state : { ...state, checkins: {} };
}

/**
 * Anonymous rounds reach the room as stand-in keys with no names. So does a
 * check-in taken anonymously after the host turns anonymity off: its key is
 * the peer id, and published as is it named its author to every guest.
 */
function publishPulse(state: PulseState): PulseState {
  const entries = Object.entries(state.checkins);
  if (!state.anonymous && entries.every(([, checkin]) => checkin.name)) return state;
  const checkins: Record<string, PulseCheckin> = {};
  for (const [peerId, checkin] of entries) {
    if (state.anonymous || !checkin.name) {
      checkins[anonKey(`pulse-${state.round}`, peerId)] = { ...checkin, name: '' };
    } else {
      checkins[peerId] = checkin;
    }
  }
  return { ...state, checkins };
}

/**
 * A host taking the room over holds anonymous check-ins under `publishPulse`'s
 * stand-in keys (the ones without a name). A teammate checking in again would
 * count twice, so the round in progress is archived as it stands and the next
 * one starts clean.
 */
export function reclaimPulse(state: PulseState, now: number): PulseState {
  const anonymous = Object.values(state.checkins).some((checkin) => !checkin.name);
  return anonymous ? closeRound(state, now) : state;
}

export const PULSE_TOOL: ToolDef<PulseState, PulseAction> = {
  slot: 'pulse',
  initial: initialPulseState,
  isState: isPulseState,
  isAction: isPulseAction,
  reduce: reducePulse,
  adopt: adoptPulse,
  publish: publishPulse,
  reclaim: reclaimPulse,
};
