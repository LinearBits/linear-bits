/**
 * Who is looking at the board, and what the host lets a candidate do.
 *
 * Room membership comes from the room's live document as well as the relay:
 * while the relay reconnects `isCollaborating` drops to false but the guest is
 * still on the room's board, and treating them as a solo user then handed them
 * edit rights and the interviewer's tools.
 */
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import { DEFAULT_INTERVIEW_SETTINGS, type SessionMeta } from '@/lib/session/types';
import type { IdeaNote } from './ideaBoardDocument';
import type { IdeaNodeEnv } from './ideaNodeTypes';

export type BoardViewerRole = 'solo' | 'host' | 'guest';

/** What a candidate may do on the board (everyone else: everything). */
export interface CandidatePolicy {
  /** Code cards are editable (host setting "candidate can edit code"). */
  codeEditable: boolean;
  /** Pattern hints stay hidden on problem cards. */
  hideHints: boolean;
  /** Links to the Studio (which shows solutions) are left out. */
  hideSolutions: boolean;
}

export const OPEN_POLICY: Readonly<CandidatePolicy> = {
  codeEditable: true,
  hideHints: false,
  hideSolutions: false,
};

/**
 * One frozen object per combination of settings: the board's card memo keys on the
 * policy's identity, and a fresh object per render re-rendered every card of a
 * guest's board on every pan and drag frame.
 */
const POLICIES: ReadonlyMap<string, Readonly<CandidatePolicy>> = new Map(
  [false, true].flatMap((codeEditable) =>
    [false, true].flatMap((hideHints) =>
      [false, true].map((hideSolutions) => {
        const key = `${+codeEditable}${+hideHints}${+hideSolutions}`;
        return [key, Object.freeze({ codeEditable, hideHints, hideSolutions })] as const;
      }),
    ),
  ),
);

export function candidatePolicyFor(session: SessionMeta | undefined): Readonly<CandidatePolicy> {
  const settings = session?.interview ?? DEFAULT_INTERVIEW_SETTINGS;
  const codeEditable = settings.guestCanEditCode !== false;
  const hideHints = settings.hideHints === true;
  const hideSolutions = settings.hideSolutions === true;
  const key = `${+codeEditable}${+hideHints}${+hideSolutions}`;
  return POLICIES.get(key)!;
}

export interface BoardViewer {
  role: BoardViewerRole;
  /** On a room's board (connected, or reconnecting to it). */
  inRoom: boolean;
  policy: CandidatePolicy;
}

export function useBoardViewer(): BoardViewer {
  const collab = useCanvasCollabOptional();
  const { mode } = useYjsCollab();
  const inRoom = !!collab && (collab.isCollaborating || mode === 'transport');
  const role: BoardViewerRole = !inRoom ? 'solo' : collab.isHost ? 'host' : 'guest';
  return {
    role,
    inRoom,
    policy: role === 'guest' ? candidatePolicyFor(collab?.session) : OPEN_POLICY,
  };
}

/** The candidate policy as a card sees it (open unless the viewer is a guest). */
export function candidatePolicy(
  env: Pick<IdeaNodeEnv, 'role' | 'candidatePolicy'>,
): CandidatePolicy {
  return env.role?.() === 'guest' ? (env.candidatePolicy?.() ?? OPEN_POLICY) : OPEN_POLICY;
}

/**
 * Card actions that open or share the Studio, where solutions are one click
 * away. Ids are precise: a card's generic "copy link" (an image, an article)
 * keeps its own id and stays available to candidates.
 */
export const STUDIO_ACTION_IDS: ReadonlySet<string> = new Set([
  'studio',
  'copy-studio-link',
  'open-problem',
  'open-replay',
  'copy-replay-link',
]);

/**
 * Cards as a candidate under hidden hints may read them in an export, the
 * outline or a copied board: a memory room keeps its place and links but loses
 * its name, notes, cue and scene, which give its pattern away.
 */
export function withoutRoomHints<T extends Pick<IdeaNote, 'kind'>>(notes: T[]): T[] {
  if (!notes.some((note) => note.kind === 'room')) return notes;
  return notes.map((note) =>
    note.kind === 'room'
      ? { ...note, title: 'Memory room', body: '', meta: {}, referenceId: '', palaceId: '' }
      : note,
  );
}
