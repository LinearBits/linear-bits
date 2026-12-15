/**
 * Share a whole Ideas board as a link or a JSON file (Strudel Flow's
 * `use-url-state`): the board is flattened to a blueprint (sections, cards,
 * links with template-local keys), deflated when the browser can, and carried
 * in the URL hash, so it never reaches a server log. A link is a copy, not
 * live access. Links carry plain text and drop embedded images; the JSON file
 * keeps both. Votes, authors and timestamps never leave the board.
 */
import { isDraftRaw } from '@linearbits/draft-editor/raw';
import { parseIdeaClipboard, type IdeaClipboard } from './ideaBoardClipboard';
import {
  IDEA_LINK_RELATIONS,
  IDEA_MEDIA_LIMIT,
  IDEA_META_VALUE_LIMIT,
  IDEA_ROW_KEYS,
  IDEA_NOTE_LIMIT,
  IDEA_PAGE_LIMIT,
  IDEA_SECTION_LIMIT,
  IDEA_RICH_LIMIT,
  IDEA_STROKE_LIMIT,
  ideaBodyLimit,
  ideaRowValue,
  isIdeaRowKey,
  isIdeaStroke,
  type IdeaBoardSnapshot,
  type IdeaColor,
  type IdeaKind,
  type IdeaLinkColor,
  type IdeaNote,
  type IdeaShape,
  type IdeaStatus,
} from './ideaBoardDocument';
import { LINK_PATHS } from './ideaBoardGeometry';
import {
  applyBoardBlueprint,
  type AppliedBlueprint,
  type BlueprintBoard,
  type BlueprintLink,
  type BlueprintNote,
  type BlueprintSection,
  type BoardBlueprint,
} from './ideaBoardPresets';
import { groupNotesBySection } from './ideaBoardPresentation';
import {
  escapeIdeaMarkdownLine,
  readingOrder,
  sectionMarkdown,
  type Summarize,
} from './ideaSectionActions';
import { sharedOnly } from './boardSharePolicy';
import { DEFAULT_PAGE_ID } from './ideaBoardPages';
import { referenceReadable } from './ideaReferenceAccess';

export interface SharedBoard extends BoardBlueprint {
  title: string;
}

type BoardContent = Pick<IdeaBoardSnapshot, 'notes' | 'sections' | 'links'>;

export const BOARD_SHARE_TYPE = 'linear-pad/idea-board-share';
const BOARD_SHARE_VERSION = 1;
const PREFIX_DEFLATE = 'b1z.';
const PREFIX_PLAIN = 'b1j.';
const HASH_KEY = 'board';

/** Same caps the board document enforces. */
const MAX_SECTIONS = IDEA_SECTION_LIMIT;
const MAX_NOTES = IDEA_NOTE_LIMIT;
const MAX_LINKS = 600;
/** Longest share payload we will try to decode. */
const MAX_SHARE_CHARS = 1_500_000;
/** Inflated JSON cap, so a tiny zip bomb cannot eat memory. */
const MAX_JSON_BYTES = 6_000_000;
/** JSON files may embed images (each ≤ IDEA_MEDIA_LIMIT). */
export const MAX_JSON_FILE_CHARS = 25_000_000;
/** Links longer than this are refused in favour of the JSON file. */
export const SHARE_LINK_LIMIT = 100_000;

const COLORS = Object.keys({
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
const EMBEDDED_IMAGE = /^data:image\/(png|jpeg|webp|gif);base64,/;

// ---------------------------------------------------------------------------
// Board → blueprint

function isLegacyBlocks(json: string): boolean {
  try {
    const blocks = JSON.parse(json) as unknown;
    return (
      !Array.isArray(blocks) ||
      blocks.every(
        (block) =>
          !!block &&
          typeof (block as { id?: unknown }).id === 'string' &&
          /-legacy-\d+$/.test((block as { id: string }).id),
      )
    );
  } catch {
    return true;
  }
}

/** A doc page without its inlined uploads (data URLs), or null when it does not parse. */
function pageWithoutUploads(json: string): string | null {
  try {
    return JSON.stringify(
      JSON.parse(json, (_key, value: unknown) =>
        typeof value === 'string' && value.startsWith('data:') ? '' : value,
      ),
    );
  } catch {
    return null;
  }
}

function sharedNote(
  note: IdeaNote,
  key: string,
  sectionKey: string | null,
  embed: boolean,
  pages: boolean,
): BlueprintNote {
  const out: BlueprintNote = { key, kind: note.kind, title: note.title, x: note.x, y: note.y };
  if (sectionKey) out.sectionKey = sectionKey;
  // A reference solution this viewer may not read leaves without its code
  // (export, share link, template), as it does from the clipboard.
  const codeHidden =
    note.kind === 'code' && note.meta.reference === true && !referenceReadable(note);
  if (note.body && !codeHidden) out.body = note.body;
  if (note.color !== 'sun') out.color = note.color;
  if (note.tags.length) out.tags = [...note.tags];
  if (Object.keys(note.meta).length) out.meta = { ...note.meta };
  if (note.status !== 'open') out.status = note.status;
  if (note.assignee) out.assignee = note.assignee;
  if (note.priority) out.priority = true;
  if (note.shape !== 'card') out.shape = note.shape;
  if (note.language) out.language = note.language;
  if (note.referenceId) out.referenceId = note.referenceId;
  if (note.palaceId) out.palaceId = note.palaceId;
  if (note.media && (embed || !EMBEDDED_IMAGE.test(note.media))) out.media = note.media;
  if (note.strokes.length) out.strokes = [...note.strokes];
  // A code card is its code: the page or Draft document it was turned from stays home.
  const ownDocument = !codeHidden && note.kind !== 'code';
  if ((embed || pages) && ownDocument && note.blocksJson && !isLegacyBlocks(note.blocksJson)) {
    const page = embed ? note.blocksJson : pageWithoutUploads(note.blocksJson);
    if (page) out.blocksJson = page;
  }
  if (note.rich && ownDocument) out.rich = note.rich;
  if (note.width) out.width = note.width;
  if (note.height) out.height = note.height;
  return out;
}

/**
 * Flatten board content to a shareable blueprint. `embedImages` keeps data-URL
 * images and rich formatting (JSON files); links leave them out.
 */
export function toSharedBoard(
  content: BoardContent,
  options: { embedImages?: boolean; title?: string; keepInterviewCards?: boolean } = {},
): SharedBoard {
  return toKeyedSharedBoard(content, options).board;
}

/**
 * `toSharedBoard`, plus the key each card and section got in it (by its id on
 * this board), for what refers to items by id: comments, the slide deck.
 */
export function toKeyedSharedBoard(
  content: BoardContent,
  options: {
    embedImages?: boolean;
    title?: string;
    keepInterviewCards?: boolean;
    /** Fewer cards than the board limit (a copy that has to fit a size cap). */
    maxNotes?: number;
    /** Doc pages without their inlined uploads, where images stay out (a session copy). */
    pages?: boolean;
  } = {},
): {
  board: SharedBoard;
  noteKeys: ReadonlyMap<string, string>;
  sectionKeys: ReadonlyMap<string, string>;
} {
  const embed = options.embedImages === true;
  // Private and host-only cards never leave this browser in a link or a file.
  content = sharedOnly(content);
  const sectionKeys = new Map<string, string>();
  const sections: BlueprintSection[] = content.sections
    .slice(0, MAX_SECTIONS)
    .map((section, index) => {
      const key = `s${index + 1}`;
      sectionKeys.set(section.id, key);
      const out: BlueprintSection = {
        key,
        title: section.title,
        color: section.color,
        x: section.x,
        y: section.y,
        width: section.width,
        height: section.height,
      };
      if (section.label) out.label = section.label;
      if (section.description) out.description = section.description;
      return out;
    });
  const noteKeys = new Map<string, string>();
  const notes = content.notes
    .filter((note) => options.keepInterviewCards || note.kind !== 'interview')
    .slice(0, Math.max(0, Math.min(MAX_NOTES, options.maxNotes ?? MAX_NOTES)))
    .map((note, index) => {
      const key = `n${index + 1}`;
      noteKeys.set(note.id, key);
      const sectionKey = note.sectionId ? (sectionKeys.get(note.sectionId) ?? null) : null;
      return sharedNote(note, key, sectionKey, embed, options.pages === true);
    });
  const links: BlueprintLink[] = [];
  for (const link of content.links) {
    const from = noteKeys.get(link.source);
    const to = noteKeys.get(link.target);
    if (!from || !to || links.length >= MAX_LINKS) continue;
    const out: BlueprintLink = { from, to };
    if (link.label) out.label = link.label;
    if (link.relation !== 'none') out.relation = link.relation;
    if (link.weight !== null) out.weight = link.weight;
    if (link.path !== 'bezier') out.path = link.path;
    if (link.color !== 'accent') out.color = link.color;
    if (link.dash !== 'solid') out.dash = link.dash;
    if (link.marker !== 'end') out.marker = link.marker;
    if (link.animated) out.animated = true;
    links.push(out);
  }
  return {
    board: { title: (options.title ?? '').slice(0, 120), sections, notes, links },
    noteKeys,
    sectionKeys,
  };
}

// ---------------------------------------------------------------------------
// Validation (everything that comes back in is untrusted)

function isRecord(value: unknown): value is Record<string, unknown> {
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
  if (/^https:\/\//.test(media) && media.length <= 2048) return media;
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

// ---------------------------------------------------------------------------
// Bytes: deflate-raw streams (when present) + base64url

type Bytes = Uint8Array<ArrayBuffer>;

function streamFormatSupported(name: 'CompressionStream' | 'DecompressionStream'): boolean {
  const Ctor = (globalThis as Record<string, unknown>)[name];
  if (typeof Ctor !== 'function') return false;
  try {
    new (Ctor as typeof CompressionStream)('deflate-raw');
    return true;
  } catch {
    return false;
  }
}

async function pump(
  stream: { readable: ReadableStream<Uint8Array>; writable: WritableStream<BufferSource> },
  input: Bytes,
  limit: number,
): Promise<Bytes | null> {
  const writer = stream.writable.getWriter();
  const writing = writer
    .write(input)
    .then(() => writer.close())
    .catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel().catch(() => undefined);
        return null;
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  await writing;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Bytes | null {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
  const padded =
    value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) out[index] = binary.charCodeAt(index);
    return out;
  } catch {
    return null;
  }
}

/** The payload from a full share URL, a `#board=` hash, or the bare payload. */
function sharePayload(input: string): string {
  const trimmed = input.trim();
  const match = /[#&]board=([^&\s]+)/.exec(trimmed);
  return match ? match[1]! : trimmed;
}

// ---------------------------------------------------------------------------
// Public API

/** Encode board content for a share link (`b1z.` deflated or `b1j.` plain, base64url). */
export async function encodeBoardShare(
  content: BoardContent,
  options: { title?: string } = {},
): Promise<string> {
  const shared = toSharedBoard(content, { embedImages: false, ...options });
  const bytes = new TextEncoder().encode(JSON.stringify(shared));
  if (streamFormatSupported('CompressionStream')) {
    const packed = await pump(new CompressionStream('deflate-raw'), bytes, Infinity);
    if (packed) return PREFIX_DEFLATE + toBase64Url(packed);
  }
  return PREFIX_PLAIN + toBase64Url(bytes);
}

/** Decode a share payload (or a URL containing one). Null when invalid or unsupported. */
export async function decodeBoardShare(input: string): Promise<SharedBoard | null> {
  const payload = sharePayload(input);
  if (!payload || payload.length > MAX_SHARE_CHARS) return null;
  const deflated = payload.startsWith(PREFIX_DEFLATE);
  if (!deflated && !payload.startsWith(PREFIX_PLAIN)) return null;
  const bytes = fromBase64Url(payload.slice(PREFIX_DEFLATE.length));
  if (!bytes) return null;
  let raw: Bytes | null = bytes;
  if (deflated) {
    if (!streamFormatSupported('DecompressionStream')) return null;
    raw = await pump(new DecompressionStream('deflate-raw'), bytes, MAX_JSON_BYTES);
  } else if (bytes.byteLength > MAX_JSON_BYTES) raw = null;
  if (!raw) return null;
  try {
    return sanitizeSharedBoard(JSON.parse(new TextDecoder().decode(raw)), false);
  } catch {
    return null;
  }
}

/**
 * What joins a page to a live room (the code, the interview markers, the
 * invite token, a planning-poker join code). A board link is a copy, never
 * live access, so it drops them: left in, a recipient auto-joined the room or
 * met "Interview closed". `tool` picks what a room invite lands on (with
 * `room`, `tool=poker` is itself a join), so it goes with the room it names.
 */
const LIVE_ROOM_KEYS = ['room', 'sessionKind', 'variant', 'guestToken', 'poker'] as const;
const LIVE_ROOM_TOOL_KEY = 'tool';

const isLiveRoomPart = (part: string) => LIVE_ROOM_KEYS.some((key) => part.startsWith(`${key}=`));

/** This page's URL, without its live room, with the board in the hash (`#board=…`). */
export function shareUrlFor(encoded: string, base: string = window.location.href): string {
  const url = new URL(base);
  if (url.searchParams.has('room') || url.searchParams.has('poker'))
    url.searchParams.delete(LIVE_ROOM_TOOL_KEY);
  for (const key of LIVE_ROOM_KEYS) url.searchParams.delete(key);
  const rest = url.hash
    .replace(/^#/, '')
    .split('&')
    .filter((part) => part && !part.startsWith(`${HASH_KEY}=`) && !isLiveRoomPart(part));
  url.hash = [...rest, `${HASH_KEY}=${encoded}`].join('&');
  return url.toString();
}

/** The share payload in the current URL hash, if any (decode it with `decodeBoardShare`). */
export function readShareFromLocation(
  location: Pick<Location, 'hash'> = window.location,
): string | null {
  for (const part of location.hash.replace(/^#/, '').split('&')) {
    if (part.startsWith(`${HASH_KEY}=`)) return part.slice(HASH_KEY.length + 1) || null;
  }
  return null;
}

/** Drop `board=` from the hash (after importing it) without adding a history entry. */
export function clearShareFromLocation(): void {
  if (!readShareFromLocation()) return;
  const url = new URL(window.location.href);
  url.hash = url.hash
    .replace(/^#/, '')
    .split('&')
    .filter((part) => part && !part.startsWith(`${HASH_KEY}=`))
    .join('&');
  window.history.replaceState(window.history.state, '', url.toString());
}

/** A full-fidelity JSON file (images and formatting included). */
export function exportBoardJson(content: BoardContent, options: { title?: string } = {}): string {
  const shared = toSharedBoard(content, { embedImages: true, ...options });
  return JSON.stringify(
    { type: BOARD_SHARE_TYPE, version: BOARD_SHARE_VERSION, ...shared },
    null,
    2,
  );
}

function clipboardToShared(clip: IdeaClipboard): SharedBoard | null {
  return sanitizeSharedBoard(
    {
      title: '',
      sections: [],
      notes: clip.notes.map(({ id, ...note }) => ({ ...note, key: id })),
      links: clip.links.map(({ source, target, ...link }) => ({
        ...link,
        from: source,
        to: target,
      })),
    },
    true,
  );
}

/** Parse a board JSON file (or copied Ideas-board cards). Null when it is not one. */
export function parseBoardJson(input: string): SharedBoard | null {
  if (!input || input.length > MAX_JSON_FILE_CHARS) return null;
  const clip = parseIdeaClipboard(input);
  if (clip) return clipboardToShared(clip);
  try {
    const value = JSON.parse(input) as unknown;
    if (!isRecord(value) || value.type !== BOARD_SHARE_TYPE) return null;
    if (typeof value.version !== 'number' || value.version > BOARD_SHARE_VERSION) return null;
    return sanitizeSharedBoard(value, true);
  } catch {
    return null;
  }
}

/** Drop a shared board onto this board, centred on `anchor`. */
export function applySharedBoard(
  board: BlueprintBoard,
  shared: SharedBoard,
  anchor: { x: number; y: number },
): AppliedBlueprint {
  return applyBoardBlueprint(board, shared, anchor);
}

// ---------------------------------------------------------------------------
// Markdown

const fallbackSize = (note: IdeaNote) => ({
  width: note.width ?? 260,
  height: note.height ?? 176,
});

function weightLabel(weight: number): string {
  return `${weight > 0 ? '+' : ''}${Math.round(weight * 100) / 100}`;
}

/** The board as Markdown: one checklist per section, unsorted cards, then connections. */
export function boardMarkdown(
  content: BoardContent,
  options: {
    title?: string;
    summarize?: Summarize;
    /** With cards on more than one page, each page gets its own heading. */
    pages?: readonly { id: string; title: string }[] | undefined;
  } = {},
): string {
  content = sharedOnly(content);
  const boardTitle = escapeIdeaMarkdownLine(options.title ?? '') || 'Ideas board';
  const lines = [`# ${boardTitle}`, ''];
  lines.push(
    `_${content.notes.length} ${content.notes.length === 1 ? 'card' : 'cards'} · ${content.sections.length} ${content.sections.length === 1 ? 'section' : 'sections'} · ${content.links.length} ${content.links.length === 1 ? 'link' : 'links'}_`,
  );
  const pageOf = (item: { page?: string | undefined }) => item.page ?? DEFAULT_PAGE_ID;
  const used = new Set([...content.notes, ...content.sections].map(pageOf));
  const pages = options.pages && used.size > 1 ? options.pages.filter((p) => used.has(p.id)) : [];
  // One page (or no page list): sections at ##; several: pages at ##, their sections at ###.
  const groups = pages.length ? pages : [null];
  const { bySection, unsorted: unsortedAll } = groupNotesBySection(content.sections, content.notes);
  for (const page of groups) {
    const here = (item: { page?: string | undefined }) => !page || pageOf(item) === page.id;
    const block = (markdown: string) => (page ? markdown.replace(/^## /, '### ') : markdown);
    if (page) lines.push('', `## ${escapeIdeaMarkdownLine(page.title) || 'Untitled page'}`);
    const pageSections = content.sections.filter(here);
    for (const section of pageSections) {
      const members = bySection.get(section.id) ?? [];
      lines.push(
        '',
        block(sectionMarkdown(section, readingOrder(members, fallbackSize), options.summarize)),
      );
    }
    const unsorted = page ? unsortedAll.filter(here) : unsortedAll;
    if (unsorted.length)
      lines.push(
        '',
        block(
          sectionMarkdown(
            { title: pageSections.length > 0 ? 'Unsorted cards' : 'Cards' },
            readingOrder(unsorted, fallbackSize),
            options.summarize,
          ),
        ),
      );
  }
  if (content.links.length) {
    const names = new Map(
      content.notes.map((note) => [note.id, escapeIdeaMarkdownLine(note.title) || 'Untitled']),
    );
    lines.push('', '## Connections', '');
    for (const link of content.links) {
      const facts = [
        link.relation !== 'none' ? link.relation : '',
        link.weight !== null ? weightLabel(link.weight) : '',
      ].filter(Boolean);
      const label = escapeIdeaMarkdownLine(link.label);
      lines.push(
        `- ${names.get(link.source) ?? '?'} → ${names.get(link.target) ?? '?'}${facts.length ? ` (${facts.join(', ')})` : ''}${label ? `: ${label}` : ''}`,
      );
    }
  }
  return `${lines.join('\n')}\n`;
}
