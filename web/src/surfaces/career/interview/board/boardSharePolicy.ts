/**
 * What the host shares in a live session, and what a guest may write.
 *
 * The policy rides in the host's session envelope (`interviewRuntime.boardShare`),
 * which only the host publishes, so a guest cannot grant itself access. Which
 * cards and sections are shared is not a policy field: anything not shared
 * lives in the host's local layer (`ideaBoardPrivateLayer`) and never enters the
 * room's document at all.
 */
import type { BoardShareSettings, SessionMeta } from '@/lib/session/types';
import { countLabel } from '@/lib/utils/plural';
import { ownedStorageKey } from './boardLocalOwner';
import type { IdeaBoardSnapshot, IdeaKind, IdeaNote } from './ideaBoardDocument';
import { withoutInterviewCards } from './ideaInterviewPanels';
import { toolCardOf } from './ideaToolCards';

/**
 * What guests may do to the shared board. A host chooses Edit or Comment;
 * `view` is only what a lock (or watching as a spectator) leaves a guest.
 */
export type GuestAccess = 'edit' | 'comment' | 'view';

/** The access a host can choose for guests. */
export type ChosenGuestAccess = Exclude<GuestAccess, 'view'>;

export type BoardSharePolicy = BoardShareSettings & {
  mode?: string | undefined;
};

const DEFAULT_BOARD_SHARE: Readonly<BoardSharePolicy & { guestAccess: ChosenGuestAccess }> = {
  guestAccess: 'edit',
  presence: true,
  hideInterviewCards: true,
  hiddenTools: [],
};

/**
 * A stored or published access as a host's choice. View is no longer one: a
 * room, or saved defaults, that still say `view` read as Comment, the nearest
 * choice left (Lock is the way to have guests only look).
 */
function chosenAccess(value: unknown): ChosenGuestAccess {
  if (value === 'edit') return 'edit';
  if (value === 'comment' || value === 'view') return 'comment';
  return DEFAULT_BOARD_SHARE.guestAccess;
}

/** A policy from the wire, with anything malformed replaced by the default. */
function sanitizeBoardShare(value: unknown): BoardSharePolicy {
  if (!value || typeof value !== 'object') return { ...DEFAULT_BOARD_SHARE };
  const raw = value as Partial<Record<keyof BoardSharePolicy, unknown>>;
  return {
    guestAccess: chosenAccess(raw.guestAccess),
    presence: typeof raw.presence === 'boolean' ? raw.presence : DEFAULT_BOARD_SHARE.presence,
    hideInterviewCards:
      typeof raw.hideInterviewCards === 'boolean'
        ? raw.hideInterviewCards
        : DEFAULT_BOARD_SHARE.hideInterviewCards,
    hiddenTools: Array.isArray(raw.hiddenTools)
      ? raw.hiddenTools.filter((id): id is string => typeof id === 'string').slice(0, 20)
      : [],
    mode: typeof raw.mode === 'string' ? raw.mode : undefined,
  };
}

/** Whether `session` is a live room (interview or collab), not a solo board. */
function inRoomSession(session: SessionMeta | undefined | null): session is SessionMeta {
  return !!session && session.kind !== 'solo';
}

/** What the host chose, before the lock: the policy on the wire. The Share panel shows and edits this, so locking and unlocking never rewrites the host's choice. */
export function hostBoardShareOf(session: SessionMeta | undefined | null): BoardSharePolicy {
  return sanitizeBoardShare(session?.interviewRuntime?.boardShare);
}

/** True when the host has the board locked: guests only look until it is unlocked. */
export function boardLockedFor(session: SessionMeta | undefined | null): boolean {
  return inRoomSession(session) && !!session.interviewRuntime?.locked;
}

/**
 * The room's policy as it applies right now: the host's choice, and View while
 * the board is locked or for a seat that only watches (`role` spectator: the
 * relay opens its document read-only, so anything it wrote would stay on its
 * device). The one source for what a guest may do to the board.
 */
export function boardSharePolicyOf(
  session: SessionMeta | undefined | null,
  role?: string | null,
): BoardSharePolicy {
  const policy = hostBoardShareOf(session);
  return boardLockedFor(session) || role === 'spectator'
    ? { ...policy, guestAccess: 'view' }
    : policy;
}

/**
 * The guest access choices, in the order every control lists them. There is
 * no view-only choice: a browser setting could not hold a guest to it, so
 * Lock is how a host has guests only look (the server enforces an interview's).
 */
export const GUEST_ACCESS_OPTIONS: readonly {
  id: ChosenGuestAccess;
  label: string;
  hint: string;
}[] = [
  { id: 'edit', label: 'Edit', hint: 'Guests change anything shared' },
  { id: 'comment', label: 'Comment', hint: 'Guests add notes and change only their own' },
];

/** Where a host who wants guests only to look is pointed. */
export const LOCK_FOR_VIEW_HINT = 'To have guests only look, lock the board.';

/** What a guest is told about their own access (`view`: a spectator, or a locked board). */
export const GUEST_ACCESS_SELF: Readonly<Record<GuestAccess, string>> = {
  edit: 'You can edit',
  comment: 'You can comment',
  view: 'Watching',
};

/** Cards a commenting guest may add (plain notes, not tools or code). */
export const COMMENT_KINDS: readonly IdeaKind[] = ['idea', 'question', 'decision'];

/** Who made a card: stamped on cards a guest adds, so comment access can tell. */
export const OWNER_META_KEY = 'owner';

function ownsNote(note: Pick<IdeaNote, 'meta'> | undefined, selfId: string): boolean {
  return !!note && !!selfId && note.meta[OWNER_META_KEY] === selfId;
}

/** One write a guest attempts on the shared document. */
export type GuestWrite =
  | { op: 'add'; kind: IdeaKind }
  | { op: 'note'; note: IdeaNote | undefined }
  | { op: 'vote' }
  /** Cards already checked one by one with `op: 'note'` (a multi-move, a multi-delete). */
  | { op: 'filtered' }
  | { op: 'link'; source: IdeaNote | undefined; target: IdeaNote | undefined }
  | { op: 'link-edit' }
  | { op: 'section' }
  | { op: 'board' };

/** Whether a guest with `access` may make `write`. Hosts and solo boards never ask. */
export function guestMay(access: GuestAccess, write: GuestWrite, selfId: string): boolean {
  if (access === 'edit') return true;
  if (access === 'view') return false;
  switch (write.op) {
    case 'add':
      return COMMENT_KINDS.includes(write.kind);
    case 'note':
      return ownsNote(write.note, selfId);
    case 'vote':
    case 'filtered':
      return true;
    case 'link':
      return ownsNote(write.source, selfId) && ownsNote(write.target, selfId);
    default:
      return false;
  }
}

/** Whether a guest with `access` may add a card of `kind` to the shared board. */
export function guestMayAdd(access: GuestAccess, kind: IdeaKind): boolean {
  return guestMay(access, { op: 'add', kind }, '');
}

/**
 * Pasted cards `access` keeps off the shared board. A paste is held to the
 * rule a duplicate is: comment access pastes the cards it may add (plain
 * notes, then stamped as the guest's own). Copies of private and host-only
 * cards land in this browser's own layer and are never refused.
 */
export function refusedPasteCount(
  access: GuestAccess,
  notes: readonly Pick<IdeaNote, 'kind' | 'visibility'>[],
): number {
  return notes.filter((note) => !note.visibility && !guestMayAdd(access, note.kind)).length;
}

/** What a commenting guest is told when a paste left something out. */
export const COMMENT_PASTE_NOTICE = 'Comment access pastes ideas, questions and decisions only';

/** `done` of `wanted` pasted cards landed; comment access refused the rest. */
export function commentPasteNotice(done: number, wanted: number): string {
  return done
    ? `Pasted ${done} of ${countLabel(wanted, 'card')}: comment access adds ideas, questions and decisions only`
    : COMMENT_PASTE_NOTICE;
}

/** Tool cards and tool state a guest should not see. */
function toolHidden(policy: BoardSharePolicy, tool: unknown): boolean {
  return typeof tool === 'string' && policy.hiddenTools.includes(tool);
}

/**
 * The shared document as a guest sees it: interviewer cards (when the host
 * hides them) and hidden tools' cards left out. Local layers never get here.
 */
export function audienceSnapshot(
  shared: IdeaBoardSnapshot,
  policy: BoardSharePolicy,
): IdeaBoardSnapshot {
  const base = policy.hideInterviewCards ? withoutInterviewCards(shared) : shared;
  if (!policy.hiddenTools.length) return base;
  const hidden = new Set(
    base.notes
      // The tool the card actually renders: an old card with no tool id shows Polls.
      .filter((note) => note.kind === 'tool' && toolHidden(policy, toolCardOf(note).id))
      .map((note) => note.id),
  );
  if (!hidden.size) return base;
  return {
    ...base,
    notes: base.notes.filter((note) => !hidden.has(note.id)),
    links: base.links.filter((link) => !hidden.has(link.source) && !hidden.has(link.target)),
  };
}

/** The board without anything from a local layer (exports, links, the audience). */
export function sharedOnly<T extends Pick<IdeaBoardSnapshot, 'notes' | 'sections' | 'links'>>(
  board: T,
): T {
  if (
    !board.notes.some((note) => note.visibility) &&
    !board.sections.some((section) => section.visibility) &&
    !board.links.some((link) => link.visibility)
  )
    return board;
  const notes = board.notes.filter((note) => !note.visibility);
  const ids = new Set(notes.map((note) => note.id));
  const sections = board.sections.filter((section) => !section.visibility);
  const sectionIds = new Set(sections.map((section) => section.id));
  return {
    ...board,
    notes: notes.map((note) =>
      note.sectionId && !sectionIds.has(note.sectionId) ? { ...note, sectionId: null } : note,
    ),
    sections,
    links: board.links.filter(
      (link) => !link.visibility && ids.has(link.source) && ids.has(link.target),
    ),
  };
}

/** Toolkit tool id → the store slot that holds its shared state. */
function toolkitSlotFor(tool: string): string {
  return tool === 'rubric' ? 'calibration' : tool;
}

/** Toolkit tools the host hides from guests (share settings), by tool id. */
export function hiddenBoardTools(session: SessionMeta | undefined | null): ReadonlySet<string> {
  return new Set(sanitizeBoardShare(session?.interviewRuntime?.boardShare).hiddenTools);
}

/** Toolkit store slots the host keeps out of what it publishes to the room. */
export function hiddenToolkitSlots(session: SessionMeta | undefined | null): ReadonlySet<string> {
  return new Set(
    sanitizeBoardShare(session?.interviewRuntime?.boardShare).hiddenTools.map(toolkitSlotFor),
  );
}

const DEFAULTS_KEY = 'linear-pad:board-share-defaults';

/** The host's settings for the next room (set before going live). */
export function readShareDefaults(): BoardSharePolicy {
  try {
    const raw = localStorage.getItem(ownedStorageKey(DEFAULTS_KEY));
    return raw ? sanitizeBoardShare(JSON.parse(raw)) : { ...DEFAULT_BOARD_SHARE };
  } catch {
    return { ...DEFAULT_BOARD_SHARE };
  }
}

/**
 * Access and tool choices, without the canvas mode (that belongs to one board).
 * Everything published or saved passes through here, so no View goes out.
 */
function shareDefaultsOf(policy: BoardSharePolicy): BoardSharePolicy {
  const { mode: _mode, ...rest } = policy;
  return { ...rest, guestAccess: chosenAccess(rest.guestAccess) };
}

/**
 * Share settings with `mode` announced. A missing previous policy takes the
 * host's saved access choices so the first publish is a whole policy, not a
 * mode-only blob that would block the defaults from ever applying.
 */
export function boardShareWithMode(previous: unknown, mode: string): BoardSharePolicy {
  const base = previous ? sanitizeBoardShare(previous) : shareDefaultsOf(readShareDefaults());
  return { ...shareDefaultsOf(base), mode };
}

/** A share-panel update that omits mode keeps the mode already on the wire. */
export function mergeBoardShareUpdate(previous: unknown, next: BoardSharePolicy): BoardSharePolicy {
  const mode = next.mode ?? sanitizeBoardShare(previous).mode;
  const rest = shareDefaultsOf(next);
  return mode ? { ...rest, mode } : rest;
}

/** True when publishing `next` would not change what guests already have. */
export function sameBoardShare(previous: unknown, next: BoardSharePolicy): boolean {
  if (!previous || typeof previous !== 'object') return false;
  const prior = sanitizeBoardShare(previous);
  return (
    prior.guestAccess === next.guestAccess &&
    prior.presence === next.presence &&
    prior.hideInterviewCards === next.hideInterviewCards &&
    prior.mode === next.mode &&
    prior.hiddenTools.join('\0') === next.hiddenTools.join('\0')
  );
}

export function writeShareDefaults(policy: BoardSharePolicy): void {
  try {
    localStorage.setItem(ownedStorageKey(DEFAULTS_KEY), JSON.stringify(shareDefaultsOf(policy)));
  } catch {
    // Settings still apply to this room.
  }
}
