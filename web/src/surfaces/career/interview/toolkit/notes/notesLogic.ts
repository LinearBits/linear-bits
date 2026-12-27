/**
 * Session notes — agenda, decisions, action items, parking lot, and the log of
 * questions asked from the Question Bank. Everyone can add; authors and the
 * host can remove; the host reorders and clears.
 */
import { isRecord } from '@/lib/utils/isRecord';
import { cleanOptionalText, cleanText, isFiniteNumber, isId } from '../shared';
import type { ToolContext, ToolDef } from '../toolkitStore';

export type NotesList = 'agenda' | 'decisions' | 'actions' | 'parking';

interface NotesItem {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  createdAt: number;
  done: boolean;
  ownerName: string;
}

/** Question-bank ids are short slugs; a frame carrying more is refused. */
const MAX_QUESTION_ID = 120;

interface AskedQuestion {
  id: string;
  questionId: string | null;
  text: string;
  byName: string;
  /** Who logged it, so they can take it back (absent on older snapshots). */
  byId?: string | undefined;
  at: number;
}

export interface NotesState {
  agenda: NotesItem[];
  decisions: NotesItem[];
  actions: NotesItem[];
  parking: NotesItem[];
  asked: AskedQuestion[];
}

export const NOTES_LISTS: NotesList[] = ['agenda', 'decisions', 'actions', 'parking'];
const MAX_ITEMS = 60;
const MAX_ASKED = 80;
const MAX_TEXT = 240;

export function initialNotesState(): NotesState {
  return { agenda: [], decisions: [], actions: [], parking: [], asked: [] };
}

function isItem(value: unknown): value is NotesItem {
  return (
    isRecord(value) &&
    isId(value.id) &&
    typeof value.text === 'string' &&
    typeof value.authorId === 'string' &&
    typeof value.authorName === 'string' &&
    isFiniteNumber(value.createdAt) &&
    typeof value.done === 'boolean' &&
    typeof value.ownerName === 'string'
  );
}

function isAsked(value: unknown): value is AskedQuestion {
  return (
    isRecord(value) &&
    isId(value.id) &&
    (value.questionId === null || typeof value.questionId === 'string') &&
    typeof value.text === 'string' &&
    typeof value.byName === 'string' &&
    isFiniteNumber(value.at)
  );
}

function isNotesState(value: unknown): value is NotesState {
  return (
    isRecord(value) &&
    NOTES_LISTS.every(
      (list) => Array.isArray(value[list]) && (value[list] as unknown[]).every(isItem),
    ) &&
    Array.isArray(value.asked) &&
    value.asked.every(isAsked)
  );
}

export type NotesAction =
  | { type: 'add'; list: NotesList; id: string; text: string; ownerName?: string }
  | { type: 'edit'; list: NotesList; id: string; text: string }
  | { type: 'toggle'; list: NotesList; id: string }
  | { type: 'remove'; list: NotesList; id: string }
  | { type: 'move'; list: NotesList; id: string; direction: 'up' | 'down' }
  | { type: 'setOwner'; list: NotesList; id: string; ownerName: string }
  | { type: 'clear'; list: NotesList }
  | { type: 'ask'; id: string; questionId: string | null; text: string }
  | { type: 'unask'; id: string };

function isList(value: unknown): value is NotesList {
  return NOTES_LISTS.includes(value as NotesList);
}

function isNotesAction(value: unknown): value is NotesAction {
  if (!isRecord(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'add':
      return isList(value.list) && isId(value.id) && typeof value.text === 'string';
    case 'edit':
      return isList(value.list) && isId(value.id) && typeof value.text === 'string';
    case 'toggle':
    case 'remove':
      return isList(value.list) && isId(value.id);
    case 'move':
      return (
        isList(value.list) &&
        isId(value.id) &&
        (value.direction === 'up' || value.direction === 'down')
      );
    case 'setOwner':
      return isList(value.list) && isId(value.id) && typeof value.ownerName === 'string';
    case 'clear':
      return isList(value.list);
    case 'ask':
      return (
        isId(value.id) &&
        (value.questionId === null ||
          (typeof value.questionId === 'string' && value.questionId.length <= MAX_QUESTION_ID)) &&
        typeof value.text === 'string'
      );
    case 'unask':
      return isId(value.id);
    default:
      return false;
  }
}

function withList(state: NotesState, list: NotesList, items: NotesItem[]): NotesState {
  return state[list] === items ? state : { ...state, [list]: items };
}

export function reduceNotes(state: NotesState, action: NotesAction, ctx: ToolContext): NotesState {
  const host = ctx.role === 'host';
  switch (action.type) {
    case 'add': {
      const items = state[action.list];
      if (items.length >= MAX_ITEMS || items.some((item) => item.id === action.id)) return state;
      const text = cleanText(action.text, MAX_TEXT);
      if (!text) return state;
      const item: NotesItem = {
        id: action.id,
        text,
        authorId: ctx.fromId,
        authorName: ctx.fromName,
        createdAt: ctx.now,
        done: false,
        ownerName: cleanOptionalText(action.ownerName, 40),
      };
      return withList(state, action.list, [...items, item]);
    }
    case 'edit': {
      const text = cleanText(action.text, MAX_TEXT);
      if (!text) return state;
      const items = state[action.list];
      const item = items.find((entry) => entry.id === action.id);
      if (!item || (!host && item.authorId !== ctx.fromId) || item.text === text) return state;
      return withList(
        state,
        action.list,
        items.map((entry) => (entry.id === action.id ? { ...entry, text } : entry)),
      );
    }
    case 'toggle': {
      const items = state[action.list];
      if (!items.some((entry) => entry.id === action.id)) return state;
      return withList(
        state,
        action.list,
        items.map((entry) => (entry.id === action.id ? { ...entry, done: !entry.done } : entry)),
      );
    }
    case 'remove': {
      const items = state[action.list];
      const item = items.find((entry) => entry.id === action.id);
      if (!item || (!host && item.authorId !== ctx.fromId)) return state;
      return withList(
        state,
        action.list,
        items.filter((entry) => entry.id !== action.id),
      );
    }
    case 'move': {
      if (!host) return state;
      const items = state[action.list];
      const index = items.findIndex((entry) => entry.id === action.id);
      const target = action.direction === 'up' ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= items.length) return state;
      const next = [...items];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved!);
      return withList(state, action.list, next);
    }
    case 'setOwner': {
      const items = state[action.list];
      const ownerName = cleanOptionalText(action.ownerName, 40);
      const item = items.find((entry) => entry.id === action.id);
      if (!item || item.ownerName === ownerName) return state;
      return withList(
        state,
        action.list,
        items.map((entry) => (entry.id === action.id ? { ...entry, ownerName } : entry)),
      );
    }
    case 'clear':
      if (!host || state[action.list].length === 0) return state;
      return withList(state, action.list, []);
    case 'ask': {
      if (state.asked.some((entry) => entry.id === action.id)) return state;
      const text = cleanText(action.text, 400);
      if (!text) return state;
      const entry: AskedQuestion = {
        id: action.id,
        questionId: action.questionId,
        text,
        byName: ctx.fromName,
        byId: ctx.fromId,
        at: ctx.now,
      };
      return { ...state, asked: [...state.asked, entry].slice(-MAX_ASKED) };
    }
    case 'unask': {
      const entry = state.asked.find((item) => item.id === action.id);
      if (!entry || (!host && entry.byId !== ctx.fromId)) return state;
      const asked = state.asked.filter((item) => item.id !== action.id);
      return asked.length === state.asked.length ? state : { ...state, asked };
    }
    default:
      return state;
  }
}

export const NOTES_LIST_META: Record<
  NotesList,
  { title: string; hint: string; checkable: boolean; owners: boolean }
> = {
  agenda: { title: 'Agenda', hint: 'What we will cover, in order', checkable: true, owners: false },
  decisions: {
    title: 'Decisions',
    hint: 'What we agreed and why',
    checkable: false,
    owners: false,
  },
  actions: { title: 'Action items', hint: 'Who does what next', checkable: true, owners: true },
  parking: {
    title: 'Parking lot',
    hint: 'Good questions for later',
    checkable: false,
    owners: false,
  },
};

export function notesToMarkdown(state: NotesState, title = 'Session notes'): string {
  const lines: string[] = [`# ${title}`, ''];
  for (const list of NOTES_LISTS) {
    const meta = NOTES_LIST_META[list];
    lines.push(`## ${meta.title}`);
    const items = state[list];
    if (items.length === 0) lines.push('_None._');
    for (const item of items) {
      const box = meta.checkable ? `[${item.done ? 'x' : ' '}] ` : '';
      const owner = item.ownerName ? ` — @${item.ownerName}` : '';
      lines.push(`- ${box}${item.text}${owner}`);
    }
    lines.push('');
  }
  lines.push('## Questions asked');
  if (state.asked.length === 0) lines.push('_None._');
  for (const entry of state.asked) {
    lines.push(`- ${entry.text} — _${entry.byName}_`);
  }
  return lines.join('\n').trimEnd();
}

export const NOTES_TOOL: ToolDef<NotesState, NotesAction> = {
  slot: 'notes',
  initial: initialNotesState,
  isState: isNotesState,
  isAction: isNotesAction,
  reduce: reduceNotes,
};
