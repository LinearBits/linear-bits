/**
 * Retro board — columns of cards from everyone, dot voting, action items.
 * Phases: write (optionally blind) → vote → discuss. Authors and the host may
 * edit or remove a card; votes are capped per person and keyed by peer id.
 */
import { isRecord } from '@/lib/utils/isRecord';
import {
  cleanOptionalText,
  cleanText,
  clampInt,
  isFiniteNumber,
  isId,
  LOCAL_SELF_ID,
} from '../shared';
import type { ToolContext, ToolDef } from '../toolkitStore';
import { RETRO_ACCENTS, RETRO_TEMPLATES } from './retroTemplates';

export type RetroPhase = 'write' | 'vote' | 'discuss';

export interface RetroColumn {
  id: string;
  title: string;
  hint: string;
  accent: string;
}

export interface RetroCard {
  id: string;
  columnId: string;
  text: string;
  authorId: string;
  authorName: string;
  createdAt: number;
}

interface RetroActionItem {
  id: string;
  text: string;
  ownerName: string;
  done: boolean;
  createdAt: number;
  /** Who added it, so they can take it back (absent on older snapshots). */
  authorId?: string | undefined;
}

export interface RetroState {
  title: string;
  templateId: string;
  columns: RetroColumn[];
  cards: RetroCard[];
  phase: RetroPhase;
  blind: boolean;
  votesPerPerson: number;
  votes: Record<string, Record<string, number>>;
  actions: RetroActionItem[];
}

const DEFAULT_RETRO_TEMPLATE_ID = 'start-stop-continue';
export const MAX_RETRO_COLUMNS = 6;
const MAX_CARDS = 200;
// One person cannot fill the whole board.
const MAX_CARDS_EACH = 40;
const MAX_ACTIONS = 40;
const MAX_CARD_TEXT = 280;
const PHASES: RetroPhase[] = ['write', 'vote', 'discuss'];

function templateColumns(templateId: string): RetroColumn[] {
  const template =
    RETRO_TEMPLATES.find((item) => item.id === templateId) ??
    RETRO_TEMPLATES.find((item) => item.id === DEFAULT_RETRO_TEMPLATE_ID)!;
  return template.columns.map((column, index) => ({ ...column, id: `${template.id}-${index}` }));
}

/** Usable columns from stored or sent data: named, short enough, never more than fit. */
export function readRetroColumns(raw: unknown): Pick<RetroColumn, 'title' | 'hint'>[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .flatMap((column: Partial<RetroColumn> | null) => {
      const title = cleanText(column?.title, 40);
      return title ? [{ title, hint: cleanOptionalText(column?.hint, 120) }] : [];
    })
    .slice(0, MAX_RETRO_COLUMNS);
}

/**
 * Keep every card: a column swap must not silently delete anyone's input.
 * Cards stay in the same column position (first → first…), and columns that no
 * longer exist fold into the last one.
 */
function swapColumns(state: RetroState, templateId: string, columns: RetroColumn[]): RetroState {
  const last = columns[columns.length - 1]!.id;
  const cards = state.cards.map((card) => {
    const index = state.columns.findIndex((column) => column.id === card.columnId);
    return { ...card, columnId: columns[index]?.id ?? last };
  });
  return { ...state, templateId, columns, cards };
}

export function initialRetroState(): RetroState {
  return {
    title: 'Team retro',
    templateId: DEFAULT_RETRO_TEMPLATE_ID,
    columns: templateColumns(DEFAULT_RETRO_TEMPLATE_ID),
    cards: [],
    phase: 'write',
    blind: false,
    votesPerPerson: 3,
    votes: {},
    actions: [],
  };
}

function isColumn(value: unknown): value is RetroColumn {
  return (
    isRecord(value) &&
    isId(value.id) &&
    typeof value.title === 'string' &&
    typeof value.hint === 'string' &&
    typeof value.accent === 'string'
  );
}

function isCard(value: unknown): value is RetroCard {
  return (
    isRecord(value) &&
    isId(value.id) &&
    isId(value.columnId) &&
    typeof value.text === 'string' &&
    typeof value.authorId === 'string' &&
    typeof value.authorName === 'string' &&
    isFiniteNumber(value.createdAt)
  );
}

function isActionItem(value: unknown): value is RetroActionItem {
  return (
    isRecord(value) &&
    isId(value.id) &&
    typeof value.text === 'string' &&
    typeof value.ownerName === 'string' &&
    typeof value.done === 'boolean' &&
    isFiniteNumber(value.createdAt)
  );
}

function isRetroState(value: unknown): value is RetroState {
  return (
    isRecord(value) &&
    typeof value.title === 'string' &&
    typeof value.templateId === 'string' &&
    Array.isArray(value.columns) &&
    value.columns.length > 0 &&
    value.columns.every(isColumn) &&
    Array.isArray(value.cards) &&
    value.cards.every(isCard) &&
    PHASES.includes(value.phase as RetroPhase) &&
    typeof value.blind === 'boolean' &&
    isFiniteNumber(value.votesPerPerson) &&
    isRecord(value.votes) &&
    Array.isArray(value.actions) &&
    value.actions.every(isActionItem)
  );
}

export type RetroAction =
  | { type: 'addCard'; id: string; columnId: string; text: string }
  | { type: 'editCard'; id: string; text: string }
  | { type: 'removeCard'; id: string }
  | { type: 'moveCard'; id: string; columnId: string }
  | { type: 'vote'; cardId: string }
  | { type: 'unvote'; cardId: string }
  | { type: 'setPhase'; phase: RetroPhase }
  | { type: 'setBlind'; blind: boolean }
  | { type: 'setTemplate'; templateId: string }
  /** Columns only this host has, so they travel with the action. */
  | { type: 'setColumns'; templateId: string; columns: Pick<RetroColumn, 'title' | 'hint'>[] }
  | { type: 'setVotesPerPerson'; count: number }
  | { type: 'setTitle'; title: string }
  | { type: 'addAction'; id: string; text: string; ownerName: string }
  | { type: 'toggleAction'; id: string }
  | { type: 'removeAction'; id: string }
  | { type: 'clearBoard' };

function isRetroAction(value: unknown): value is RetroAction {
  if (!isRecord(value) || typeof value.type !== 'string') return false;
  switch (value.type) {
    case 'addCard':
      return isId(value.id) && isId(value.columnId) && typeof value.text === 'string';
    case 'editCard':
      return isId(value.id) && typeof value.text === 'string';
    case 'removeCard':
    case 'toggleAction':
    case 'removeAction':
      return isId(value.id);
    case 'moveCard':
      return isId(value.id) && isId(value.columnId);
    case 'vote':
    case 'unvote':
      return isId(value.cardId);
    case 'setPhase':
      return PHASES.includes(value.phase as RetroPhase);
    case 'setBlind':
      return typeof value.blind === 'boolean';
    case 'setTemplate':
      return typeof value.templateId === 'string';
    case 'setColumns':
      return (
        isId(value.templateId) &&
        Array.isArray(value.columns) &&
        value.columns.every((column) => isRecord(column) && typeof column.title === 'string')
      );
    case 'setVotesPerPerson':
      return isFiniteNumber(value.count);
    case 'setTitle':
      return typeof value.title === 'string';
    case 'addAction':
      return (
        isId(value.id) && typeof value.text === 'string' && typeof value.ownerName === 'string'
      );
    case 'clearBoard':
      return true;
    default:
      return false;
  }
}

export function votesUsed(state: RetroState, peerId: string): number {
  return Object.values(state.votes[peerId] ?? {}).reduce((sum, n) => sum + n, 0);
}

export function cardVotes(state: RetroState, cardId: string): number {
  return Object.values(state.votes).reduce((sum, byCard) => sum + (byCard[cardId] ?? 0), 0);
}

function canTouchCard(card: RetroCard, ctx: ToolContext): boolean {
  return ctx.role === 'host' || card.authorId === ctx.fromId;
}

export function reduceRetro(state: RetroState, action: RetroAction, ctx: ToolContext): RetroState {
  const host = ctx.role === 'host';
  switch (action.type) {
    case 'addCard': {
      if (!host && state.phase !== 'write') return state;
      if (state.cards.length >= MAX_CARDS) return state;
      if (
        !host &&
        state.cards.filter((card) => card.authorId === ctx.fromId).length >= MAX_CARDS_EACH
      )
        return state;
      if (state.cards.some((card) => card.id === action.id)) return state;
      if (!state.columns.some((column) => column.id === action.columnId)) return state;
      const text = cleanText(action.text, MAX_CARD_TEXT);
      if (!text) return state;
      const card: RetroCard = {
        id: action.id,
        columnId: action.columnId,
        text,
        authorId: ctx.fromId,
        authorName: ctx.fromName,
        createdAt: ctx.now,
      };
      return { ...state, cards: [...state.cards, card] };
    }
    case 'editCard': {
      const text = cleanText(action.text, MAX_CARD_TEXT);
      if (!text) return state;
      const card = state.cards.find((item) => item.id === action.id);
      if (!card || !canTouchCard(card, ctx) || card.text === text) return state;
      // Votes were cast on these words: only the facilitator may reword them.
      // An empty card is one whose blind words never reached this host (it
      // took the room over mid-write): its author may always put them back.
      if (!host && card.text !== '' && cardVotes(state, card.id) > 0) return state;
      return {
        ...state,
        cards: state.cards.map((item) => (item.id === action.id ? { ...item, text } : item)),
      };
    }
    case 'removeCard': {
      const card = state.cards.find((item) => item.id === action.id);
      if (!card || !canTouchCard(card, ctx)) return state;
      const votes: RetroState['votes'] = {};
      for (const [peerId, byCard] of Object.entries(state.votes)) {
        const rest = { ...byCard };
        delete rest[action.id];
        votes[peerId] = rest;
      }
      return { ...state, cards: state.cards.filter((item) => item.id !== action.id), votes };
    }
    case 'moveCard': {
      const card = state.cards.find((item) => item.id === action.id);
      if (!card || !canTouchCard(card, ctx) || card.columnId === action.columnId) return state;
      if (!state.columns.some((column) => column.id === action.columnId)) return state;
      return {
        ...state,
        cards: state.cards.map((item) =>
          item.id === action.id ? { ...item, columnId: action.columnId } : item,
        ),
      };
    }
    case 'vote': {
      if (state.phase !== 'vote') return state;
      if (!state.cards.some((card) => card.id === action.cardId)) return state;
      if (votesUsed(state, ctx.fromId) >= state.votesPerPerson) return state;
      const mine = state.votes[ctx.fromId] ?? {};
      return {
        ...state,
        votes: {
          ...state.votes,
          [ctx.fromId]: { ...mine, [action.cardId]: (mine[action.cardId] ?? 0) + 1 },
        },
      };
    }
    case 'unvote': {
      if (state.phase !== 'vote') return state;
      const mine = state.votes[ctx.fromId] ?? {};
      const current = mine[action.cardId] ?? 0;
      if (current <= 0) return state;
      const next = { ...mine };
      if (current === 1) delete next[action.cardId];
      else next[action.cardId] = current - 1;
      return { ...state, votes: { ...state.votes, [ctx.fromId]: next } };
    }
    case 'setPhase':
      if (!host || state.phase === action.phase) return state;
      return { ...state, phase: action.phase };
    case 'setBlind':
      if (!host || state.blind === action.blind) return state;
      return { ...state, blind: action.blind };
    case 'setTemplate': {
      if (!host) return state;
      if (!RETRO_TEMPLATES.some((item) => item.id === action.templateId)) return state;
      if (action.templateId === state.templateId) return state;
      return swapColumns(state, action.templateId, templateColumns(action.templateId));
    }
    case 'setColumns': {
      if (!host) return state;
      const columns = readRetroColumns(action.columns).map((column, index) => ({
        ...column,
        id: `${action.templateId.slice(0, 48)}-${index}`,
        accent: RETRO_ACCENTS[index % RETRO_ACCENTS.length]!,
      }));
      return columns.length === 0 ? state : swapColumns(state, action.templateId, columns);
    }
    case 'setVotesPerPerson': {
      if (!host) return state;
      const count = clampInt(action.count, 1, 10);
      return count === state.votesPerPerson ? state : { ...state, votesPerPerson: count };
    }
    case 'setTitle': {
      if (!host) return state;
      const title = cleanText(action.title, 80) ?? 'Team retro';
      return title === state.title ? state : { ...state, title };
    }
    case 'addAction': {
      if (state.actions.length >= MAX_ACTIONS) return state;
      if (state.actions.some((item) => item.id === action.id)) return state;
      const text = cleanText(action.text, 200);
      if (!text) return state;
      const item: RetroActionItem = {
        id: action.id,
        text,
        ownerName: cleanText(action.ownerName, 40) ?? '',
        done: false,
        createdAt: ctx.now,
        authorId: ctx.fromId,
      };
      return { ...state, actions: [...state.actions, item] };
    }
    case 'toggleAction': {
      // Like edit and remove: the host or the item's author, not any guest.
      const target = state.actions.find((item) => item.id === action.id);
      if (!target || (!host && target.authorId !== ctx.fromId)) return state;
      return {
        ...state,
        actions: state.actions.map((item) =>
          item.id === action.id ? { ...item, done: !item.done } : item,
        ),
      };
    }
    case 'removeAction': {
      const target = state.actions.find((item) => item.id === action.id);
      if (!target || (!host && target.authorId !== ctx.fromId)) return state;
      const actions = state.actions.filter((item) => item.id !== action.id);
      return actions.length === state.actions.length ? state : { ...state, actions };
    }
    case 'clearBoard':
      if (!host) return state;
      return { ...state, cards: [], votes: {}, actions: [], phase: 'write' };
    default:
      return state;
  }
}

/**
 * A snapshot carried into a solo session keeps the cards but drops peer-keyed
 * votes: carried into the next room they would still count while that room's
 * peers (the same people, new ids) got fresh budgets. Only the local self's stay.
 */
function adoptRetro(state: RetroState): RetroState {
  const own = state.votes[LOCAL_SELF_ID];
  const peerVotes = Object.keys(state.votes).some((voter) => voter !== LOCAL_SELF_ID);
  const votes = peerVotes ? (own ? { [LOCAL_SELF_ID]: own } : {}) : state.votes;
  if (state.phase === 'write' && votes === state.votes) return state;
  return { ...state, votes, ...(state.phase === 'write' ? {} : { phase: 'discuss' as const }) };
}

export function retroToMarkdown(state: RetroState): string {
  const lines: string[] = [`# ${state.title}`, ''];
  for (const column of state.columns) {
    const cards = state.cards
      .filter((card) => card.columnId === column.id)
      .map((card) => ({ card, votes: cardVotes(state, card.id) }))
      .sort((a, b) => b.votes - a.votes || a.card.createdAt - b.card.createdAt);
    lines.push(`## ${column.title}`);
    if (cards.length === 0) lines.push('_Nothing here._');
    for (const { card, votes } of cards) {
      lines.push(
        `- ${card.text || '_(hidden)_'} — _${card.authorName}_${votes ? ` (${votes} ${votes === 1 ? 'vote' : 'votes'})` : ''}`,
      );
    }
    lines.push('');
  }
  lines.push('## Action items');
  if (state.actions.length === 0) lines.push('_None yet._');
  for (const item of state.actions) {
    lines.push(
      `- [${item.done ? 'x' : ' '}] ${item.text}${item.ownerName ? ` — @${item.ownerName}` : ''}`,
    );
  }
  return lines.join('\n').trimEnd();
}

/** True while cards are written blind: nobody reads anyone else's words yet. */
export function retroMasked(state: Pick<RetroState, 'blind' | 'phase'>): boolean {
  return state.blind && state.phase === 'write';
}

/** Blind writing reaches the room as card shells: column and author, no words. */
function publishRetro(state: RetroState): RetroState {
  if (!retroMasked(state)) return state;
  return { ...state, cards: state.cards.map((card) => ({ ...card, text: '' })) };
}

export const RETRO_TOOL: ToolDef<RetroState, RetroAction> = {
  slot: 'retro',
  initial: initialRetroState,
  isState: isRetroState,
  isAction: isRetroAction,
  reduce: reduceRetro,
  adopt: adoptRetro,
  publish: publishRetro,
};
