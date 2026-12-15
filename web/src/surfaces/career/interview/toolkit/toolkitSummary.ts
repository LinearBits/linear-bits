/**
 * One glance at each Session Toolkit tool's current output — the stage and
 * time left, the open poll's votes, the retro's phase — for hover previews.
 * Pure: reads the store's state tree, never writes.
 */
import type { NotesState } from './notes/notesLogic';
import type { PickerState } from './picker/pickerLogic';
import type { PollsState } from './polls/pollsLogic';
import type { PulseState } from './pulse/pulseLogic';
import type { RetroState } from './retro/retroLogic';
import { remainingMs, type TimerState } from './timer/timerLogic';
import type { ToolkitToolId } from './toolkitCatalog';

export interface ToolSummary {
  /** One line: what the tool is doing now. */
  headline: string;
  /** Up to four short detail lines. */
  details: string[];
  /** Something is running or waiting on people. */
  active: boolean;
}

const isObj = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object';

function clock(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

function clip(text: string, max = 64): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length > max ? `${flat.slice(0, max - 1)}…` : flat;
}

function timerSummary(state: TimerState, now: number): ToolSummary {
  const stage = state.stages[state.idx];
  if (!stage) return { headline: 'No stages planned', details: [], active: false };
  if (state.finished)
    return {
      headline: 'Schedule finished',
      details: [plural(state.stages.length, 'stage')],
      active: false,
    };
  const left = clock(remainingMs(state, now));
  const next = state.stages[state.idx + 1];
  return {
    headline: `${stage.name} · ${left} ${state.running ? 'left' : 'paused'}`,
    details: [
      `Stage ${state.idx + 1} of ${state.stages.length}`,
      ...(next ? [`Next: ${next.name} (${next.minutes} min)`] : ['Last stage']),
    ],
    active: state.running,
  };
}

function pollsSummary(state: PollsState): ToolSummary {
  const poll = state.polls.find((entry) => entry.id === state.activeId) ?? state.polls[0];
  if (!poll)
    return { headline: 'No polls yet', details: ['Ask a yes/no or fist-of-five'], active: false };
  const voters = Object.keys(poll.votes).length;
  const tally = poll.options
    .map((option) => ({
      label: option.label,
      count: Object.values(poll.votes).filter((picks) => picks.includes(option.id)).length,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)
    .map((entry) => `${clip(entry.label, 24)}: ${entry.count}`);
  return {
    headline: clip(poll.question),
    details: [
      `${poll.status === 'open' ? 'Open' : 'Closed'} · ${plural(voters, 'vote')}`,
      ...tally,
    ],
    active: poll.status === 'open',
  };
}

function notesSummary(state: NotesState): ToolSummary {
  const counts = [
    plural(state.agenda.length, 'agenda item'),
    plural(state.decisions.length, 'decision'),
    plural(state.actions.length, 'action'),
  ];
  const latest = [...state.decisions, ...state.actions, ...state.agenda].at(-1);
  return {
    headline: counts.join(' · '),
    details: [
      ...(latest ? [`Latest: ${clip(latest.text, 56)}`] : []),
      ...(state.asked.length ? [plural(state.asked.length, 'question') + ' asked'] : []),
      ...(state.parking.length ? [plural(state.parking.length, 'parked item')] : []),
    ],
    active: false,
  };
}

function retroSummary(state: RetroState): ToolSummary {
  const phase =
    state.phase === 'write' ? 'Writing' : state.phase === 'vote' ? 'Voting' : 'Discussing';
  const perColumn = state.columns
    .slice(0, 3)
    .map(
      (column) =>
        `${clip(column.title, 20)}: ${state.cards.filter((card) => card.columnId === column.id).length}`,
    );
  return {
    headline: `${clip(state.title, 40)} · ${phase}`,
    details: [
      `${plural(state.cards.length, 'card')} · ${plural(state.actions.length, 'action')}`,
      ...perColumn,
    ],
    active: state.cards.length > 0 && state.phase !== 'discuss',
  };
}

function pulseSummary(state: PulseState): ToolSummary {
  const checkins = Object.values(state.checkins);
  const average = checkins.length
    ? (checkins.reduce((sum, entry) => sum + entry.mood, 0) / checkins.length).toFixed(1)
    : null;
  return {
    headline: `Round ${state.round} · ${plural(checkins.length, 'check-in')}`,
    details: [
      ...(average ? [`Average mood ${average} / 5`] : ['Nobody has checked in yet']),
      ...checkins
        .slice(-2)
        .filter((entry) => entry.word.trim())
        .map((entry) => `${state.anonymous ? 'Someone' : entry.name}: “${clip(entry.word, 24)}”`),
    ],
    active: checkins.length > 0,
  };
}

function pickerSummary(state: PickerState): ToolSummary {
  const last = state.current ?? state.picked.at(-1) ?? null;
  return {
    headline: last ? `Picked: ${last.name}` : 'Nobody picked yet',
    details: [
      plural(state.picked.length, 'pick') + ' so far',
      ...(state.order
        ? [
            `Order: ${state.order
              .slice(0, 4)
              .map((entry) => entry.name)
              .join(', ')}`,
          ]
        : []),
    ],
    active: state.spinUntil !== null,
  };
}

/** What a tool shows right now, or null for tools whose state is not in the store. */
export function summarizeTool(
  tool: ToolkitToolId,
  states: Record<string, unknown>,
  now: number,
): ToolSummary | null {
  const state = states[tool];
  if (!isObj(state)) return null;
  switch (tool) {
    case 'timer':
      return Array.isArray(state.stages) ? timerSummary(state as unknown as TimerState, now) : null;
    case 'polls':
      return Array.isArray(state.polls) ? pollsSummary(state as unknown as PollsState) : null;
    case 'notes':
      return Array.isArray(state.agenda) ? notesSummary(state as unknown as NotesState) : null;
    case 'retro':
      return Array.isArray(state.columns) ? retroSummary(state as unknown as RetroState) : null;
    case 'pulse':
      return isObj(state.checkins) ? pulseSummary(state as unknown as PulseState) : null;
    case 'picker':
      return Array.isArray(state.picked) ? pickerSummary(state as unknown as PickerState) : null;
    default:
      return null;
  }
}
