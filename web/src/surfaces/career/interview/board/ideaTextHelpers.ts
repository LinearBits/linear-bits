import { useEffect, useState } from 'react';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  checklistOf,
  checklistProgress,
  toggleChecklistBlocks,
  toggleChecklistLines,
  toggleChecklistRich,
} from './ideaChecklist';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeBodyProps } from './ideaNodeTypes';

export const MAX_OPTIONS = 6;
export const CHECK_LINE = /^\s*(?:[-*]\s*)?\[( |x|X)\]/;
/** The options box's ceiling (Settings and the card editor alike). */
export const OPTIONS_TEXT_LIMIT = MAX_OPTIONS * 120;

/** Decision options live in `meta.options` (newline separated) so the rich body stays the rationale. */
export function decisionOptions(note: Pick<IdeaNote, 'meta'>): string[] {
  const raw = note.meta.options;
  if (typeof raw !== 'string') return [];
  // Only what a writer can store is read, so a peer's 16k of short lines stays cheap.
  const options: string[] = [];
  const seen = new Set<string>();
  for (const line of raw.slice(0, OPTIONS_TEXT_LIMIT).split('\n')) {
    const option = line.trim();
    const key = option.toLocaleLowerCase();
    if (!option || seen.has(key)) continue;
    seen.add(key);
    options.push(option);
    if (options.length >= MAX_OPTIONS) break;
  }
  return options;
}

/** The chosen option; never longer than an option can be. */
export function decisionChoice(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.choice === 'string' ? note.meta.choice.slice(0, OPTIONS_TEXT_LIMIT) : '';
}

export function decidedAtOf(note: Pick<IdeaNote, 'meta'>): number | null {
  const at = note.meta.decidedAt;
  // Past 8.64e15 `Date` is invalid and `toISOString` throws, taking the card down for the room.
  return typeof at === 'number' && Number.isFinite(at) && at > 0 && at <= 8.64e15 ? at : null;
}

const decidedDateFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
});

/** "Decided just now", "Decided 3m ago", "Decided 2h ago", "Decided 4d ago", else the date. */
export function decidedAgo(at: number, now: number): string {
  const minutes = Math.floor(Math.max(0, now - at) / 60_000);
  if (minutes < 1) return 'Decided just now';
  if (minutes < 60) return `Decided ${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Decided ${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `Decided ${days}d ago`;
  return `Decided ${decidedDateFormatter.format(at)}`;
}

// Single shared minute clock across all decision cards in a runtime.
interface MinuteClockService {
  subscribe: (listener: (now: number) => void) => () => void;
}

const MINUTE_CLOCK_TOKEN = createRuntimeToken<MinuteClockService>('career/idea-minute-clock');

function createMinuteClockService(runtime: AppRuntime): MinuteClockService {
  const listeners = new Set<(now: number) => void>();
  let timer: number | null = null;
  const stop = () => {
    if (timer !== null && typeof window !== 'undefined') {
      window.clearInterval(timer);
      timer = null;
    }
  };
  runtime.onAccountReset(() => {
    listeners.clear();
    stop();
  });
  return {
    subscribe: (listener) => {
      listeners.add(listener);
      if (timer === null && typeof window !== 'undefined') {
        timer = window.setInterval(() => {
          if (typeof document !== 'undefined' && document.hidden) return;
          const now = Date.now();
          for (const cb of listeners) cb(now);
        }, 60_000);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) stop();
      };
    },
  };
}

/** Clock for relative times; ticks once a minute while `active` (shared timer). */
export function useMinuteClock(active: boolean): number {
  const runtime = useAppRuntime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const clock = runtime.get(MINUTE_CLOCK_TOKEN, createMinuteClockService);
    return clock.subscribe(setNow);
  }, [active, runtime]);
  return now;
}

/**
 * Options written as the decision's list; a choice edited away reopens the
 * decision. `keepChoice` defers that check while the list is still being typed.
 */
export function writeDecisionOptions(
  { note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>,
  raw: string,
  { keepChoice = false }: { keepChoice?: boolean } = {},
): void {
  const options = decisionOptions({ meta: { options: raw.slice(0, OPTIONS_TEXT_LIMIT) } });
  const choice = decisionChoice(note);
  const stale = !keepChoice && !!choice && !options.includes(choice);
  board.setNoteMeta(note.id, {
    options: options.join('\n'),
    ...(stale ? { choice: null, decidedAt: null } : {}),
  });
  if (stale) board.updateNote(note.id, { status: 'open' });
}

/** A choice no longer among the options decides nothing: reopen the decision. */
export function reconcileDecisionChoice({
  note,
  board,
}: Pick<IdeaNodeBodyProps, 'note' | 'board'>): void {
  const choice = decisionChoice(note);
  if (!board.canEdit || !choice || decisionOptions(note).includes(choice)) return;
  board.setNoteMeta(note.id, { choice: null, decidedAt: null });
  board.updateNote(note.id, { status: 'open' });
}

// ---- display settings (every text kind) ----

export type TextSize = 'sm' | 'md' | 'lg';
export type TextAlign = 'left' | 'center';

export function textSizeOf(note: Pick<IdeaNote, 'meta'>): TextSize {
  return note.meta.textSize === 'sm' || note.meta.textSize === 'lg' ? note.meta.textSize : 'md';
}

export function textAlignOf(note: Pick<IdeaNote, 'meta'>): TextAlign {
  return note.meta.align === 'center' ? 'center' : 'left';
}

/** Block-editor content that is more than the legacy projection of a plain body. */
export function hasBlockContent(note: Pick<IdeaNote, 'blocksJson' | 'rich'>): boolean {
  if (note.rich) return false;
  try {
    const parsed = JSON.parse(note.blocksJson || '[]') as { id?: unknown }[];
    return (
      Array.isArray(parsed) &&
      parsed.length > 0 &&
      !parsed.every((block) => typeof block.id === 'string' && /-legacy-\d+$/.test(block.id))
    );
  } catch {
    return false;
  }
}

export function bodyLines(note: Pick<IdeaNote, 'body'>): string[] {
  return note.body
    .split('\n')
    .map((line) => line.replace(/^\s*([-*•]|\d+[.)]|\[[ x]\])\s*/i, '').trim())
    .filter(Boolean);
}

/** Flip one checklist item (or all of them); the card's status follows the progress. */
export function setChecklist(
  { note, board }: Pick<IdeaNodeBodyProps, 'note' | 'board'>,
  id: string | null,
  all?: boolean,
) {
  if (!board.canEdit) return;
  const list = checklistOf(note);
  board.checkpoint();
  if (list.source === 'draft')
    board.updateNoteRich(note.id, toggleChecklistRich(note.rich, id, all));
  else if (list.source === 'blocks')
    board.updateNoteBlocks(
      note.id,
      toggleChecklistBlocks(note.blocksJson, id, all),
      note.blocksJson,
    );
  else board.updateNote(note.id, { body: toggleChecklistLines(note.body, id, all) });
  const next = list.items.map((item) =>
    id === null || item.id === id ? { ...item, checked: all ?? !item.checked } : item,
  );
  const { done, total } = checklistProgress(next);
  const status =
    done === total
      ? 'done'
      : done > 0
        ? 'working'
        : note.status === 'done'
          ? 'working'
          : note.status;
  if (status !== note.status) board.updateNote(note.id, { status });
}
