/**
 * Shared stage timer — host-authoritative, wall-clock based.
 *
 * `running` stages carry `endsAt` (epoch ms on the host's clock) plus the
 * host's offset from the room server, so each client moves it onto its own
 * clock (`localizeTimer`) and renders the same moment; a paused stage carries
 * `remainingMs`. The host's tick advances stages when they run out, so the
 * schedule keeps rolling even while the facilitator is on another tool.
 */
import { cleanOptionalText, cleanText, clampInt, isFiniteNumber, isId, isObj } from '../shared';
import type { ToolContext, ToolDef } from '../toolkitStore';

export interface TimerStage {
  id: string;
  name: string;
  minutes: number;
  description: string;
}

interface TimerLogEntry {
  stageId: string;
  name: string;
  plannedMs: number;
  actualMs: number;
}

export interface TimerState {
  templateId: string;
  stages: TimerStage[];
  idx: number;
  running: boolean;
  endsAt: number | null;
  remainingMs: number;
  /** When the current stage last (re)started, for the actual-vs-planned log. */
  stageStartedAt: number | null;
  stageElapsedMs: number;
  log: TimerLogEntry[];
  finished: boolean;
  /**
   * The setting device's clock offset from the room server (server − device)
   * when `endsAt` / `stageStartedAt` were written; null or missing when unknown.
   */
  hostClockOffset?: number | null;
}

export interface TimerTemplate {
  id: string;
  label: string;
  blurb: string;
  stages: Omit<TimerStage, 'id'>[];
}

/** The template a problem's study canvas starts the timer on. */
export const STUDY_TIMER_TEMPLATE_ID = 'study-problem-45';

export const TIMER_TEMPLATES: TimerTemplate[] = [
  {
    id: 'technical-60',
    label: 'Technical · 60 min',
    blurb: 'Classic coding loop: warm-up, problem, implementation, review, wrap-up.',
    stages: [
      {
        name: 'Introduction & Warmup',
        minutes: 5,
        description: 'Set expectations, introductions, and candidate background.',
      },
      {
        name: 'Problem Statement & Questions',
        minutes: 10,
        description: 'Present the problem, clarify requirements, discuss edge cases.',
      },
      {
        name: 'Technical Implementation',
        minutes: 30,
        description: 'Hands-on coding, live problem solving, and architecture design.',
      },
      {
        name: 'Testing & Optimization',
        minutes: 10,
        description: 'Walk through test cases, analyze time/space complexity, optimize.',
      },
      {
        name: 'Candidate Q&A & Wrap-up',
        minutes: 5,
        description: 'Answer candidate questions about team, role, and next steps.',
      },
    ],
  },
  {
    id: STUDY_TIMER_TEMPLATE_ID,
    label: 'Study a problem · 45 min',
    blurb: 'The study canvas, column by column: read, watch, write, explain, remember.',
    stages: [
      {
        name: 'Read it',
        minutes: 5,
        description: 'Read the brief and the cases; name the pattern before you peek.',
      },
      {
        name: 'Watch it run',
        minutes: 8,
        description: 'Step the replay beside its code; say what each lit line does.',
      },
      {
        name: 'Write it yourself',
        minutes: 20,
        description: 'Code it from memory in your scratch, then run the cases.',
      },
      {
        name: 'Explain it',
        minutes: 7,
        description: 'Walk the doodles out loud; state the invariant in one sentence.',
      },
      {
        name: 'Remember it',
        minutes: 5,
        description: 'Visit the memory room and scene; tie the picture to the trick.',
      },
    ],
  },
  {
    id: 'system-design-45',
    label: 'System design · 45 min',
    blurb: 'Requirements, high-level design, deep dive, trade-offs.',
    stages: [
      {
        name: 'Requirements & Scope',
        minutes: 8,
        description: 'Functional and non-functional requirements, scale estimates.',
      },
      {
        name: 'High-level Design',
        minutes: 12,
        description: 'Core components, data flow, APIs, storage choices.',
      },
      {
        name: 'Deep Dive',
        minutes: 15,
        description: 'Pick the hardest component and go deep: consistency, failure modes.',
      },
      {
        name: 'Trade-offs & Scaling',
        minutes: 7,
        description: 'Bottlenecks, caching, sharding, what you would change.',
      },
      { name: 'Wrap-up', minutes: 3, description: 'Candidate questions and next steps.' },
    ],
  },
  {
    id: 'behavioral-30',
    label: 'Behavioral · 30 min',
    blurb: 'STAR stories across ownership, conflict and growth.',
    stages: [
      {
        name: 'Intro & Role Context',
        minutes: 4,
        description: 'Who we are, what the role needs, how the conversation flows.',
      },
      {
        name: 'Ownership Story',
        minutes: 8,
        description: 'A project they drove end to end. Situation, task, action, result.',
      },
      {
        name: 'Conflict & Collaboration',
        minutes: 8,
        description: 'Disagreement with a peer or manager and how it resolved.',
      },
      {
        name: 'Growth & Feedback',
        minutes: 6,
        description: 'Hard feedback received and what changed afterwards.',
      },
      { name: 'Candidate Questions', minutes: 4, description: 'Their questions, next steps.' },
    ],
  },
  {
    id: 'pair-programming-50',
    label: 'Pair programming · 50 min',
    blurb: 'Build a small feature together in a real codebase.',
    stages: [
      {
        name: 'Codebase Tour',
        minutes: 8,
        description: 'Walk the repo, run the tests, explain the task.',
      },
      { name: 'Plan Together', minutes: 7, description: 'Agree the approach and the first slice.' },
      {
        name: 'Build',
        minutes: 25,
        description: 'Candidate drives; interviewer navigates and asks why.',
      },
      {
        name: 'Review & Refactor',
        minutes: 7,
        description: 'Read the diff back, name the next improvements.',
      },
      { name: 'Wrap-up', minutes: 3, description: 'Questions and next steps.' },
    ],
  },
  {
    id: 'phone-screen-30',
    label: 'Phone screen · 30 min',
    blurb: 'Quick calibration: background, one problem, questions.',
    stages: [
      { name: 'Background', minutes: 7, description: 'Recent work, what they are looking for.' },
      {
        name: 'Coding Problem',
        minutes: 18,
        description: 'One medium problem, talk through the approach first.',
      },
      { name: 'Questions', minutes: 5, description: 'Their questions about the team and process.' },
    ],
  },
];

export const DEFAULT_TIMER_TEMPLATE_ID = 'technical-60';
const MAX_STAGES = 12;
const MAX_MINUTES = 180;

export function templateStages(templateId: string): TimerStage[] {
  const template =
    TIMER_TEMPLATES.find((item) => item.id === templateId) ??
    TIMER_TEMPLATES.find((item) => item.id === DEFAULT_TIMER_TEMPLATE_ID)!;
  return template.stages.map((stage, index) => ({ ...stage, id: `${template.id}-${index}` }));
}

export function initialTimerState(): TimerState {
  const stages = templateStages(DEFAULT_TIMER_TEMPLATE_ID);
  return {
    templateId: DEFAULT_TIMER_TEMPLATE_ID,
    stages,
    idx: 0,
    running: false,
    endsAt: null,
    remainingMs: (stages[0]?.minutes ?? 5) * 60_000,
    stageStartedAt: null,
    stageElapsedMs: 0,
    log: [],
    finished: false,
  };
}

function isStage(value: unknown): value is TimerStage {
  return (
    isObj(value) &&
    isId(value.id) &&
    typeof value.name === 'string' &&
    isFiniteNumber(value.minutes) &&
    typeof value.description === 'string'
  );
}

export function isTimerState(value: unknown): value is TimerState {
  return (
    isObj(value) &&
    typeof value.templateId === 'string' &&
    Array.isArray(value.stages) &&
    value.stages.length > 0 &&
    value.stages.every(isStage) &&
    isFiniteNumber(value.idx) &&
    typeof value.running === 'boolean' &&
    (value.endsAt === null || isFiniteNumber(value.endsAt)) &&
    isFiniteNumber(value.remainingMs) &&
    Array.isArray(value.log) &&
    typeof value.finished === 'boolean'
  );
}

export type TimerAction =
  | { type: 'start' }
  | { type: 'pause' }
  | { type: 'reset' }
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'select'; idx: number }
  | { type: 'addMinutes'; minutes: number }
  | { type: 'applyTemplate'; templateId: string }
  | { type: 'addStage'; id: string; name: string; minutes: number }
  | { type: 'removeStage'; id: string }
  | { type: 'updateStage'; id: string; name?: string; minutes?: number; description?: string }
  | { type: 'moveStage'; id: string; direction: 'up' | 'down' }
  | { type: 'restartSession' };

function isTimerAction(value: unknown): value is TimerAction {
  if (!isObj(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'start':
    case 'pause':
    case 'reset':
    case 'next':
    case 'prev':
    case 'restartSession':
      return true;
    case 'select':
      return isFiniteNumber(value.idx);
    case 'addMinutes':
      return isFiniteNumber(value.minutes);
    case 'applyTemplate':
      return typeof value.templateId === 'string';
    case 'addStage':
      return isId(value.id) && typeof value.name === 'string' && isFiniteNumber(value.minutes);
    case 'removeStage':
      return isId(value.id);
    case 'updateStage':
      return isId(value.id);
    case 'moveStage':
      return isId(value.id) && (value.direction === 'up' || value.direction === 'down');
    default:
      return false;
  }
}

export function stageTotalMs(stage: TimerStage | undefined): number {
  return (stage?.minutes ?? 0) * 60_000;
}

/** Milliseconds left on the current stage as seen at `now`. */
export function remainingMs(state: TimerState, now: number): number {
  if (state.running && state.endsAt != null) return Math.max(0, state.endsAt - now);
  return Math.max(0, state.remainingMs);
}

export function elapsedMs(state: TimerState, now: number): number {
  const base = state.stageElapsedMs;
  if (state.running && state.stageStartedAt != null)
    return base + Math.max(0, now - state.stageStartedAt);
  return base;
}

function enterStage(state: TimerState, idx: number, keepRunning: boolean, now: number): TimerState {
  const clamped = clampInt(idx, 0, state.stages.length - 1);
  const total = stageTotalMs(state.stages[clamped]);
  return {
    ...state,
    idx: clamped,
    running: keepRunning,
    endsAt: keepRunning ? now + total : null,
    remainingMs: total,
    stageStartedAt: keepRunning ? now : null,
    stageElapsedMs: 0,
    finished: false,
  };
}

function logCurrent(state: TimerState, now: number): TimerLogEntry[] {
  const stage = state.stages[state.idx];
  if (!stage) return state.log;
  const actual = elapsedMs(state, now);
  if (actual <= 0) return state.log;
  // A stage visited twice (back, then on again) adds up instead of
  // overwriting the first visit.
  const before = state.log.find((item) => item.stageId === stage.id);
  const entry: TimerLogEntry = {
    stageId: stage.id,
    name: stage.name,
    plannedMs: stageTotalMs(stage),
    actualMs: (before?.actualMs ?? 0) + actual,
  };
  const rest = state.log.filter((item) => item.stageId !== stage.id);
  return [...rest, entry].slice(-MAX_STAGES);
}

function advance(state: TimerState, now: number): TimerState {
  const log = logCurrent(state, now);
  if (state.idx >= state.stages.length - 1) {
    return {
      ...state,
      log,
      running: false,
      endsAt: null,
      remainingMs: 0,
      stageStartedAt: null,
      stageElapsedMs: elapsedMs(state, now),
      finished: true,
    };
  }
  return enterStage({ ...state, log }, state.idx + 1, state.running, now);
}

export function reduceTimer(state: TimerState, action: TimerAction, ctx: ToolContext): TimerState {
  if (ctx.role !== 'host') return state;
  const next = reduceTimerOnHostClock(state, action, ctx.now);
  // Every instant is on this device's clock: say how it relates to the server's,
  // so a guest whose clock disagrees still counts down to the same moment.
  const hostClockOffset = ctx.serverOffset ?? null;
  if (next === state || (next.hostClockOffset ?? null) === hostClockOffset) return next;
  return { ...next, hostClockOffset };
}

/**
 * The host's instants moved onto this device's clock (`offset` = server − this
 * device). A snapshot without the host's offset, or a device without its own,
 * keeps the host's instants as they are.
 */
export function localizeTimer(state: TimerState, offset: number | null): TimerState {
  const hostOffset = state.hostClockOffset;
  if (offset == null || typeof hostOffset !== 'number' || !Number.isFinite(hostOffset)) {
    return state;
  }
  const shift = Math.round(hostOffset - offset);
  if (shift === 0) return state;
  return {
    ...state,
    endsAt: state.endsAt == null ? null : state.endsAt + shift,
    stageStartedAt: state.stageStartedAt == null ? null : state.stageStartedAt + shift,
    hostClockOffset: offset,
  };
}

function reduceTimerOnHostClock(state: TimerState, action: TimerAction, now: number): TimerState {
  switch (action.type) {
    case 'start': {
      if (state.running) return state;
      const left = state.finished ? 0 : state.remainingMs;
      if (left <= 0 && state.finished) return state;
      return {
        ...state,
        running: true,
        endsAt: now + Math.max(left, 0),
        stageStartedAt: now,
        finished: false,
      };
    }
    case 'pause': {
      if (!state.running) return state;
      return {
        ...state,
        running: false,
        remainingMs: remainingMs(state, now),
        stageElapsedMs: elapsedMs(state, now),
        endsAt: null,
        stageStartedAt: null,
      };
    }
    case 'reset':
      return enterStage(state, state.idx, false, now);
    case 'next':
      return state.idx >= state.stages.length - 1
        ? advance(state, now)
        : enterStage({ ...state, log: logCurrent(state, now) }, state.idx + 1, state.running, now);
    case 'prev':
      return state.idx === 0
        ? state
        : enterStage({ ...state, log: logCurrent(state, now) }, state.idx - 1, state.running, now);
    case 'select':
      return action.idx === state.idx
        ? enterStage(state, action.idx, state.running, now)
        : enterStage({ ...state, log: logCurrent(state, now) }, action.idx, state.running, now);
    case 'addMinutes': {
      const delta = clampInt(action.minutes, -MAX_MINUTES, MAX_MINUTES) * 60_000;
      if (state.running && state.endsAt != null) {
        return { ...state, endsAt: Math.max(now, state.endsAt + delta), finished: false };
      }
      return { ...state, remainingMs: Math.max(0, state.remainingMs + delta), finished: false };
    }
    case 'applyTemplate': {
      const stages = templateStages(action.templateId);
      const templateId = TIMER_TEMPLATES.some((item) => item.id === action.templateId)
        ? action.templateId
        : DEFAULT_TIMER_TEMPLATE_ID;
      return enterStage({ ...state, templateId, stages, log: [] }, 0, false, now);
    }
    case 'addStage': {
      if (state.stages.length >= MAX_STAGES) return state;
      if (state.stages.some((stage) => stage.id === action.id)) return state;
      const name = cleanText(action.name, 60) ?? `Stage ${state.stages.length + 1}`;
      const stage: TimerStage = {
        id: action.id,
        name,
        minutes: clampInt(action.minutes, 1, MAX_MINUTES),
        description: '',
      };
      return { ...state, templateId: 'custom', stages: [...state.stages, stage] };
    }
    case 'removeStage': {
      if (state.stages.length <= 1) return state;
      const index = state.stages.findIndex((stage) => stage.id === action.id);
      if (index < 0) return state;
      const stages = state.stages.filter((stage) => stage.id !== action.id);
      const next = { ...state, templateId: 'custom', stages };
      if (index === state.idx)
        return enterStage(next, Math.min(index, stages.length - 1), false, now);
      return { ...next, idx: index < state.idx ? state.idx - 1 : state.idx };
    }
    case 'updateStage': {
      const index = state.stages.findIndex((stage) => stage.id === action.id);
      if (index < 0) return state;
      const current = state.stages[index]!;
      const updated: TimerStage = {
        ...current,
        name:
          action.name === undefined ? current.name : (cleanText(action.name, 60) ?? current.name),
        minutes:
          action.minutes === undefined ? current.minutes : clampInt(action.minutes, 1, MAX_MINUTES),
        description:
          action.description === undefined
            ? current.description
            : cleanOptionalText(action.description, 160),
      };
      const stages = state.stages.map((stage, i) => (i === index ? updated : stage));
      const next = { ...state, templateId: 'custom', stages };
      if (index === state.idx && updated.minutes !== current.minutes && !state.running) {
        return { ...next, remainingMs: stageTotalMs(updated), finished: false };
      }
      return next;
    }
    case 'moveStage': {
      const index = state.stages.findIndex((stage) => stage.id === action.id);
      const target = action.direction === 'up' ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= state.stages.length) return state;
      const stages = [...state.stages];
      const [moved] = stages.splice(index, 1);
      stages.splice(target, 0, moved!);
      let idx = state.idx;
      if (state.idx === index) idx = target;
      else if (state.idx === target) idx = index;
      return { ...state, templateId: 'custom', stages, idx };
    }
    case 'restartSession':
      return enterStage({ ...state, log: [] }, 0, false, now);
    default:
      return state;
  }
}

export function tickTimer(state: TimerState, now: number): TimerState | null {
  if (!state.running || state.endsAt == null || now < state.endsAt) return null;
  return advance(state, state.endsAt);
}

function timerDue(state: TimerState): number | null {
  return state.running && state.endsAt != null ? state.endsAt : null;
}

/** A room snapshot carried into a solo session: freeze the clock where it was. */
export function adoptTimer(state: TimerState): TimerState {
  if (!state.running) return state;
  const now = Date.now();
  return {
    ...state,
    running: false,
    remainingMs: remainingMs(state, now),
    stageElapsedMs: elapsedMs(state, now),
    endsAt: null,
    stageStartedAt: null,
  };
}

export function totalSessionMinutes(state: TimerState): number {
  return state.stages.reduce((sum, stage) => sum + stage.minutes, 0);
}

export const TIMER_TOOL: ToolDef<TimerState, TimerAction> = {
  slot: 'timer',
  initial: initialTimerState,
  isState: isTimerState,
  isAction: isTimerAction,
  reduce: reduceTimer,
  adopt: adoptTimer,
  tick: tickTimer,
  due: timerDue,
  localize: localizeTimer,
};
