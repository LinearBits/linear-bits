import * as Y from 'yjs';
import { plainTextFromBlocks } from '@linearbits/block-editor/serialize';
import type { Block } from '@linearbits/block-editor/types';
import { LINK_PATHS, type IdeaLinkPath } from './ideaBoardGeometry';

export type IdeaColor = 'sun' | 'sky' | 'mint' | 'rose' | 'lavender' | 'amber';
export type IdeaKind =
  | 'idea'
  | 'problem'
  | 'room'
  | 'question'
  | 'decision'
  | 'code'
  | 'whiteboard'
  | 'image'
  | 'metric'
  | 'interview'
  | 'tool'
  | 'app'
  /** A page in the block editor (headings, lists, code, checklists). */
  | 'doc'
  /** A problem's live replay (the Studio animation) playing on the board. */
  | 'animation'
  | 'ds-visualizer'
  | 'trace-table'
  | 'complexity-calc'
  | 'recursion-tree'
  | 'pattern-archetype'
  | 'test-matrix'
  | 'scene-link'
  | 'dojo-mini'
  /** The code a problem's replay walks, its current line lit (study canvas). */
  | 'anim-code'
  /** A problem's similar problems, as a compact list. */
  | 'similar'
  /** A problem's doodle explainer, step by step. */
  | 'doodle'
  /** An interactive topic simulator unit from the Simulator Stack. */
  | 'simulator'
  /** A problem in a study canvas's similarity tree: room, code or problem view. */
  | 'problem-tree';
export type IdeaStatus = 'open' | 'working' | 'done';
/** Flowchart silhouettes for text cards (idea / question / decision). */
export type IdeaShape =
  | 'card'
  | 'pill'
  | 'circle'
  | 'diamond'
  | 'hexagon'
  | 'cylinder'
  | 'parallelogram';
export type IdeaLinkColor = 'accent' | 'ink' | IdeaColor;
export type IdeaLinkDash = 'solid' | 'dashed' | 'dotted';
/** Which ends carry an arrowhead. */
export type IdeaLinkMarker = 'end' | 'both' | 'none';
/** What a connection means; drives its default colour, marker and badge wording. */
export type IdeaLinkRelation =
  | 'none'
  | 'leads'
  | 'supports'
  | 'blocks'
  | 'answers'
  | 'depends'
  | 'recurse'
  | 'branch'
  | 'memoize';
export const IDEA_LINK_RELATIONS: readonly IdeaLinkRelation[] = [
  'none',
  'leads',
  'supports',
  'blocks',
  'answers',
  'depends',
  'recurse',
  'branch',
  'memoize',
];
export interface IdeaLinkStyle {
  path: IdeaLinkPath;
  color: IdeaLinkColor;
  dash: IdeaLinkDash;
  marker: IdeaLinkMarker;
  animated: boolean;
  /** Signed strength −1…1 (correlation / confidence), shown as a badge; null = none. */
  weight: number | null;
  relation: IdeaLinkRelation;
}
const DEFAULT_LINK_STYLE: IdeaLinkStyle = {
  path: 'bezier',
  color: 'accent',
  dash: 'solid',
  marker: 'end',
  animated: false,
  weight: null,
  relation: 'none',
};
const IDEA_SHAPES: readonly IdeaShape[] = [
  'card',
  'pill',
  'circle',
  'diamond',
  'hexagon',
  'cylinder',
  'parallelogram',
];

/** Small per-kind settings (sketch pen, image fit, chosen option…), synced with the card. */
export type IdeaNoteMeta = Record<string, string | number | boolean>;
export type IdeaNoteMetaPatch = Record<string, string | number | boolean | null>;

export interface IdeaNotePreset {
  kind?: IdeaKind | undefined;
  title?: string | undefined;
  body?: string | undefined;
  /** Structured block-editor page JSON for `doc` presets. */
  blocksJson?: string | undefined;
  color?: IdeaColor | undefined;
  referenceId?: string | undefined;
  palaceId?: string | undefined;
  language?: string | undefined;
  tags?: string[] | undefined;
  shape?: IdeaShape | undefined;
  width?: number | undefined;
  height?: number | undefined;
  meta?: IdeaNoteMeta | undefined;
  media?: string | undefined;
  strokes?: string[] | undefined;
  /** Draft.js raw content for text cards; `body` is derived from it when given. */
  rich?: string | undefined;
}

export interface IdeaNote {
  id: string;
  title: string;
  /** Plain text: typed directly, or the mirror of `rich` / the doc blocks. */
  body: string;
  /** Block-editor content (doc cards; older text cards edited in the block editor). */
  blocksJson: string;
  /** Draft.js raw content (`{blocks, entityMap}` JSON) for idea / question / decision cards. */
  rich: string;
  color: IdeaColor;
  kind: IdeaKind;
  status: IdeaStatus;
  assignee: string;
  tags: string[];
  priority: boolean;
  votes: string[];
  referenceId: string;
  palaceId: string;
  /** Code cards only — older boards kept it in `referenceId`. */
  language: string;
  shape: IdeaShape;
  /** Per-kind settings; see `IdeaNoteMeta`. */
  meta: IdeaNoteMeta;
  /** Image cards: a data URL or https URL, kept out of `body` (which is capped for text). */
  media: string;
  /** Sketch cards: one encoded stroke per entry (`color|size|x,y x,y…`, normalised 0–1000). */
  strokes: string[];
  x: number;
  y: number;
  width?: number | undefined;
  height?: number | undefined;
  sectionId: string | null;
  /** The board page it is on (`ideaBoardPages.ts`); absent on the first page. */
  page?: string | undefined;
  author: string;
  createdAt: number;
  /** Set only on this viewer's local layer (never in the shared doc); see ideaBoardPrivateLayer. */
  visibility?: IdeaVisibility | undefined;
}

/** A local-layer item: only this person ('private') or the host ('host'), never synced. */
export type IdeaVisibility = 'private' | 'host';

export interface IdeaSection {
  id: string;
  title: string;
  color: IdeaColor;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Folded to its header; member cards hide and their links attach to the frame. */
  collapsed: boolean;
  /** Cards fanned into a deck, each header showing; display-only (positions are kept). */
  stacked?: boolean | undefined;
  /** Short phase tag on the frame ("Input data", "Coding"…). */
  label: string;
  /** A sentence or two under the title. */
  description: string;
  /** The board page it is on; absent on the first page. */
  page?: string | undefined;
  createdAt: number;
  visibility?: IdeaVisibility | undefined;
}

export interface IdeaLink extends IdeaLinkStyle {
  id: string;
  source: string;
  target: string;
  label: string;
  visibility?: IdeaVisibility | undefined;
}

export interface IdeaBoardSnapshot {
  notes: IdeaNote[];
  sections: IdeaSection[];
  links: IdeaLink[];
  timerEndsAt: number | null;
}

export const EMPTY_IDEA_BOARD: IdeaBoardSnapshot = {
  notes: [],
  sections: [],
  links: [],
  timerEndsAt: null,
};
const COLORS: readonly IdeaColor[] = ['sun', 'sky', 'mint', 'rose', 'lavender', 'amber'];
const KINDS: readonly IdeaKind[] = [
  'idea',
  'problem',
  'room',
  'question',
  'decision',
  'code',
  'whiteboard',
  'image',
  'metric',
  'interview',
  'tool',
  'app',
  'doc',
  'animation',
  'ds-visualizer',
  'trace-table',
  'complexity-calc',
  'recursion-tree',
  'pattern-archetype',
  'test-matrix',
  'scene-link',
  'dojo-mini',
  'anim-code',
  'similar',
  'doodle',
  'simulator',
  'problem-tree',
];
const STATUSES: readonly IdeaStatus[] = ['open', 'working', 'done'];
export const LINK_COLORS: readonly IdeaLinkColor[] = ['accent', 'ink', ...COLORS];
export const shape = (value: unknown): IdeaShape =>
  IDEA_SHAPES.includes(value as IdeaShape) ? (value as IdeaShape) : 'card';
export const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  allowed.includes(value as T) ? (value as T) : fallback;
export function linkStyle(item: Y.Map<unknown>): IdeaLinkStyle {
  return {
    path: pick(item.get('path'), LINK_PATHS, DEFAULT_LINK_STYLE.path),
    color: pick(item.get('color'), LINK_COLORS, DEFAULT_LINK_STYLE.color),
    dash: pick(item.get('dash'), ['solid', 'dashed', 'dotted'] as const, 'solid'),
    marker: pick(item.get('marker'), ['end', 'both', 'none'] as const, 'end'),
    animated: item.get('animated') === true,
    weight: linkWeight(item.get('weight')),
    relation: pick(item.get('relation'), IDEA_LINK_RELATIONS, 'none'),
  };
}
export function linkWeight(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(Math.max(-1, Math.min(1, value)) * 1000) / 1000;
}
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? `idea-${Date.now()}-${Math.random().toString(36).slice(2)}`;
let lastStamp = 0;
export const stamp = () => {
  const now = Date.now();
  lastStamp = now > lastStamp ? now : lastStamp + 1;
  return lastStamp;
};
export const finite = (value: unknown, fallback = 0) =>
  Number.isFinite(Number(value)) ? Math.max(-10000, Math.min(10000, Number(value))) : fallback;
/** The smallest width or height a card is stored at (any kind). */
export const IDEA_CARD_MIN_SIZE = 80;
export const cardSize = (value: unknown): number | undefined => {
  const size = finite(value, 0);
  return size > 0 ? Math.max(IDEA_CARD_MIN_SIZE, Math.min(2000, size)) : undefined;
};
const timestamp = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0);
export const color = (value: unknown): IdeaColor =>
  COLORS.includes(value as IdeaColor) ? (value as IdeaColor) : 'sun';
export const kind = (value: unknown): IdeaKind =>
  KINDS.includes(value as IdeaKind) ? (value as IdeaKind) : 'idea';
export const status = (value: unknown): IdeaStatus =>
  STATUSES.includes(value as IdeaStatus) ? (value as IdeaStatus) : 'open';
export const parseIdeaTags = (value: string): string[] => {
  const raw = value.split(',');
  const result: string[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < raw.length; i++) {
    const tag = raw[i]!.trim().slice(0, 24);
    if (!tag) continue;
    const lower = tag.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(tag);
    if (result.length === 6) break;
  }
  return result;
};
const ordered = <T extends { id: string; createdAt?: number }>(items: T[]) =>
  items.sort((a, b) => {
    const diff = (a.createdAt ?? 0) - (b.createdAt ?? 0);
    if (diff !== 0) return diff;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });

/** Cards per room document, across all its pages. */
export const IDEA_NOTE_LIMIT = 600;
export const IDEA_SECTION_LIMIT = 120;
/** Longest card or section title, in UTF-16 units (inputs use it as maxLength). */
export const IDEA_TITLE_LIMIT = 100;
/** Longest section phase tag. */
export const IDEA_SECTION_LABEL_LIMIT = 32;
const META_KEYS = 24;
export const IDEA_META_VALUE_LIMIT = 16_000;
const META_KEY = /^[a-zA-Z][\w-]{0,31}$/;
const ROW_FLAG_KEY = /^row-[\w-]{1,27}$/;
const ROW_FLAGS = 64;
const ROW_VALUE_LIMIT = 2000;

function rowValue(value: unknown): boolean | string | undefined {
  if (typeof value === 'boolean') return value;
  return typeof value === 'string' && value.length <= ROW_VALUE_LIMIT ? value : undefined;
}

/** Whether `key` is a row key (its own cap and value rules, outside `META_KEYS`). */
export function isIdeaRowKey(key: string): boolean {
  return ROW_FLAG_KEY.test(key);
}

/** A row key's value as stored, or undefined when it may not hold this one. */
export function ideaRowValue(value: unknown): boolean | string | undefined {
  return rowValue(value);
}

/** Row keys per card (the share and clipboard copies keep the same cap). */
export const IDEA_ROW_KEYS = ROW_FLAGS;

/** The meta key holding row `rowId`'s value, or null when the id cannot name one. */
export function ideaRowFlagKey(rowId: string): string | null {
  const key = `row-${rowId}`;
  return ROW_FLAG_KEY.test(key) ? key : null;
}
/** Images are downscaled before upload; this caps a pasted data URL at ~1.2 MB. */
export const IDEA_MEDIA_LIMIT = 1_600_000;
export const IDEA_STROKE_LIMIT = 400;
/** A Draft.js raw document for a sticky; long notes belong in a doc card. */
export const IDEA_RICH_LIMIT = 40_000;
export const IDEA_PAGE_LIMIT = 6_000_000;
const IDEA_PAGE_READ_LIMIT = 4 * IDEA_PAGE_LIMIT;
/** Card reference ids (problem, room, palace…) are written cut to this. */
export const REF_ID_LIMIT = 160;
const STROKE_TEXT_LIMIT = 12_000;
/** Text kinds keep short bodies; code cards hold a real solution. */
export function ideaBodyLimit(noteKind: IdeaKind): number {
  return noteKind === 'code' ? 20_000 : 4000;
}

function metaValue(value: unknown): string | number | boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (typeof value === 'string') return value.length > IDEA_META_VALUE_LIMIT ? undefined : value;
  return undefined;
}

export function readMeta(value: unknown): IdeaNoteMeta {
  if (!(value instanceof Y.Map)) return {};
  const meta: IdeaNoteMeta = {};
  let count = 0;
  let flags = 0;
  for (const [key, raw] of (value as Y.Map<unknown>).entries()) {
    if (ROW_FLAG_KEY.test(key)) {
      const value = rowValue(raw);
      if (flags >= ROW_FLAGS || value === undefined) continue;
      meta[key] = value;
      flags++;
      continue;
    }
    if (count >= META_KEYS || !META_KEY.test(key)) continue;
    const next = metaValue(raw);
    if (next === undefined) continue;
    meta[key] = next;
    count++;
  }
  return meta;
}

export function writeMeta(note: Y.Map<unknown>, patch: IdeaNoteMetaPatch): void {
  let meta = note.get('meta');
  if (!(meta instanceof Y.Map)) {
    meta = new Y.Map<unknown>();
    note.set('meta', meta);
  }
  const target = meta as Y.Map<unknown>;
  const counts = () => {
    let flags = 0;
    for (const key of target.keys()) if (ROW_FLAG_KEY.test(key)) flags++;
    return { flags, others: target.size - flags };
  };
  for (const [key, raw] of Object.entries(patch)) {
    if (!META_KEY.test(key)) continue;
    if (raw === null) {
      target.delete(key);
      continue;
    }
    const flag = ROW_FLAG_KEY.test(key);
    const next = flag ? rowValue(raw) : metaValue(raw);
    if (next === undefined || target.get(key) === next) continue;
    if (!target.has(key)) {
      const { flags, others } = counts();
      if (flag ? flags >= ROW_FLAGS : others >= META_KEYS) continue;
    }
    target.set(key, next);
  }
}

export function safeMedia(value: unknown): string {
  if (typeof value !== 'string') return '';
  const media = value.trim();
  if (media.length > IDEA_MEDIA_LIMIT) return '';
  return /^data:image\/(png|jpeg|webp|gif);base64,/.test(media) || /^https:\/\//.test(media)
    ? media
    : '';
}

function peerText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function refId(value: unknown): string {
  return typeof value === 'string' && value.length <= REF_ID_LIMIT ? value : '';
}

/** `color|size|x,y x,y …` with points in a 0–1000 box, so a resized sketch scales. */
export function isIdeaStroke(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= STROKE_TEXT_LIMIT &&
    /^#[0-9a-fA-F]{3,8}\|\d{1,2}(\.\d+)?(\|[a-z]+)?\|-?\d+,-?\d+( -?\d+,-?\d+)*$/.test(value)
  );
}

function readStrokes(item: Y.Map<unknown>): string[] {
  const strokes = item.get('strokes');
  return strokes instanceof Y.Array
    ? (strokes as Y.Array<unknown>).toArray().filter(isIdeaStroke)
    : [];
}

/**
 * Whether a card holds a page of its own: without one, `blocksJson` is its
 * body read as paragraphs.
 */
export function ideaNoteHasPage(note: Pick<IdeaNote, 'id' | 'body' | 'blocksJson'>): boolean {
  return !!note.blocksJson && note.blocksJson !== JSON.stringify(legacyBlocks(note.id, note.body));
}

function legacyBlocks(id: string, body: string): Block[] {
  return (body ? body.split('\n') : ['']).map((line, index) => ({
    id: `${id}-legacy-${index}`,
    type: 'paragraph',
    content: line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'),
  }));
}

export function peerJson(value: unknown): string | null {
  try {
    return JSON.stringify(value);
  } catch {
    return null;
  }
}

export function noteBlocks(note: Y.Map<unknown>, id: string, body: string): Block[] {
  const blocks = note.get('blocks');
  const order = note.get('blockOrder');
  if (!(blocks instanceof Y.Map) || !(order instanceof Y.Array)) return legacyBlocks(id, body);
  let budget = IDEA_PAGE_READ_LIMIT - 1;
  const result = (order as Y.Array<string>).toArray().flatMap((blockId) => {
    const entry = (blocks as Y.Map<unknown>).get(blockId);
    if (!(entry instanceof Y.Map)) return [];
    const content = entry.get('content');
    const block = {
      id: blockId,
      type: peerText(entry.get('type')) || 'paragraph',
      content: content instanceof Y.Text ? content.toString() : '',
      props: (entry.get('props') as Record<string, unknown> | undefined) ?? {},
    };
    let json = peerJson(block);
    if (json === null) {
      block.props = {};
      json = JSON.stringify(block);
    }
    if (json.length + 1 > budget) return [];
    budget -= json.length + 1;
    return [block];
  });
  return result.length ? result : legacyBlocks(id, body);
}

export function ideaBoardMaps(doc: Y.Doc) {
  return {
    notes: doc.getMap<Y.Map<unknown>>('idea-board-notes-v1'),
    sections: doc.getMap<Y.Map<unknown>>('idea-board-sections-v1'),
    links: doc.getMap<Y.Map<unknown>>('idea-board-links-v1'),
    session: doc.getMap<unknown>('idea-board-session-v1'),
  };
}

export interface IdeaBoardReadCache {
  notes: WeakMap<Y.Map<unknown>, IdeaNote>;
  sections: WeakMap<Y.Map<unknown>, IdeaSection>;
  links: WeakMap<Y.Map<unknown>, IdeaLink>;
}

export function createIdeaBoardReadCache(): IdeaBoardReadCache {
  return { notes: new WeakMap(), sections: new WeakMap(), links: new WeakMap() };
}

/** Forget every cached item an observed change reached (the item itself or anything inside it). */
export function invalidateIdeaBoardCache(
  cache: IdeaBoardReadCache,
  doc: Y.Doc,
  events: readonly Y.YEvent<Y.AbstractType<unknown>>[],
): void {
  const maps = ideaBoardMaps(doc);
  for (const event of events) {
    let type: Y.AbstractType<unknown> | null = event.target;
    while (type?._item) {
      const parent = type._item.parent as Y.AbstractType<unknown> | null;
      if (parent === maps.notes || parent === maps.sections || parent === maps.links) {
        const item = type as Y.Map<unknown>;
        cache.notes.delete(item);
        cache.sections.delete(item);
        cache.links.delete(item);
        break;
      }
      type = parent;
    }
  }
}

/** `meta.lock` (see `LOCK_META_KEY` in ideaBoardNavigation): the card does not move or resize. */
export function isLockedItem(note: Y.Map<unknown>): boolean {
  const meta = note.get('meta');
  return meta instanceof Y.Map && meta.get('lock') === true;
}

function pageField(item: Y.Map<unknown>): { page?: string } {
  const page = item.get('page');
  return typeof page === 'string' && page && page !== 'main' ? { page } : {};
}

function readNoteItem(item: Y.Map<unknown>, id: string): IdeaNote | null {
  const title = item.get('title');
  const body = item.get('body');
  if (!(title instanceof Y.Text) || !(body instanceof Y.Text)) return null;
  const blocks = noteBlocks(item, id, body.toString());
  const noteKind = kind(item.get('kind'));
  const rich =
    noteKind !== 'code' &&
    item.get('blocks') instanceof Y.Map &&
    item.get('blockOrder') instanceof Y.Array;
  const referenceId = refId(item.get('referenceId'));
  return {
    id,
    title: title.toString(),
    body: rich ? plainTextFromBlocks(JSON.stringify(blocks)).slice(0, 4000) : body.toString(),
    blocksJson: JSON.stringify(blocks),
    rich: item.get('rich') instanceof Y.Text ? (item.get('rich') as Y.Text).toString() : '',
    color: color(item.get('color')),
    kind: noteKind,
    status: status(item.get('status')),
    assignee:
      item.get('assignee') instanceof Y.Text ? (item.get('assignee') as Y.Text).toString() : '',
    tags:
      item.get('tags') instanceof Y.Text
        ? parseIdeaTags((item.get('tags') as Y.Text).toString())
        : [],
    priority: item.get('priority') === true,
    votes:
      item.get('votes') instanceof Y.Map
        ? [...(item.get('votes') as Y.Map<unknown>).keys()].sort()
        : [],
    referenceId,
    palaceId: refId(item.get('palaceId')),
    language: peerText(item.get('language')) || (noteKind === 'code' ? referenceId : ''),
    shape: shape(item.get('shape')),
    meta: readMeta(item.get('meta')),
    media: safeMedia(item.get('media')),
    strokes: readStrokes(item),
    x: finite(item.get('x')),
    y: finite(item.get('y')),
    width: cardSize(item.get('width')),
    height: cardSize(item.get('height')),
    sectionId: typeof item.get('sectionId') === 'string' ? String(item.get('sectionId')) : null,
    ...pageField(item),
    author: peerText(item.get('author')),
    createdAt: timestamp(item.get('createdAt')),
  };
}

export function readIdeaNote(doc: Y.Doc, id: string): IdeaNote | null {
  const item = ideaBoardMaps(doc).notes.get(id);
  return item instanceof Y.Map ? readNoteItem(item, id) : null;
}

export function readIdeaSections(
  doc: Y.Doc,
  cache?: IdeaBoardReadCache | undefined,
): IdeaSection[] {
  const sections: IdeaSection[] = [];
  ideaBoardMaps(doc).sections.forEach((item, id) => {
    if (!(item instanceof Y.Map)) return;
    const hit = cache?.sections.get(item);
    if (hit && hit.id === id) {
      sections.push(hit);
      return;
    }
    const title = item.get('title');
    if (!(title instanceof Y.Text)) return;
    sections.push({
      id,
      title: title.toString(),
      color: color(item.get('color')),
      x: finite(item.get('x')),
      y: finite(item.get('y')),
      width: Math.max(340, Math.min(1600, finite(item.get('width'), 660))),
      height: Math.max(280, Math.min(2000, finite(item.get('height'), 460))),
      collapsed: item.get('collapsed') === true,
      stacked: item.get('stacked') === true,
      label: peerText(item.get('label')).slice(0, IDEA_SECTION_LABEL_LIMIT),
      description:
        item.get('description') instanceof Y.Text
          ? (item.get('description') as Y.Text).toString()
          : '',
      ...pageField(item),
      createdAt: timestamp(item.get('createdAt')),
    });
    cache?.sections.set(item, sections[sections.length - 1]!);
  });
  return ordered(sections);
}

export function readIdeaBoard(
  doc: Y.Doc | null,
  cache?: IdeaBoardReadCache | undefined,
): IdeaBoardSnapshot {
  if (!doc) return EMPTY_IDEA_BOARD;
  const maps = ideaBoardMaps(doc);
  const notes: IdeaNote[] = [];
  maps.notes.forEach((item, id) => {
    if (!(item instanceof Y.Map)) return;
    const hit = cache?.notes.get(item);
    if (hit && hit.id === id) {
      notes.push(hit);
      return;
    }
    const note = readNoteItem(item, id);
    if (!note) return;
    notes.push(note);
    cache?.notes.set(item, note);
  });
  const sections = readIdeaSections(doc, cache);
  const links = readIdeaLinks(doc, new Set(notes.map((note) => note.id)), cache);
  const endsAt = timestamp(maps.session.get('timerEndsAt'));
  return {
    notes: ordered(notes),
    sections,
    links,
    timerEndsAt: endsAt > 0 ? endsAt : null,
  };
}

/** A document's links whose two ends are both in `ids` (which may span documents). */
export function readIdeaLinks(
  doc: Y.Doc,
  ids: ReadonlySet<string>,
  cache?: IdeaBoardReadCache | undefined,
): IdeaLink[] {
  const links: IdeaLink[] = [];
  ideaBoardMaps(doc).links.forEach((item, id) => {
    if (!(item instanceof Y.Map)) return;
    const hit = cache?.links.get(item);
    if (hit && hit.id === id) {
      if (ids.has(hit.source) && ids.has(hit.target)) links.push(hit);
      return;
    }
    const source = peerText(item.get('source'));
    const target = peerText(item.get('target'));
    if (!ids.has(source) || !ids.has(target) || source === target) return;
    const label = item.get('label');
    const link: IdeaLink = {
      id,
      source,
      target,
      label: label instanceof Y.Text ? label.toString() : '',
      ...linkStyle(item),
    };
    cache?.links.set(item, link);
    links.push(link);
  });
  return ordered(links);
}

export function setIdeaTimer(doc: Y.Doc, minutes: number | null): void {
  const session = ideaBoardMaps(doc).session;
  if (minutes === null) session.delete('timerEndsAt');
  else if (Number.isFinite(minutes))
    session.set('timerEndsAt', Date.now() + Math.max(1, Math.min(60, minutes)) * 60_000);
}

const isHighSurrogate = (code: number) => code >= 0xd800 && code <= 0xdbff;
const isLowSurrogate = (code: number) => code >= 0xdc00 && code <= 0xdfff;

export function replaceText(text: Y.Text, next: string): void {
  const before = text.toString();
  if (before === next) return;
  let prefix = 0;
  while (prefix < before.length && prefix < next.length && before[prefix] === next[prefix])
    prefix++;
  if (prefix > 0 && isHighSurrogate(before.charCodeAt(prefix - 1))) prefix--;
  let suffix = 0;
  while (
    suffix < before.length - prefix &&
    suffix < next.length - prefix &&
    before[before.length - 1 - suffix] === next[next.length - 1 - suffix]
  )
    suffix++;
  if (suffix > 0 && isLowSurrogate(before.charCodeAt(before.length - suffix))) suffix--;
  text.delete(prefix, before.length - prefix - suffix);
  text.insert(prefix, next.slice(prefix, next.length - suffix));
}
