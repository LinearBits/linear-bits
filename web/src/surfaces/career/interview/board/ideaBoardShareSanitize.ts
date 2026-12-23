import { isDraftRaw } from '@linearbits/draft-editor/raw';
import {
  IDEA_LINK_RELATIONS,
  IDEA_MEDIA_LIMIT,
  IDEA_META_VALUE_LIMIT,
  IDEA_NOTE_LIMIT,
  IDEA_PAGE_LIMIT,
  IDEA_RICH_LIMIT,
  IDEA_ROW_KEYS,
  IDEA_SECTION_LIMIT,
  IDEA_STROKE_LIMIT,
  ideaBodyLimit,
  ideaRowValue,
  isIdeaRowKey,
  isIdeaStroke,
  type IdeaColor,
  type IdeaKind,
  type IdeaLinkColor,
  type IdeaShape,
  type IdeaStatus,
} from './ideaBoardDocument';
import { LINK_PATHS } from './ideaBoardGeometry';
import type {
  BlueprintLink,
  BlueprintNote,
  BlueprintSection,
  BoardBlueprint,
} from './ideaBoardPresets';

export interface SharedBoard extends BoardBlueprint {
  title: string;
}

/** Same caps the board document enforces. */
export const MAX_SECTIONS = IDEA_SECTION_LIMIT;
export const MAX_NOTES = IDEA_NOTE_LIMIT;
export const MAX_LINKS = 600;

export const COLORS = Object.keys({
  sun: 1,
  sky: 1,
  mint: 1,
  rose: 1,
  lavender: 1,
  amber: 1,
} satisfies Record<IdeaColor, 1>) as IdeaColor[];
const KINDS = Object.keys({
  idea: 1,
  problem: 1,
  room: 1,
  question: 1,
  decision: 1,
  code: 1,
  whiteboard: 1,
  image: 1,
  metric: 1,
  interview: 1,
  tool: 1,
  // App cards carry a reference only; each viewer loads the entity under their own access.
  app: 1,
  doc: 1,
  // Animation cards carry the problem reference and a shared step; the replay runs per viewer.
  animation: 1,
  'ds-visualizer': 1,
  'trace-table': 1,
  'complexity-calc': 1,
  'recursion-tree': 1,
  'pattern-archetype': 1,
  'test-matrix': 1,
  'scene-link': 1,
  'dojo-mini': 1,
  // Study-canvas cards carry the problem reference (and a shared step or language).
  'anim-code': 1,
  similar: 1,
  doodle: 1,
  simulator: 1,
  'problem-tree': 1,
} satisfies Record<IdeaKind, 1>) as IdeaKind[];
const STATUSES = Object.keys({ open: 1, working: 1, done: 1 } satisfies Record<
  IdeaStatus,
  1
>) as IdeaStatus[];
const SHAPES = Object.keys({
  card: 1,
  pill: 1,
  circle: 1,
  diamond: 1,
  hexagon: 1,
  cylinder: 1,
  parallelogram: 1,
} satisfies Record<IdeaShape, 1>) as IdeaShape[];
const LINK_COLORS: readonly IdeaLinkColor[] = ['accent', 'ink', ...COLORS];
const META_KEY = /^[a-zA-Z][\w-]{0,31}$/;
export const EMBEDDED_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,/;

export function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
const text = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.slice(0, max) : '';
const coordinate = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(-10000, Math.min(10000, value)))
    : null;
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined =>
  allowed.includes(value as T) ? (value as T) : undefined;
const clampSize = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.round(Math.max(min, Math.min(max, value)))
    : fallback;

function cleanMeta(value: unknown): Record<string, string | number | boolean> | undefined {
  if (!isRecord(value)) return undefined;
  const meta: Record<string, string | number | boolean> = {};
  let count = 0;
  let rows = 0;
  for (const [key, raw] of Object.entries(value)) {
    if (!META_KEY.test(key)) continue;
    // Row keys (a test case's tick, a trace step) keep their own cap, as on the board.
    if (isIdeaRowKey(key)) {
      const row = ideaRowValue(raw);
      if (row === undefined || rows >= IDEA_ROW_KEYS) continue;
      meta[key] = row;
      rows++;
      continue;
    }
    if (count >= 24) continue;
    if (typeof raw === 'boolean' || (typeof raw === 'number' && Number.isFinite(raw)))
      meta[key] = raw;
    // A list card's JSON is kept whole or not at all: a cut list is broken JSON.
    else if (typeof raw === 'string' && raw.length <= IDEA_META_VALUE_LIMIT) meta[key] = raw;
    else continue;
    count++;
  }
  return count || rows ? meta : undefined;
}

function cleanMedia(value: unknown, allowEmbedded: boolean): string | undefined {
  if (typeof value !== 'string') return undefined;
  const media = value.trim();
  if (media.startsWith('https://') && media.length <= 2048) return media;
  if (allowEmbedded && EMBEDDED_IMAGE.test(media) && media.length <= IDEA_MEDIA_LIMIT) return media;
  return undefined;
}

function cleanSection(value: unknown, keys: Set<string>): BlueprintSection | null {
  if (!isRecord(value)) return null;
  const key = text(value.key, 64);
  const x = coordinate(value.x);
  const y = coordinate(value.y);
  if (!key || keys.has(key) || x === null || y === null) return null;
  keys.add(key);
  const out: BlueprintSection = {
    key,
    title: text(value.title, 100),
    color: oneOf(value.color, COLORS) ?? 'sky',
    x,
    y,
    width: clampSize(value.width, 340, 1600, 660),
    height: clampSize(value.height, 280, 2000, 460),
  };
  const label = text(value.label, 32).trim();
  const description = text(value.description, 600);
  if (label) out.label = label;
  if (description) out.description = description;
  return out;
}

function cleanNote(
  value: unknown,
  keys: Set<string>,
  sectionKeys: Set<string>,
  allowEmbedded: boolean,
  allowInterview = false,
): BlueprintNote | null {
  if (!isRecord(value)) return null;
  const key = text(value.key, 64);
  const x = coordinate(value.x);
  const y = coordinate(value.y);
  if (!key || keys.has(key) || x === null || y === null) return null;
  keys.add(key);
  const rawKind = oneOf(value.kind, KINDS);
  if (rawKind === 'interview' && !allowInterview) return null;
  const kind = rawKind ?? 'idea';
  const out: BlueprintNote = { key, kind, title: text(value.title, 100), x, y };
  const sectionKey = text(value.sectionKey, 64);
  if (sectionKey && sectionKeys.has(sectionKey)) out.sectionKey = sectionKey;
  const body = text(value.body, ideaBodyLimit(kind));
  if (body) out.body = body;
  const color = oneOf(value.color, COLORS);
  if (color) out.color = color;
  if (Array.isArray(value.tags)) {
    const tags = value.tags
      .filter((tag): tag is string => typeof tag === 'string' && !!tag.trim())
      .map((tag) => tag.trim().slice(0, 24))
      .slice(0, 6);
    if (tags.length) out.tags = tags;
  }
  const meta = cleanMeta(value.meta);
  if (meta) out.meta = meta;
  const status = oneOf(value.status, STATUSES);
  if (status && status !== 'open') out.status = status;
  const assignee = text(value.assignee, 80).trim();
  if (assignee) out.assignee = assignee;
  if (value.priority === true) out.priority = true;
  const shape = oneOf(value.shape, SHAPES);
  if (shape && shape !== 'card') out.shape = shape;
  const language = text(value.language, 40);
  if (language) out.language = language;
  const referenceId = text(value.referenceId, 160);
  if (referenceId) out.referenceId = referenceId;
  const palaceId = text(value.palaceId, 160);
  if (palaceId) out.palaceId = palaceId;
  const media = cleanMedia(value.media, allowEmbedded);
  if (media) out.media = media;
  if (Array.isArray(value.strokes)) {
    const strokes = value.strokes.filter(isIdeaStroke).slice(0, IDEA_STROKE_LIMIT);
    if (strokes.length) out.strokes = strokes;
  }
  // Pages up to what a doc card holds: a file exported from the board comes back whole.
  if (
    allowEmbedded &&
    typeof value.blocksJson === 'string' &&
    value.blocksJson.length <= IDEA_PAGE_LIMIT
  )
    out.blocksJson = value.blocksJson;
  if (
    typeof value.rich === 'string' &&
    value.rich.length <= IDEA_RICH_LIMIT &&
    isDraftRaw(value.rich)
  )
    out.rich = value.rich;
  const width = clampSize(value.width, 80, 2000, 0);
  const height = clampSize(value.height, 60, 2000, 0);
  if (width) out.width = width;
  if (height) out.height = height;
  return out;
}

function cleanLink(value: unknown, noteKeys: Set<string>): BlueprintLink | null {
  if (!isRecord(value)) return null;
  const from = text(value.from, 64);
  const to = text(value.to, 64);
  if (!noteKeys.has(from) || !noteKeys.has(to) || from === to) return null;
  const out: BlueprintLink = { from, to };
  const label = text(value.label, 80);
  if (label) out.label = label;
  const relation = oneOf(value.relation, IDEA_LINK_RELATIONS);
  if (relation && relation !== 'none') out.relation = relation;
  if (typeof value.weight === 'number' && Number.isFinite(value.weight))
    out.weight = Math.max(-1, Math.min(1, value.weight));
  const path = oneOf(value.path, LINK_PATHS);
  if (path) out.path = path;
  const color = oneOf(value.color, LINK_COLORS);
  if (color) out.color = color;
  const dash = oneOf(value.dash, ['solid', 'dashed', 'dotted'] as const);
  if (dash) out.dash = dash;
  const marker = oneOf(value.marker, ['end', 'both', 'none'] as const);
  if (marker) out.marker = marker;
  if (value.animated === true) out.animated = true;
  return out;
}

/** Shape-check and clamp an untrusted board. Null when nothing usable is left. */
export function sanitizeSharedBoard(
  value: unknown,
  allowEmbedded = false,
  options?: { allowInterview?: boolean } | undefined,
): SharedBoard | null {
  if (!isRecord(value)) return null;
  if (!Array.isArray(value.notes) || !Array.isArray(value.sections)) return null;
  const sectionKeys = new Set<string>();
  const sections = value.sections
    .slice(0, MAX_SECTIONS)
    .map((section) => cleanSection(section, sectionKeys))
    .filter((section): section is BlueprintSection => !!section);
  const noteKeys = new Set<string>();
  const allowInterview = options?.allowInterview ?? false;
  const notes = value.notes
    .slice(0, MAX_NOTES)
    .map((note) => cleanNote(note, noteKeys, sectionKeys, allowEmbedded, allowInterview))
    .filter((note): note is BlueprintNote => !!note);
  if (!sections.length && !notes.length) return null;
  const links = (Array.isArray(value.links) ? value.links : [])
    .slice(0, MAX_LINKS)
    .map((link) => cleanLink(link, noteKeys))
    .filter((link): link is BlueprintLink => !!link);
  return { title: text(value.title, 120), sections, notes, links };
}
