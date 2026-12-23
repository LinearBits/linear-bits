import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { sharedRailMap } from './boardToolRail';
import type { CommentAuthor } from './ideaBoardComments';
import { ideaBoardMaps } from './ideaBoardDocument';
import { writeLive } from './ideaBoardPresentLive';
import { ideaBoardRunMap } from './ideaBoardRun';
import { copyPrivateLayer, privateLayerKey, seedRoomBoard } from './ideaBoardPrivateLayer';
import { exportLocalIdeaBoardToRemote } from './localIdeaBoardDoc';
import { readStudyBoard } from '../study/studyBoardDocument';
import { exportLocalStudyBoardToRemote, studyBoardHasContent } from '../study/localStudyBoardDoc';
import type * as Y from 'yjs';

/** Written into the room once it is seeded, so a host reload never seeds it again. */
const ROOM_SEED_MAP = 'roomSeed';

/**
 * A solo rehearsal's moment-to-moment state (a running flow, a live show, the
 * rail's running session and spotlight) stays home: the room starts at rest.
 */
function dropTransientState(copy: Y.Doc): void {
  ideaBoardRunMap(copy).clear();
  writeLive(copy, null);
  const rail = sharedRailMap(copy);
  rail.delete('session');
  rail.delete('spotlight');
}

/**
 * First sync of a new room. Interview rooms inherit the host's prep board.
 * Study rooms do too, without interviewer cards, and also take the local
 * Shared Desk. A problem canvas keeps its own idea-board seed and only
 * receives the desk.
 */
export function seedLiveRoom(
  remote: Y.Doc,
  options: {
    studyLike: boolean;
    problemCanvas: boolean | string;
    room: string | null | undefined;
    interviewCards: 'host' | 'share';
    host: CommentAuthor | null;
  },
  runtime: AppRuntime = currentAppRuntime(),
): void {
  // Seeding is once per room, not once per load: a host who reloads a room
  // the group has emptied (or only uses the desk) must not push their whole
  // prep board and desk into it. A room that already holds work and has no
  // marker predates it and counts as seeded.
  const seed = remote.getMap<boolean>(ROOM_SEED_MAP);
  if (seed.get('seeded')) return;
  const board = ideaBoardMaps(remote);
  const fresh =
    !board.notes.size &&
    !board.sections.size &&
    !board.links.size &&
    !studyBoardHasContent(readStudyBoard(remote));
  if (!fresh) {
    seed.set('seeded', true);
    return;
  }
  const exportBoard = (doc: Y.Doc, prepare: (copy: Y.Doc) => void) =>
    exportLocalIdeaBoardToRemote(
      doc,
      (copy) => {
        dropTransientState(copy);
        prepare(copy);
      },
      options.host,
      runtime,
    );
  if (options.problemCanvas) {
    const deskOk = exportLocalStudyBoardToRemote(remote, runtime);
    if (typeof options.problemCanvas === 'string') {
      copyPrivateLayer(options.problemCanvas, privateLayerKey(options.room), runtime);
    }
    if (deskOk) seed.set('seeded', true);
    return;
  }
  if (options.studyLike) {
    const boardOk = seedRoomBoard(
      remote,
      options.room,
      { interviewCards: 'drop' },
      exportBoard,
      runtime,
    );
    const deskOk = exportLocalStudyBoardToRemote(remote, runtime);
    if (boardOk || deskOk) seed.set('seeded', true);
    return;
  }
  const boardOk = seedRoomBoard(
    remote,
    options.room,
    { interviewCards: options.interviewCards },
    exportBoard,
    runtime,
  );
  if (boardOk) seed.set('seeded', true);
}
