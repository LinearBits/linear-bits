/**
 * Share a whole Ideas board as a link or a JSON file (Strudel Flow's
 * `use-url-state`): the board is flattened to a blueprint (sections, cards,
 * links with template-local keys), deflated when the browser can, and carried
 * in the URL hash, so it never reaches a server log. A link is a copy, not
 * live access. Links carry plain text and drop embedded images; the JSON file
 * keeps both. Votes, authors and timestamps never leave the board.
 */
import { isRecord } from '@/lib/utils/isRecord';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { parseIdeaClipboard, type IdeaClipboard } from './ideaBoardClipboard';
import type { IdeaBoardSnapshot, IdeaNote } from './ideaBoardDocument';
import {
  applyBoardBlueprint,
  type AppliedBlueprint,
  type BlueprintBoard,
  type BlueprintLink,
  type BlueprintNote,
  type BlueprintSection,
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
import {
  EMBEDDED_IMAGE,
  MAX_LINKS,
  MAX_NOTES,
  MAX_SECTIONS,
  sanitizeSharedBoard,
  type SharedBoard,
} from './ideaBoardShareSanitize';

export { sanitizeSharedBoard, type SharedBoard } from './ideaBoardShareSanitize';

type BoardContent = Pick<IdeaBoardSnapshot, 'notes' | 'sections' | 'links'>;

export const BOARD_SHARE_TYPE = 'linear-pad/idea-board-share';
const BOARD_SHARE_VERSION = 1;
const PREFIX_DEFLATE = 'b1z.';
const PREFIX_PLAIN = 'b1j.';
const HASH_KEY = 'board';

/** Longest share payload we will try to decode. */
const MAX_SHARE_CHARS = 1_500_000;
/** Inflated JSON cap, so a tiny zip bomb cannot eat memory. */
const MAX_JSON_BYTES = 6_000_000;
/** JSON files may embed images (each ≤ IDEA_MEDIA_LIMIT). */
export const MAX_JSON_FILE_CHARS = 25_000_000;
/** Links longer than this are refused in favour of the JSON file. */
export const SHARE_LINK_LIMIT = 100_000;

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
  runtime: AppRuntime = currentAppRuntime(),
): BlueprintNote {
  const out: BlueprintNote = { key, kind: note.kind, title: note.title, x: note.x, y: note.y };
  if (sectionKey) out.sectionKey = sectionKey;
  // A reference solution this viewer may not read leaves without its code
  // (export, share link, template), as it does from the clipboard.
  const codeHidden =
    note.kind === 'code' && note.meta.reference === true && !referenceReadable(note, runtime);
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
  options: {
    embedImages?: boolean;
    title?: string;
    keepInterviewCards?: boolean;
    runtime?: AppRuntime;
  } = {},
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
    runtime?: AppRuntime;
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
      return sharedNote(note, key, sectionKey, embed, options.pages === true, options.runtime);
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
