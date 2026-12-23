/**
 * Board → Session Toolkit bus. Ideas-board cards live outside the toolkit
 * store (the board and the Tools view are siblings on the stage), so a card
 * describes what it wants as intents and the bridge, mounted inside
 * `ToolkitStoreProvider`, folds them into the right reducer. The reverse
 * direction (tools → board) is `boardPushEvents.ts`.
 */
import { useEffect, useRef } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { NotesList } from '../toolkit/notes/notesLogic';
import type { PollKind } from '../toolkit/polls/pollsLogic';
import { POLL_TEMPLATES } from '../toolkit/polls/pollsLogic';
import type { RetroState } from '../toolkit/retro/retroLogic';
import type { TimerState } from '../toolkit/timer/timerLogic';
import { newId } from '../toolkit/shared';
import { useToolkitStoreOptional, type ToolkitRoomFacts } from '../toolkit/toolkitStore';

/** Tools a card can open in the Tools view. */
export type BoardToolkitTool =
  'timer' | 'polls' | 'notes' | 'retro' | 'picker' | 'pulse' | 'poker' | 'questions' | 'rubric';

export type BoardToolkitIntent =
  /** Append a stage to the stage timer; `start` jumps to it and runs it. */
  | { type: 'timebox'; name: string; minutes: number; start?: boolean | undefined }
  /** Replace the timer's stages with this plan (first 12), paused at the first stage. */
  | { type: 'timer-plan'; stages: { name: string; minutes: number }[] }
  | { type: 'note'; list: NotesList; text: string; ownerName?: string | undefined }
  /** Log a question as asked in this session (Session Notes → Asked). */
  | { type: 'ask'; text: string }
  | {
      type: 'poll';
      kind: PollKind;
      question: string;
      /** Defaults to the kind's template options. */
      options?: string[] | undefined;
      multi?: boolean | undefined;
      anonymous?: boolean | undefined;
    }
  /** Retro card in the column whose title matches `column` (else the first one). */
  | { type: 'retro-card'; text: string; column?: string | undefined }
  | { type: 'retro-action'; text: string; ownerName?: string | undefined };

export interface BoardToolkitRequest {
  intents: BoardToolkitIntent[];
  /** Open this tool afterwards (beside the board on the rail, or in the Tools view without one). */
  open?: BoardToolkitTool | undefined;
  /**
   * Called (synchronously) when an intent could not be applied: a full timer,
   * or a facilitator-only change from someone else in a live session.
   */
  onError?: ((message: string) => void) | undefined;
}

/** The stage timer holds at most this many stages (`timerLogic.ts`). */
export const TIMER_STAGE_LIMIT = 12;

const EVENT = 'linear-pad:board-to-toolkit';

type BridgeEvent = CustomEvent<{ request: BoardToolkitRequest; handled: boolean }>;

/**
 * Returns false when no bridge is mounted (a board outside the interview stage),
 * so the caller can say so instead of silently dropping the request.
 */
export function sendBoardToToolkit(request: BoardToolkitRequest): boolean {
  if (typeof window === 'undefined') return false;
  const detail = { request, handled: false };
  window.dispatchEvent(new CustomEvent(EVENT, { detail }));
  return detail.handled;
}

function asTimer(value: unknown): TimerState | null {
  return value && typeof value === 'object' && Array.isArray((value as TimerState).stages)
    ? (value as TimerState)
    : null;
}

function asRetro(value: unknown): RetroState | null {
  return value && typeof value === 'object' && Array.isArray((value as RetroState).columns)
    ? (value as RetroState)
    : null;
}

const FACILITATOR_TIMER_ONLY = 'Only the facilitator can change the timer';

/**
 * Why the host's reducer would drop this intent from this viewer, or null.
 * In a live session only the facilitator runs the timer and starts polls, and
 * adds retro cards once writing is over; a watcher changes nothing. Said up
 * front instead of claiming a change the room never makes.
 */
function intentRefusal(
  intent: BoardToolkitIntent,
  room: ToolkitRoomFacts,
  states: Record<string, unknown>,
): string | null {
  if (!room.live || room.isHost) return null;
  if (room.role === 'spectator')
    return 'You are watching this session: only participants change its tools';
  switch (intent.type) {
    case 'timebox':
    case 'timer-plan':
      return FACILITATOR_TIMER_ONLY;
    case 'poll':
      return 'Only the facilitator can start a poll';
    case 'retro-card':
      return asRetro(states.retro)?.phase === 'write' || !asRetro(states.retro)
        ? null
        : 'Only the facilitator can add retro cards once writing is over';
    default:
      return null;
  }
}

/** The room the mounted bridge folds into (null without one), for senders that check first. */
const BRIDGE_ROOM_TOKEN = createRuntimeToken<{ room: ToolkitRoomFacts | null }>(
  'career/board-toolkit-bridge-room',
);

/** Why a timer change from this viewer would be dropped (see `intentRefusal`), or null. */
export function timerChangeRefusal(runtime: AppRuntime = currentAppRuntime()): string | null {
  const bridgeRoom = runtime.get(BRIDGE_ROOM_TOKEN, () => ({ room: null })).room ?? null;
  return bridgeRoom ? intentRefusal({ type: 'timer-plan', stages: [] }, bridgeRoom, {}) : null;
}

/** Mount once inside `ToolkitStoreProvider`. */
export function BoardToolkitBridge({
  onOpenTool,
}: {
  onOpenTool?: ((tool: BoardToolkitTool) => void) | undefined;
}) {
  const runtime = useAppRuntime();
  const store = useToolkitStoreOptional();
  const storeRef = useRef(store);
  storeRef.current = store;
  const openRef = useRef(onOpenTool);
  openRef.current = onOpenTool;
  const room = store?.room ?? null;
  useEffect(() => {
    const slot = runtime.get(BRIDGE_ROOM_TOKEN, () => ({ room: null }));
    slot.room = room;
    return () => {
      if (slot.room === room) slot.room = null;
    };
  }, [room, runtime]);

  useEffect(() => {
    const handle = (event: Event) => {
      const current = storeRef.current;
      const { detail } = event as BridgeEvent;
      if (!current || !detail?.request) return;
      detail.handled = true;
      const { dispatch, states } = current;
      let applied = 0;
      for (const intent of detail.request.intents) {
        const refusal = intentRefusal(intent, current.room, states);
        if (refusal) {
          detail.request.onError?.(refusal);
          continue;
        }
        applied += 1;
        switch (intent.type) {
          case 'timebox': {
            const timer = asTimer(states.timer);
            if (timer && timer.stages.length >= TIMER_STAGE_LIMIT) {
              detail.request.onError?.(
                `The session timer is full (${TIMER_STAGE_LIMIT} stages) — remove one first`,
              );
              break;
            }
            const id = newId();
            const minutes = Math.max(1, Math.min(180, Math.round(intent.minutes)));
            dispatch('timer', { type: 'addStage', id, name: intent.name.slice(0, 60), minutes });
            if (intent.start && timer) {
              dispatch('timer', { type: 'select', idx: timer.stages.length });
              dispatch('timer', { type: 'start' });
            }
            break;
          }
          case 'timer-plan': {
            const timer = asTimer(states.timer);
            const plan = intent.stages.slice(0, TIMER_STAGE_LIMIT);
            if (!timer || !plan.length) break;
            const clamp = (minutes: number) => Math.max(1, Math.min(180, Math.round(minutes)));
            const [first, ...rest] = plan;
            const [keep, ...drop] = timer.stages;
            if (keep) {
              dispatch('timer', {
                type: 'updateStage',
                id: keep.id,
                name: first!.name.slice(0, 60),
                minutes: clamp(first!.minutes),
              });
            }
            for (const stage of drop) dispatch('timer', { type: 'removeStage', id: stage.id });
            for (const stage of keep ? rest : plan)
              dispatch('timer', {
                type: 'addStage',
                id: newId(),
                name: stage.name.slice(0, 60),
                minutes: clamp(stage.minutes),
              });
            dispatch('timer', { type: 'select', idx: 0 });
            if (intent.stages.length > TIMER_STAGE_LIMIT)
              detail.request.onError?.(
                `Timer holds ${TIMER_STAGE_LIMIT} stages — the first ${TIMER_STAGE_LIMIT} were sent`,
              );
            break;
          }
          case 'note':
            dispatch('notes', {
              type: 'add',
              list: intent.list,
              id: newId(),
              text: intent.text.slice(0, 240),
              ...(intent.ownerName ? { ownerName: intent.ownerName } : {}),
            });
            break;
          case 'ask':
            dispatch('notes', {
              type: 'ask',
              id: newId(),
              questionId: null,
              text: intent.text.slice(0, 240),
            });
            break;
          case 'poll': {
            const template = POLL_TEMPLATES.find((item) => item.kind === intent.kind);
            const id = newId();
            dispatch('polls', {
              type: 'create',
              id,
              kind: intent.kind,
              question: intent.question,
              options: intent.options?.length ? intent.options : (template?.options ?? []),
              multi: intent.multi ?? template?.multi ?? false,
              anonymous: intent.anonymous ?? false,
            });
            dispatch('polls', { type: 'setActive', pollId: id });
            break;
          }
          case 'retro-card': {
            const retro = asRetro(states.retro);
            const wanted = intent.column?.toLocaleLowerCase();
            const column =
              retro?.columns.find((item) =>
                wanted ? item.title.toLocaleLowerCase().includes(wanted) : false,
              ) ?? retro?.columns[0];
            if (!column) break;
            dispatch('retro', {
              type: 'addCard',
              id: newId(),
              columnId: column.id,
              text: intent.text,
            });
            break;
          }
          case 'retro-action':
            dispatch('retro', {
              type: 'addAction',
              id: newId(),
              text: intent.text,
              ownerName: intent.ownerName ?? '',
            });
            break;
        }
      }
      if (detail.request.open && (applied || !detail.request.intents.length))
        openRef.current?.(detail.request.open);
    };
    window.addEventListener(EVENT, handle);
    return () => window.removeEventListener(EVENT, handle);
  }, []);

  return null;
}
