/**
 * "Add to board" from anywhere in the app. One call puts a native card for an
 * app entity on the viewer's Ideas board: an open, editable board in this tab
 * places it at once; otherwise the request waits in a small inbox and the
 * board opens (new tab, same-tab fallback) and places it on mount.
 *
 * Deliberately dependency-free: app surfaces import this, and it must not pull
 * the board (Yjs, card kinds) into their chunks.
 */
import { pagePath } from '@/lib/navigation/appRoute';

/** What to add. `kind` is the board card kind; `type` names the entity for `app` cards. */
export type IdeaBoardEntityRef =
  | { kind: 'problem'; id: string; title?: string | undefined }
  | { kind: 'room'; id: string; palaceId?: string | undefined; title?: string | undefined }
  /** A problem's replay; `animationId` picks a non-default replay variant. */
  | { kind: 'animation'; id: string; animationId?: string | undefined; title?: string | undefined }
  /** An interactive topic simulator from the Simulator Stack. */
  | { kind: 'simulator'; id: string; title?: string | undefined }
  | { kind: 'app'; type: string; id: string; title?: string | undefined };

export const IDEA_BOARD_INBOX_KEY = 'linear-pad:idea-board:inbox';
export const IDEA_BOARD_INBOX_EVENT = 'linear-pad:idea-board-inbox';
const INBOX_LIMIT = 20;
/** A request nobody picked up within a day is stale (the board was never opened). */
const INBOX_TTL_MS = 24 * 60 * 60 * 1000;
const ID = /^[\w.:@~/-]{1,160}$/;

interface InboxEntry {
  ref: IdeaBoardEntityRef;
  at: number;
}

function text(value: unknown, max: number): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;
}

/** Inbox entries come from storage (other tabs, older builds): rebuild every field. */
export function sanitizeEntityRef(value: unknown): IdeaBoardEntityRef | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const id = typeof raw.id === 'string' && ID.test(raw.id) ? raw.id : null;
  if (!id) return null;
  const title = text(raw.title, 100);
  if (raw.kind === 'problem') return { kind: 'problem', id, title };
  if (raw.kind === 'simulator') return { kind: 'simulator', id, title };
  if (raw.kind === 'animation') {
    const animationId =
      typeof raw.animationId === 'string' && ID.test(raw.animationId) ? raw.animationId : undefined;
    return { kind: 'animation', id, animationId, title };
  }
  if (raw.kind === 'room') {
    const palaceId =
      typeof raw.palaceId === 'string' && ID.test(raw.palaceId) ? raw.palaceId : undefined;
    return { kind: 'room', id, palaceId, title };
  }
  if (raw.kind === 'app' && typeof raw.type === 'string' && /^[a-z-]{2,24}$/.test(raw.type)) {
    return { kind: 'app', type: raw.type, id, title };
  }
  return null;
}

function readInbox(now = Date.now()): InboxEntry[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(IDEA_BOARD_INBOX_KEY) ?? '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((entry: unknown) => {
      const raw = entry as { ref?: unknown; at?: unknown } | null;
      const ref = sanitizeEntityRef(raw?.ref);
      const at = typeof raw?.at === 'number' ? raw.at : 0;
      return ref && now - at < INBOX_TTL_MS ? [{ ref, at }] : [];
    });
  } catch {
    return [];
  }
}

function writeInbox(entries: InboxEntry[]): boolean {
  try {
    if (entries.length) localStorage.setItem(IDEA_BOARD_INBOX_KEY, JSON.stringify(entries));
    else localStorage.removeItem(IDEA_BOARD_INBOX_KEY);
    return true;
  } catch {
    return false;
  }
}

/** Take every waiting request (oldest first) and clear the inbox. */
export function takeIdeaBoardInbox(): IdeaBoardEntityRef[] {
  const entries = readInbox();
  writeInbox([]);
  return entries.map((entry) => entry.ref);
}

// A mounted, editable board registers here; while one does, requests skip the inbox.
type BoardReceiver = (ref: IdeaBoardEntityRef) => boolean;
const receivers: BoardReceiver[] = [];

export function registerIdeaBoardReceiver(receiver: BoardReceiver): () => void {
  receivers.push(receiver);
  return () => {
    const index = receivers.indexOf(receiver);
    if (index >= 0) receivers.splice(index, 1);
  };
}

export type AddToIdeaBoardResult = 'placed' | 'opening' | 'failed';

/** The URL of the viewer's own Ideas board. */
function ideaBoardUrl(): string {
  return `${pagePath('interview')}?view=ideas`;
}

/**
 * Add `ref` to the viewer's board. 'placed': a board in this tab took it.
 * 'opening': it waits in the inbox and the board is opening. 'failed': storage
 * is blocked and no board is open.
 */
export function addToIdeaBoard(
  ref: IdeaBoardEntityRef,
  options: { open?: 'tab' | 'same' | false } = {},
): AddToIdeaBoardResult {
  const clean = sanitizeEntityRef(ref);
  if (!clean) return 'failed';
  // The most recently mounted board wins (a dialog board over the page board).
  for (let index = receivers.length - 1; index >= 0; index -= 1) {
    if (receivers[index]!(clean)) return 'placed';
  }
  if (typeof window === 'undefined') return 'failed';
  const entries = [...readInbox(), { ref: clean, at: Date.now() }].slice(-INBOX_LIMIT);
  if (!writeInbox(entries)) return 'failed';
  window.dispatchEvent(new Event(IDEA_BOARD_INBOX_EVENT));
  const open = options.open ?? 'tab';
  if (open === 'tab') {
    // `noopener` makes window.open return null even when the tab opened, so
    // the opener is cut by hand and null keeps meaning "blocked".
    const opened = window.open(ideaBoardUrl(), '_blank');
    if (opened) opened.opener = null;
    else window.location.assign(ideaBoardUrl());
  } else if (open === 'same') {
    window.location.assign(ideaBoardUrl());
  }
  return 'opening';
}
