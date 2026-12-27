import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type * as Y from 'yjs';
import { pushAppToast } from '@/lib/hooks/toastBridge';
import { useCanvasCollabOptional } from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  addStudyAgendaItem,
  addStudyCard,
  addStudyPost,
  addStudyProblem,
  readStudyBoard,
  removeStudyAgendaItem,
  removeStudyCard,
  removeStudyPost,
  removeStudyProblem,
  setStudyAgendaDone,
  setStudyFocus,
  shareStudyBoard,
  STUDY_BOARD_LIMITS,
  studyBoardFull,
  studyBoardMaps,
  toggleStudyReaction,
  updateStudyBrief,
  updateStudyCard,
  updateStudyCardTags,
  updateStudyProblem,
  updateStudyProblemNotes,
  type StudyBoardCollection,
  type StudyBoardSnapshot,
  type StudyCardSeed,
  type StudyProblem,
} from './studyBoardDocument';
import { getLocalStudyBoardDoc } from './localStudyBoardDoc';
import { useBoardLocalOwner } from '../board/boardLocalOwner';
import { boardSharePolicyOf } from '../board/boardSharePolicy';

const FULL_NOUN: Record<StudyBoardCollection, string> = {
  agenda: 'agenda items',
  problems: 'problems',
  cards: 'memory cards',
  posts: 'discussion posts',
};

/** Whether `collection` is full, saying so: an add past the cap is refused. */
function refuseWhenFull(doc: Y.Doc, collection: StudyBoardCollection): boolean {
  if (!studyBoardFull(doc, collection)) return false;
  pushAppToast(
    `This board holds up to ${STUDY_BOARD_LIMITS[collection]} ${FULL_NOUN[collection]}. Remove some to add more.`,
    'bad',
  );
  return true;
}

const EMPTY: StudyBoardSnapshot = {
  brief: '',
  agenda: [],
  problems: [],
  cards: [],
  posts: [],
  focusId: '',
  reactions: [],
};

/**
 * `author` is the name written on what this viewer adds; `authorId` a stable id
 * for them (reactions are theirs by id, so two people with one name stay two).
 */
export function useStudyBoardDocument(author: string, authorId = '') {
  const runtime = useAppRuntime();
  const { doc: remoteDoc, synced, status, mode, retry, persistenceError, rejoin } = useYjsCollab();
  const collab = useCanvasCollabOptional();
  // The device desk is the signed-in account's own: when another account (or a
  // guest) takes over this browser, this re-renders and hands back theirs.
  useBoardLocalOwner();
  const localDoc = getLocalStudyBoardDoc(runtime);
  // The room document is writable only after its first sync. Until then the
  // host of a new room keeps the device-local desk, which seeds it. A host
  // rejoining a room this device already held waits: that room is seeded, so
  // the desk would only hide it. A guest does not write the desk while waiting
  // to join, or their notes would seed a later room of their own.
  const attached = mode === 'transport' && !!remoteDoc && synced;
  const hostScope = collab?.room ?? remoteDoc ?? null;
  const latchedHostRef = useRef<{ scope: unknown; host: boolean }>({
    scope: hostScope,
    host: false,
  });
  if (mode !== 'transport' || latchedHostRef.current.scope !== hostScope) {
    latchedHostRef.current = { scope: hostScope, host: false };
  }
  if (collab?.isCollaborating) {
    latchedHostRef.current.host = collab.isHost;
  } else if (collab?.isHost) {
    latchedHostRef.current.host = true;
  }
  const isHost = !collab || collab.isHost || latchedHostRef.current.host;
  const stageLocally = mode === 'transport' && !attached && !rejoin && isHost;
  const waiting = mode === 'transport' && !attached && !stageLocally;
  const active = waiting ? null : attached ? remoteDoc : localDoc;
  const ready = !!active;
  const local = !attached;
  // A guest writes what the room's board policy allows: View (a lock, or a
  // spectator's seat) writes nothing, Comment only joins the discussion. Hosts
  // and the device desk write all.
  const session = collab?.session;
  const guestAccess =
    attached && !!collab && !collab.isHost
      ? boardSharePolicyOf(session, collab.role).guestAccess
      : 'edit';
  const canEdit = guestAccess === 'edit';
  const canDiscuss = guestAccess !== 'view';
  // Any post may be taken back by the room's host, or on the device desk.
  const canModerate = !attached || !!collab?.isHost;
  const [snapshot, setSnapshot] = useState<StudyBoardSnapshot>(EMPTY);

  useEffect(() => {
    if (!active) {
      setSnapshot(EMPTY);
      return;
    }
    const maps = studyBoardMaps(active);
    // Observers only mark the board dirty; it is re-read once per transaction,
    // not once per map a transaction touched.
    let dirty = false;
    const mark = () => {
      dirty = true;
    };
    // Each read keeps what did not change (`shareStudyBoard`), so a view of
    // one slice skips the re-render when a teammate edits another.
    const read = () => setSnapshot((prev) => shareStudyBoard(prev, readStudyBoard(active)));
    const flush = () => {
      if (!dirty) return;
      dirty = false;
      read();
    };
    read();
    maps.brief.observe(mark);
    maps.agenda.observeDeep(mark);
    maps.problems.observe(mark);
    maps.progress.observe(mark);
    maps.cards.observeDeep(mark);
    maps.posts.observe(mark);
    maps.notes.observeDeep(mark);
    maps.focus.observe(mark);
    maps.reactions.observe(mark);
    active.on('afterTransaction', flush);
    return () => {
      maps.brief.unobserve(mark);
      maps.agenda.unobserveDeep(mark);
      maps.problems.unobserve(mark);
      maps.progress.unobserve(mark);
      maps.cards.unobserveDeep(mark);
      maps.posts.unobserve(mark);
      maps.notes.unobserveDeep(mark);
      maps.focus.unobserve(mark);
      maps.reactions.unobserve(mark);
      active.off('afterTransaction', flush);
    };
  }, [active]);

  // The device desk has one reactor; a room needs the viewer's own id.
  const reactor = useMemo(
    () => ({ id: authorId || 'local-self', name: author }),
    [authorId, author],
  );
  const actions = useMemo(() => {
    const withDoc = <T>(write: (current: NonNullable<typeof active>) => T): T | undefined =>
      active && canEdit ? write(active) : undefined;
    const discuss = <T>(write: (current: NonNullable<typeof active>) => T): T | undefined =>
      active && canDiscuss ? write(active) : undefined;
    return {
      updateBrief: (value: string) => withDoc((current) => updateStudyBrief(current, value)),
      addAgendaItem: (text: string) =>
        withDoc((current) =>
          refuseWhenFull(current, 'agenda') ? undefined : addStudyAgendaItem(current, text, author),
        ),
      addAgendaItems: (texts: readonly string[]) =>
        withDoc((current) => {
          const valid = texts.filter((t) => t.trim());
          if (!valid.length) return [];
          let capped = false;
          const added: string[] = [];
          const at = Date.now();
          current.transact(() => {
            for (const text of valid) {
              if (studyBoardFull(current, 'agenda')) {
                capped = true;
                break;
              }
              // Steps are ordered by time: one shared instant would shuffle them.
              const id = addStudyAgendaItem(current, text, author, at + added.length);
              if (id) added.push(id);
            }
          });
          if (capped) {
            pushAppToast(
              `This board holds up to ${STUDY_BOARD_LIMITS.agenda} ${FULL_NOUN.agenda}. Remove some to add more.`,
              'bad',
            );
          }
          return added;
        }),
      setAgendaDone: (itemId: string, done: boolean) =>
        withDoc((current) => setStudyAgendaDone(current, itemId, done)),
      removeAgendaItem: (itemId: string) =>
        withDoc((current) => removeStudyAgendaItem(current, itemId)),
      addProblem: (problem: Pick<StudyProblem, 'id' | 'title' | 'difficulty'>) =>
        withDoc((current) =>
          refuseWhenFull(current, 'problems')
            ? undefined
            : addStudyProblem(current, problem, author),
        ),
      removeProblem: (problemId: string) =>
        withDoc((current) => removeStudyProblem(current, problemId)),
      updateProblem: (
        problemId: string,
        change: Partial<Pick<StudyProblem, 'status' | 'assignee' | 'assigneeId' | 'priority'>>,
      ) => withDoc((current) => updateStudyProblem(current, problemId, change)),
      updateProblemNotes: (problemId: string, value: string) =>
        withDoc((current) => updateStudyProblemNotes(current, problemId, value)),
      setFocus: (problemId: string) => withDoc((current) => setStudyFocus(current, problemId)),
      addCard: (seed?: StudyCardSeed) =>
        withDoc((current) =>
          refuseWhenFull(current, 'cards')
            ? undefined
            : addStudyCard(current, author, seed, reactor.id),
        ),
      updateCard: (cardId: string, side: 'front' | 'back', value: string) =>
        withDoc((current) => updateStudyCard(current, cardId, side, value)),
      updateCardTags: (cardId: string, value: string) =>
        withDoc((current) => updateStudyCardTags(current, cardId, value)),
      removeCard: (cardId: string) => withDoc((current) => removeStudyCard(current, cardId)),
      addPost: (text: string, problemId?: string, parentId?: string) =>
        discuss((current) =>
          refuseWhenFull(current, 'posts')
            ? undefined
            : addStudyPost(current, text, author, problemId, parentId, reactor.id),
        ),
      removePost: (postId: string) =>
        discuss((current) => removeStudyPost(current, postId, reactor, canModerate)),
      toggleReaction: (postId: string, emoji: string) =>
        discuss((current) => toggleStudyReaction(current, postId, emoji, reactor)),
    };
  }, [active, author, reactor, canEdit, canDiscuss, canModerate]);

  return useMemo(
    () => ({
      ...snapshot,
      ready,
      local,
      /** Whether this viewer may change the desk, and may post or react. */
      canEdit,
      canDiscuss,
      /** Whether this viewer may remove anyone's post, not only their own. */
      canModerate,
      /** Who this viewer reacts as (`StudyDiscussion` marks their own reactions). */
      reactor,
      status,
      mode,
      retry,
      persistenceError,
      ...actions,
    }),
    [
      snapshot,
      ready,
      local,
      canEdit,
      canDiscuss,
      canModerate,
      reactor,
      status,
      mode,
      retry,
      persistenceError,
      actions,
    ],
  );
}

export type StudyBoardApi = ReturnType<typeof useStudyBoardDocument>;
