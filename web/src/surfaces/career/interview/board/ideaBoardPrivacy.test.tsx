/** @vitest-environment happy-dom */
import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { SessionMeta } from '@/lib/session/types';
import {
  addIdeaNote,
  addIdeaSection,
  ideaBoardMaps,
  readIdeaBoard,
  removeIdeaNote,
  updateIdeaNote,
} from './ideaBoardDocument';
import { setAudiencePreview, setScreenSafe } from './boardShareView';
import {
  boardMarkdown,
  encodeBoardShare,
  decodeBoardShare,
  exportBoardJson,
} from './ideaBoardShare';
import { withSessionBoard, sessionBoardOf } from './ideaBoardSessionCopy';
import {
  privateLayerDoc,
  privateLayerKey,
  resetPrivateLayers,
  seedRoomBoard,
} from './ideaBoardPrivateLayer';
import {
  exportLocalIdeaBoardToRemote,
  getLocalIdeaBoardDoc,
  resetLocalIdeaBoard,
} from './localIdeaBoardDoc';
import { useIdeaBoardDocument } from './useIdeaBoardDocument';
import { readShareDefaults, writeShareDefaults } from './boardSharePolicy';
import { copyIdeaSelection } from './ideaBoardClipboard';
import type { BoardShareSettings } from '@/lib/session/types';

const room = vi.hoisted(() => ({
  yjs: {
    doc: null as Y.Doc | null,
    synced: true,
    mode: 'transport' as 'transport' | 'off',
    status: 'connected',
    persistenceError: null,
    retry: () => {},
  },
  collab: {
    isHost: true,
    isCollaborating: true,
    room: 'ROOM1',
    session: { kind: 'interview' } as SessionMeta,
  },
}));

vi.mock('@/surfaces/collaboration/collab/yjs/YjsCollabContext', () => ({
  useYjsCollab: () => room.yjs,
}));
vi.mock('@/surfaces/collaboration/collab/canvasCollabContext', () => ({
  useCanvasCollabOptional: () => room.collab,
}));

/** Every string a guest's client would receive from the room's document. */
function wire(doc: Y.Doc): string {
  return new TextDecoder().decode(Y.encodeStateAsUpdate(doc));
}

function policy(patch: Partial<BoardShareSettings>): SessionMeta {
  return {
    kind: 'interview',
    interviewRuntime: {
      timer: { durationMs: 0, running: false, endsAt: null, remainingMs: 0 },
      locked: false,
      hostFollow: false,
      hostFrameFollow: false,
      boardShare: {
        guestAccess: 'edit',
        presence: true,
        hideInterviewCards: true,
        hiddenTools: [],
        ...patch,
      },
    },
  };
}

let remote: Y.Doc;
let runtime: AppRuntime;
const wrapper = ({ children }: { children: ReactNode }) => (
  <RuntimeProvider runtime={runtime}>{children}</RuntimeProvider>
);

beforeEach(() => {
  runtime = createTestRuntime();
  remote = new Y.Doc();
  room.yjs.doc = remote;
  room.collab.isHost = true;
  room.collab.session = policy({});
});

afterEach(() => {
  act(() => {
    setAudiencePreview(false, runtime);
    setScreenSafe(false, runtime);
  });
  resetPrivateLayers({ clear: true }, runtime);
  resetLocalIdeaBoard(runtime);
  localStorage.clear();
});

const host = () => renderHook(() => useIdeaBoardDocument('Host', true, 'host-1'), { wrapper });
const guest = () => {
  room.collab.isHost = false;
  return renderHook(() => useIdeaBoardDocument('Guest', true, 'guest-1'), { wrapper });
};

describe('private layer', () => {
  it('keeps a private card out of the room document and badges it locally', () => {
    const { result } = host();
    let id: string | undefined;
    act(() => {
      id = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Salary range 180k' });
    });
    expect(wire(remote)).toContain('Salary range 180k');
    act(() => {
      expect(result.current.setVisibility({ notes: [id!] }, 'private')).toBe(true);
    });
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
    expect(wire(remote)).not.toContain('Salary range 180k');
    const note = result.current.notes.find((item) => item.id === id);
    expect(note?.visibility).toBe('private');
    expect(result.current.layerOf(id!)).toBe('private');
    // Edits to a private card stay local too.
    act(() => {
      result.current.updateNote(id!, { title: 'Offer ceiling 200k' });
    });
    expect(wire(remote)).not.toContain('Offer ceiling');
    expect(result.current.notes.find((item) => item.id === id)?.title).toBe('Offer ceiling 200k');
  });

  it("adds the copy of a private frame to this browser's layer, never the room's", () => {
    const { result } = host();
    let section: string | undefined;
    act(() => {
      section = result.current.addSection({ x: 0, y: 0 });
    });
    act(() => {
      result.current.updateSection(section!, { title: 'Comp bands 180k' });
      result.current.setVisibility({ sections: [section!] }, 'host');
    });
    let copy: string | undefined;
    act(() => {
      copy = result.current.addSection({ x: 800, y: 0 }, { like: section! });
    });
    act(() => {
      result.current.updateSection(copy!, { title: 'Comp bands 180k (copy)' });
    });
    expect(result.current.layerOf(copy!)).toBe('host');
    expect(readIdeaBoard(remote).sections).toHaveLength(0);
    expect(wire(remote)).not.toContain('Comp bands');
  });

  it('undoes and redoes a layer move as one step', () => {
    const { result } = host();
    let id: string | undefined;
    act(() => {
      id = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Draft' });
    });
    act(() => {
      result.current.checkpoint();
      result.current.setVisibility({ notes: [id!] }, 'private');
    });
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
    act(() => result.current.undo());
    expect(readIdeaBoard(remote).notes.map((note) => note.id)).toEqual([id]);
    expect(result.current.layerOf(id!)).toBe('shared');
    act(() => result.current.redo());
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
    expect(result.current.layerOf(id!)).toBe('private');
  });

  it('shares a private card back, with its links to shared cards', () => {
    const { result } = host();
    let a: string | undefined;
    let b: string | undefined;
    act(() => {
      a = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Shared' });
      b = result.current.addNote({ x: 400, y: 0 }, null, { title: 'Mine' });
    });
    act(() => {
      result.current.setVisibility({ notes: [b!] }, 'private');
    });
    act(() => {
      result.current.addLink(a!, b!, {}, 'secret why');
    });
    expect(wire(remote)).not.toContain('secret why');
    expect(result.current.links.map((link) => link.visibility)).toEqual(['private']);
    act(() => {
      result.current.setVisibility({ notes: [b!] }, 'shared');
    });
    expect(readIdeaBoard(remote).links.map((link) => link.label)).toEqual(['secret why']);
  });

  it('pastes copies of private cards into the local layer, never the room', () => {
    const { result } = host();
    let a: string | undefined;
    let b: string | undefined;
    act(() => {
      a = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Shared plan' });
      b = result.current.addNote({ x: 400, y: 0 }, null, { title: 'Offer ceiling 200k' });
    });
    act(() => {
      result.current.setVisibility({ notes: [b!] }, 'private');
    });
    act(() => {
      result.current.addLink(a!, b!, {}, 'why');
    });
    expect(wire(remote)).not.toContain('Offer ceiling');
    const clip = copyIdeaSelection(result.current, [a!, b!])!;
    let pasted: string[] = [];
    act(() => {
      result.current.checkpoint();
      pasted = result.current.paste(clip, { x: 1000, y: 500 }, () => ({
        width: 280,
        height: 184,
      }));
    });
    expect(pasted).toHaveLength(2);
    expect(wire(remote)).not.toContain('Offer ceiling');
    expect(
      readIdeaBoard(remote)
        .notes.map((note) => note.title)
        .sort(),
    ).toEqual(['Shared plan', 'Shared plan']);
    const copies = result.current.notes.filter((note) => pasted.includes(note.id));
    const byTitle = Object.fromEntries(copies.map((note) => [note.title, note]));
    expect(byTitle['Offer ceiling 200k']?.visibility).toBe('private');
    expect(byTitle['Shared plan']?.visibility).toBeUndefined();
    expect([byTitle['Shared plan']?.x, byTitle['Offer ceiling 200k']?.x]).toEqual([1000, 1400]);
    const copyLink = result.current.links.find(
      (link) => link.source === byTitle['Shared plan']?.id,
    );
    expect(copyLink).toMatchObject({
      target: byTitle['Offer ceiling 200k']?.id,
      visibility: 'private',
    });
    act(() => result.current.undo());
    expect(result.current.notes.filter((note) => pasted.includes(note.id))).toHaveLength(0);
  });

  it("keeps private cards' objects across a peer's edits, so they do not re-render", () => {
    const { result } = host();
    let shared: string | undefined;
    let secret: string | undefined;
    let other: string | undefined;
    act(() => {
      shared = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Plan' });
      secret = result.current.addNote({ x: 400, y: 0 }, null, { title: 'Ceiling' });
      other = result.current.addNote({ x: 800, y: 0 }, null, { title: 'Walk-away' });
    });
    act(() => {
      result.current.setVisibility({ notes: [secret!, other!] }, 'private');
    });
    act(() => {
      result.current.addLink(shared!, secret!, {}, 'why');
    });
    const before = result.current.notes.find((note) => note.id === secret);
    const link = result.current.links.find((item) => item.target === secret);
    expect(link?.visibility).toBe('private');

    // A peer types on the shared card.
    act(() => updateIdeaNote(remote, shared!, { title: 'Plan v2' }));
    expect(result.current.notes.find((note) => note.id === shared)?.title).toBe('Plan v2');
    expect(result.current.notes.find((note) => note.id === secret)).toBe(before);
    expect(result.current.links.find((item) => item.target === secret)).toBe(link);

    // Editing one private card gives only that card a new object.
    const untouched = result.current.notes.find((note) => note.id === other);
    act(() => {
      result.current.updateNote(secret!, { title: 'Ceiling 200k' });
    });
    expect(result.current.notes.find((note) => note.id === secret)?.title).toBe('Ceiling 200k');
    expect(result.current.notes.find((note) => note.id === other)).toBe(untouched);

    // The local link goes once a peer deletes its shared end.
    act(() => removeIdeaNote(remote, shared!));
    expect(result.current.links.find((item) => item.target === secret)).toBeUndefined();
  });

  it('keeps a pasted link between two host-only copies host-only', () => {
    const { result } = host();
    let a: string | undefined;
    let b: string | undefined;
    act(() => {
      a = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Probe A' });
      b = result.current.addNote({ x: 400, y: 0 }, null, { title: 'Probe B' });
    });
    act(() => {
      result.current.setVisibility({ notes: [a!, b!] }, 'host');
    });
    act(() => {
      result.current.addLink(a!, b!, {}, 'then');
    });
    expect(result.current.links[0]?.visibility).toBe('host');
    const clip = copyIdeaSelection(result.current, [a!, b!])!;
    let pasted: string[] = [];
    act(() => {
      pasted = result.current.paste(clip, { x: 0, y: 600 }, () => ({ width: 280, height: 184 }));
    });
    expect(pasted).toHaveLength(2);
    const copyLink = result.current.links.find((link) => pasted.includes(link.source));
    expect(copyLink).toMatchObject({ label: 'then', visibility: 'host' });
    expect(result.current.layerOf(copyLink!.id)).toBe('host');
  });

  it('a private section takes its cards with it, and new cards dropped in stay private', () => {
    const { result } = host();
    let section: string | undefined;
    act(() => {
      section = result.current.addSection({ x: 0, y: 0 });
    });
    act(() => {
      result.current.addNote({ x: 20, y: 80 }, section!, { title: 'Inside' });
    });
    act(() => {
      result.current.setVisibility({ sections: [section!] }, 'host');
    });
    expect(readIdeaBoard(remote).sections).toHaveLength(0);
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
    act(() => {
      result.current.addNote({ x: 40, y: 120 }, section!, { title: 'Later note' });
    });
    expect(wire(remote)).not.toContain('Later note');
    expect(result.current.notes.find((note) => note.title === 'Later note')?.visibility).toBe(
      'host',
    );
  });

  it('keeps interviewer cards in the host layer and clears ones already in the room', () => {
    addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, {
      kind: 'interview',
      title: 'Scorecard: weak on graphs',
      meta: { panel: 'scorecard' },
    });
    const { result } = host();
    // Interview panels live in the mode dock now: a card left in the room is
    // removed rather than moved, so it never reaches a guest.
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
    expect(wire(remote)).not.toContain('Scorecard: weak on graphs');
    expect(result.current.notes).toHaveLength(0);
    act(() => {
      result.current.addNote({ x: 0, y: 300 }, null, {
        kind: 'interview',
        title: 'Questions to ask',
        meta: { panel: 'questions' },
      });
    });
    expect(wire(remote)).not.toContain('Questions to ask');
  });

  it('leaves private and host-only cards out of links, files and Markdown', async () => {
    const { result } = host();
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'Public plan' });
      const id = result.current.addNote({ x: 300, y: 0 }, null, { title: 'Private hunch' });
      result.current.setVisibility({ notes: [id!] }, 'private');
    });
    const board = result.current;
    expect(board.exportable.notes.map((note) => note.title)).toEqual(['Public plan']);
    // Even handed the full view, the encoders drop local items.
    const decoded = await decodeBoardShare(await encodeBoardShare(board));
    expect(decoded?.notes.map((note) => note.title)).toEqual(['Public plan']);
    expect(exportBoardJson(board)).not.toContain('Private hunch');
    expect(boardMarkdown(board)).not.toContain('Private hunch');
  });

  it('saves host-only cards for the debrief but never private ones', () => {
    const { result } = host();
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, {
        kind: 'interview',
        title: 'Scorecard',
        meta: { panel: 'scorecard' },
      });
      const id = result.current.addNote({ x: 300, y: 0 }, null, { title: 'Private hunch' });
      result.current.setVisibility({ notes: [id!] }, 'private');
    });
    const saved = sessionBoardOf(
      withSessionBoard({}, remote, privateLayerDoc(privateLayerKey('ROOM1'), runtime)),
    );
    expect(saved?.notes.map((note) => note.title)).toEqual(['Scorecard']);
  });
});

describe('interviewer cards and the host switch', () => {
  const interviewCard = () =>
    addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { kind: 'interview', title: 'Scorecard' })!;

  it('takes interviewer cards out of the room while the host keeps them', () => {
    interviewCard();
    host();
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
  });

  it('leaves them in the room when "Interviewer cards stay with you" is off', () => {
    room.collab.session = policy({ hideInterviewCards: false });
    const id = interviewCard();
    const { rerender } = host();
    rerender();
    expect(readIdeaBoard(remote).notes.map((note) => note.id)).toEqual([id]);
  });

  it("reads the host's saved default before the room has a policy", () => {
    room.collab.session = { kind: 'interview' } as SessionMeta;
    writeShareDefaults({ ...readShareDefaults(), hideInterviewCards: false });
    const id = interviewCard();
    host();
    expect(readIdeaBoard(remote).notes.map((note) => note.id)).toEqual([id]);
  });
});

describe('guest permissions in the write path', () => {
  it('a room still published with the retired View reads as Comment', () => {
    const id = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { title: 'Host card' })!;
    room.collab.session = policy({ guestAccess: 'view' });
    const { result } = guest();
    act(() => {
      result.current.addNote({ x: 0, y: 300 }, null, { kind: 'question', title: 'Q?' });
      result.current.updateNote(id, { title: 'Defaced' });
      result.current.moveNotes([{ id, x: 999, y: 999 }]);
      result.current.removeNote(id);
      result.current.addSection({ x: 0, y: 0 });
    });
    const shared = readIdeaBoard(remote);
    expect(shared.notes.map((note) => [note.title, note.x]).sort()).toEqual([
      ['Host card', 0],
      ['Q?', 0],
    ]);
    expect(shared.sections).toHaveLength(0);
  });

  it('a locked board is view-only whatever the policy says', () => {
    room.collab.session = {
      ...policy({ guestAccess: 'edit' }),
      interviewRuntime: { ...policy({}).interviewRuntime!, locked: true },
    };
    const { result } = guest();
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'Sneaky' });
    });
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
  });

  it('comment access adds notes and changes only the guest’s own', () => {
    const hostCard = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { title: 'Host card' })!;
    room.collab.session = policy({ guestAccess: 'comment' });
    const { result } = guest();
    let mine: string | undefined;
    act(() => {
      mine = result.current.addNote({ x: 0, y: 300 }, null, { kind: 'question', title: 'Q?' });
      result.current.addNote({ x: 0, y: 600 }, null, { kind: 'code', title: 'Code' });
      result.current.addSection({ x: 0, y: 0 });
    });
    expect(
      readIdeaBoard(remote)
        .notes.map((note) => note.title)
        .sort(),
    ).toEqual(['Host card', 'Q?']);
    act(() => {
      result.current.updateNote(hostCard, { title: 'Defaced' });
      result.current.moveNotes([
        { id: hostCard, x: 500, y: 500 },
        { id: mine!, x: 50, y: 350 },
      ]);
      result.current.updateNote(mine!, { title: 'Better question?' });
      result.current.toggleVote(hostCard);
      result.current.removeNote(hostCard);
      result.current.setNoteMeta(mine!, { owner: 'someone-else' });
    });
    const after = readIdeaBoard(remote);
    const host = after.notes.find((note) => note.id === hostCard)!;
    const own = after.notes.find((note) => note.id === mine)!;
    expect([host.title, host.x, host.votes]).toEqual(['Host card', 0, ['guest-1']]);
    expect([own.title, own.x, own.meta.owner]).toEqual(['Better question?', 50, 'guest-1']);
    expect(after.sections).toHaveLength(0);
    // Cards say so up front: the host's reads as view-only, the guest's own as editable.
    expect(result.current.mayEditNote(hostCard)).toBe(false);
    expect(result.current.mayEditNote(mine!)).toBe(true);
  });

  it('comment access only offers links between the guest’s own cards', () => {
    const a = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(remote, { x: 300, y: 0 }, 'Host', null, { title: 'B' })!;
    room.collab.session = policy({ guestAccess: 'comment' });
    const { result } = guest();
    let mine: string | undefined;
    let other: string | undefined;
    act(() => {
      mine = result.current.addNote({ x: 0, y: 300 }, null, { kind: 'question', title: 'Q1' });
      other = result.current.addNote({ x: 300, y: 300 }, null, { kind: 'idea', title: 'I1' });
    });
    expect(result.current.canLink(a, b)).toBe(false);
    expect(result.current.canLink(mine!, a)).toBe(false);
    expect(result.current.canLink(a, mine!)).toBe(false);
    expect(result.current.canLink(mine!, other!)).toBe(true);
    // Reconnecting a shared link is a link edit: refused under comment access.
    let link: string | undefined;
    act(() => {
      link = result.current.addLink(mine!, other!);
    });
    expect(link).toBeTruthy();
    expect(result.current.canLink(other!, mine!, link)).toBe(false);
  });

  it('comment access pastes plain notes as its own, as it duplicates, and leaves the rest out', () => {
    const q = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { kind: 'question', title: 'Q' })!;
    const d = addIdeaNote(remote, { x: 300, y: 0 }, 'Host', null, {
      kind: 'decision',
      title: 'D',
    })!;
    const code = addIdeaNote(remote, { x: 600, y: 0 }, 'Host', null, {
      kind: 'code',
      title: 'Code',
    })!;
    const clip = copyIdeaSelection(readIdeaBoard(remote), [q, d, code])!;
    expect(clip.notes).toHaveLength(3);
    room.collab.session = policy({ guestAccess: 'comment' });
    const { result } = guest();
    let pasted: string[] = [];
    act(() => {
      pasted = result.current.paste(clip, { x: 0, y: 800 }, () => ({ width: 200, height: 120 }));
    });
    expect(pasted).toHaveLength(2);
    const copies = readIdeaBoard(remote).notes.filter((note) => pasted.includes(note.id));
    expect(copies.map((note) => note.title).sort()).toEqual(['D', 'Q']);
    // The copies are the guest's, so comment access may change them afterwards.
    expect(copies.every((note) => note.meta.owner === 'guest-1')).toBe(true);
    expect(readIdeaBoard(remote).notes.filter((note) => note.kind === 'code')).toHaveLength(1);
  });

  it('view access pastes nothing', () => {
    const q = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { kind: 'question', title: 'Q' })!;
    const clip = copyIdeaSelection(readIdeaBoard(remote), [q])!;
    room.collab.session = policy({ guestAccess: 'comment' });
    room.collab.session.interviewRuntime!.locked = true;
    const { result } = guest();
    let pasted: string[] = [];
    act(() => {
      pasted = result.current.paste(clip, { x: 0, y: 800 }, () => ({ width: 200, height: 120 }));
    });
    expect(pasted).toEqual([]);
    expect(readIdeaBoard(remote).notes).toHaveLength(1);
  });

  it('edit access links any shared cards', () => {
    const a = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { title: 'A' })!;
    const b = addIdeaNote(remote, { x: 300, y: 0 }, 'Host', null, { title: 'B' })!;
    const { result } = guest();
    expect(result.current.canLink(a, b)).toBe(true);
    let link: string | undefined;
    act(() => {
      link = result.current.addLink(a, b);
    });
    expect(result.current.canLink(b, a, link)).toBe(true);
  });

  it('a guest cannot write to cards hidden from them', () => {
    // An interviewer card left in the room by an older client.
    const hidden = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, {
      kind: 'interview',
      title: 'Scorecard',
      meta: { panel: 'scorecard' },
    })!;
    const { result } = guest();
    expect(result.current.notes).toHaveLength(0);
    act(() => {
      result.current.updateNote(hidden, { title: 'Peeked' });
      result.current.removeNote(hidden);
    });
    expect(readIdeaBoard(remote).notes.map((note) => note.title)).toEqual(['Scorecard']);
  });

  it('hidden toolkit tools drop out of a guest’s board', () => {
    addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { kind: 'tool', meta: { tool: 'polls' } });
    addIdeaNote(remote, { x: 0, y: 600 }, 'Host', null, { kind: 'tool', meta: { tool: 'timer' } });
    room.collab.session = policy({ hiddenTools: ['polls'] });
    const { result } = guest();
    expect(result.current.notes.map((note) => note.meta.tool)).toEqual(['timer']);
  });
});

describe('this screen', () => {
  it('audience view shows the host exactly what a guest gets, read-only', () => {
    addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { title: 'Shared' });
    const { result } = host();
    act(() => {
      const id = result.current.addNote({ x: 300, y: 0 }, null, { title: 'Mine' });
      result.current.setVisibility({ notes: [id!] }, 'private');
      result.current.addNote({ x: 0, y: 300 }, null, {
        kind: 'interview',
        meta: { panel: 'scorecard' },
      });
    });
    expect(result.current.notes).toHaveLength(3);
    act(() => setAudiencePreview(true, runtime));
    expect(result.current.notes.map((note) => note.title)).toEqual(['Shared']);
    expect(result.current.canEdit).toBe(false);
    act(() => setAudiencePreview(false, runtime));
    expect(result.current.notes).toHaveLength(3);
  });

  it('in an interview, audience view also leaves out tool cards candidates never get', () => {
    addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { title: 'Shared' });
    addIdeaNote(remote, { x: 0, y: 600 }, 'Host', null, { kind: 'tool', meta: { tool: 'retro' } });
    const { result } = host();
    act(() => setAudiencePreview(true, runtime));
    expect(result.current.notes.map((note) => note.title)).toEqual(['Shared']);
    act(() => setAudiencePreview(false, runtime));
    expect(result.current.notes).toHaveLength(2);
  });

  it('screen-share safe hides the local layer and interviewer cards', () => {
    const { result } = host();
    act(() => {
      result.current.addNote({ x: 0, y: 0 }, null, { title: 'Shared' });
      const id = result.current.addNote({ x: 300, y: 0 }, null, { title: 'Mine' });
      result.current.setVisibility({ notes: [id!] }, 'private');
    });
    act(() => setScreenSafe(true, runtime));
    expect(result.current.notes.map((note) => note.title)).toEqual(['Shared']);
    expect(document.documentElement.hasAttribute('data-board-screen-safe')).toBe(true);
  });

  it('a solo board keeps private cards out of what goes live', () => {
    room.yjs.doc = null;
    room.yjs.mode = 'off';
    room.collab.isCollaborating = false;
    try {
      const { result } = renderHook(() => useIdeaBoardDocument('Me', true), { wrapper });
      act(() => {
        const id = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Prep secret' });
        result.current.setVisibility({ notes: [id!] }, 'private');
      });
      expect(result.current.notes.map((note) => note.visibility)).toEqual(['private']);
      expect(ideaBoardMaps(privateLayerDoc('solo', runtime)).notes.size).toBe(1);
    } finally {
      room.yjs.mode = 'transport';
      room.collab.isCollaborating = true;
    }
  });

  it('a section can be host-only inside a shared room board', () => {
    const section = addIdeaSection(remote, { x: 0, y: 0 })!;
    const { result } = host();
    act(() => {
      result.current.setVisibility({ sections: [section] }, 'host');
    });
    expect(ideaBoardMaps(remote).sections.size).toBe(0);
    expect(result.current.sections.map((item) => item.visibility)).toEqual(['host']);
  });
});

describe('going live', () => {
  it('seeds the room without interviewer cards or private ones', () => {
    const solo = getLocalIdeaBoardDoc(runtime);
    const lane = addIdeaSection(solo, { x: 0, y: 0 })!;
    addIdeaNote(solo, { x: 20, y: 80 }, 'Host', lane, {
      kind: 'interview',
      title: 'Rubric: hire bar notes',
      meta: { panel: 'scorecard' },
    });
    addIdeaNote(solo, { x: 900, y: 0 }, 'Host', null, { title: 'Warm-up problem' });
    addIdeaNote(privateLayerDoc('solo', runtime), { x: 900, y: 300 }, 'Host', null, {
      title: 'Candidate seems nervous',
    });

    expect(
      seedRoomBoard(
        remote,
        'ROOM9',
        { interviewCards: 'host' },
        (d, p) => exportLocalIdeaBoardToRemote(d, p, undefined, runtime),
        runtime,
      ),
    ).toBe(true);
    const sent = wire(remote);
    expect(sent).toContain('Warm-up problem');
    expect(sent).not.toContain('Rubric: hire bar notes');
    expect(sent).not.toContain('Candidate seems nervous');
    expect(readIdeaBoard(remote).sections).toHaveLength(0);
    // Both stay with the host, in the room's local layer.
    const local = readIdeaBoard(privateLayerDoc(privateLayerKey('ROOM9'), runtime));
    expect(local.notes.map((note) => note.title).sort()).toEqual([
      'Candidate seems nervous',
      'Rubric: hire bar notes',
    ]);
    // The solo prep board itself is untouched.
    expect(readIdeaBoard(solo).notes).toHaveLength(2);
  });

  it('a study room drops interviewer cards entirely', () => {
    const solo = getLocalIdeaBoardDoc(runtime);
    addIdeaNote(solo, { x: 0, y: 0 }, 'Host', null, {
      kind: 'interview',
      title: 'Rubric',
      meta: { panel: 'scorecard' },
    });
    addIdeaNote(solo, { x: 400, y: 0 }, 'Host', null, { title: 'Notes' });
    seedRoomBoard(
      remote,
      'STUDY',
      { interviewCards: 'drop' },
      (d, p) => exportLocalIdeaBoardToRemote(d, p, undefined, runtime),
      runtime,
    );
    expect(readIdeaBoard(remote).notes.map((note) => note.title)).toEqual(['Notes']);
    expect(wire(remote)).not.toContain('Rubric');
    expect(readIdeaBoard(privateLayerDoc(privateLayerKey('STUDY'), runtime))).toHaveProperty(
      'notes',
      [],
    );
  });
});

describe('mixed shared and private edits', () => {
  it('undoes a shared delete and its private links as one step', () => {
    const { result } = host();
    let a: string | undefined;
    let b: string | undefined;
    act(() => {
      a = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Shared' });
      b = result.current.addNote({ x: 400, y: 0 }, null, { title: 'Mine' });
    });
    act(() => {
      result.current.setVisibility({ notes: [b!] }, 'private');
      result.current.addLink(a!, b!);
      result.current.clearHistory();
    });
    act(() => {
      result.current.checkpoint();
      result.current.removeNote(a!);
    });
    expect(result.current.links).toHaveLength(0);
    act(() => result.current.undo());
    expect(ideaBoardMaps(remote).notes.has(a!)).toBe(true);
    expect(result.current.links.map((link) => [link.source, link.target])).toEqual([[a, b]]);
    expect(result.current.canUndo).toBe(false);
  });

  it('undoes a shared section move and its private cards as one step', () => {
    const { result } = host();
    let section: string | undefined;
    let card: string | undefined;
    act(() => {
      section = result.current.addSection({ x: 0, y: 0 });
    });
    act(() => {
      card = result.current.addNote({ x: 20, y: 80 }, section!, { title: 'Inside' });
    });
    act(() => {
      result.current.setVisibility({ notes: [card!] }, 'private');
      result.current.clearHistory();
    });
    const startX = result.current.notes.find((note) => note.id === card)!.x;
    act(() => {
      result.current.checkpoint();
      result.current.updateSection(section!, { x: 100 });
    });
    expect(result.current.notes.find((note) => note.id === card)!.x).toBe(startX + 100);
    act(() => result.current.undo());
    expect(readIdeaBoard(remote).sections[0]!.x).toBe(0);
    expect(result.current.notes.find((note) => note.id === card)!.x).toBe(startX);
  });

  it('drops undo steps a peer made moot, so every undo still does something', () => {
    const { result } = host();
    let mine: string | undefined;
    let c: string | undefined;
    act(() => {
      mine = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Mine' });
    });
    act(() => {
      result.current.setVisibility({ notes: [mine!] }, 'private');
      result.current.clearHistory();
    });
    act(() => {
      result.current.checkpoint();
      result.current.addNote({ x: 400, y: 0 }, null, { title: 'A' });
    });
    act(() => {
      result.current.checkpoint();
      result.current.updateNote(mine!, { title: 'Mine, edited' });
    });
    act(() => {
      result.current.checkpoint();
      c = result.current.addNote({ x: 800, y: 0 }, null, { title: 'C' });
    });
    // A peer deletes C: undoing it has nothing left to do, so Yjs undoes A.
    act(() => {
      remote.transact(() => ideaBoardMaps(remote).notes.delete(c!), 'peer');
    });
    act(() => result.current.undo());
    expect(readIdeaBoard(remote).notes).toHaveLength(0);
    expect(result.current.canUndo).toBe(true);
    act(() => result.current.undo());
    expect(result.current.notes.find((note) => note.id === mine)?.title).toBe('Mine');
    expect(result.current.canUndo).toBe(false);
  });

  it('bridges a deleted shared card through its private links, in the local layer', () => {
    const { result } = host();
    let a: string | undefined;
    let x: string | undefined;
    let p: string | undefined;
    act(() => {
      a = result.current.addNote({ x: 0, y: 0 }, null, { title: 'A' });
      x = result.current.addNote({ x: 400, y: 0 }, null, { title: 'X' });
      p = result.current.addNote({ x: 800, y: 0 }, null, { title: 'P' });
    });
    act(() => {
      result.current.addLink(a!, x!);
      result.current.setVisibility({ notes: [p!] }, 'private');
      result.current.addLink(x!, p!);
      result.current.clearHistory();
    });
    act(() => {
      result.current.checkpoint();
      result.current.removeNoteBridged(x!);
    });
    expect(readIdeaBoard(remote).links).toHaveLength(0);
    expect(result.current.links.map((link) => [link.source, link.target, link.visibility])).toEqual(
      [[a, p, 'private']],
    );
    const local = ideaBoardMaps(result.current.localDoc);
    expect(
      [...local.links.values()].some(
        (link) => link.get('source') === x || link.get('target') === x,
      ),
    ).toBe(false);
    act(() => result.current.undo());
    expect(ideaBoardMaps(remote).notes.has(x!)).toBe(true);
    expect(result.current.canUndo).toBe(false);
  });

  it("duplicates a page with this browser's private cards on it, as one step", () => {
    const { result } = host();
    let s: string | undefined;
    let p: string | undefined;
    act(() => {
      s = result.current.addNote({ x: 0, y: 0 }, null, { title: 'Shared' });
      p = result.current.addNote({ x: 400, y: 0 }, null, { title: 'Private' });
    });
    act(() => {
      result.current.setVisibility({ notes: [p!] }, 'private');
      result.current.addLink(s!, p!);
      result.current.clearHistory();
    });
    let copy: string | undefined;
    act(() => {
      result.current.checkpoint();
      copy = result.current.duplicatePage(result.current.activePage);
    });
    expect(result.current.activePage).toBe(copy);
    expect(
      result.current.notes.map((note) => [note.title, note.visibility ?? 'shared']).sort(),
    ).toEqual([
      ['Private', 'private'],
      ['Shared', 'shared'],
    ]);
    expect(result.current.links).toHaveLength(1);
    expect(result.current.links[0]!.visibility).toBe('private');
    act(() => result.current.undo());
    expect(result.current.allNotes.filter((note) => note.visibility)).toHaveLength(1);
  });
});

describe('copies and guests', () => {
  it("a host's duplicate or paste of a guest's card is the host's, and not pinned", () => {
    const card = addIdeaNote(remote, { x: 0, y: 0 }, 'Guest', null, {
      title: 'Guest card',
      meta: { owner: 'guest-1', pin: 123 },
    })!;
    const { result } = host();
    let dup: string | undefined;
    let pasted: string[] = [];
    act(() => {
      dup = result.current.duplicateNote(card);
    });
    act(() => {
      const clip = copyIdeaSelection(readIdeaBoard(remote), [card])!;
      pasted = result.current.paste(clip, { x: 0, y: 800 }, () => ({ width: 200, height: 120 }));
    });
    const notes = readIdeaBoard(remote).notes;
    for (const id of [dup!, ...pasted]) {
      const copy = notes.find((note) => note.id === id)!;
      expect(copy.meta.owner).toBeUndefined();
      expect(copy.meta.pin).toBeUndefined();
    }
    expect(notes.find((note) => note.id === card)!.meta.owner).toBe('guest-1');
  });

  it('comment access links a card added the same moment, before a render', () => {
    room.collab.session = policy({ guestAccess: 'comment' });
    const { result } = guest();
    let link: string | undefined;
    act(() => {
      const a = result.current.addNote({ x: 0, y: 0 }, null, { kind: 'question', title: 'Q1' });
      const b = result.current.addNote({ x: 300, y: 0 }, null, { kind: 'idea', title: 'I1' });
      link = result.current.addLink(a!, b!);
    });
    expect(link).toBeTruthy();
    expect(readIdeaBoard(remote).links).toHaveLength(1);
  });

  it('a guest without a seat id yet neither adds nor votes', () => {
    const card = addIdeaNote(remote, { x: 0, y: 0 }, 'Host', null, { title: 'Host card' })!;
    room.collab.session = policy({ guestAccess: 'comment' });
    room.collab.isHost = false;
    const { result } = renderHook(() => useIdeaBoardDocument('Guest', true, ''));
    act(() => {
      result.current.addNote({ x: 0, y: 300 }, null, { kind: 'question', title: 'Q?' });
      result.current.toggleVote(card);
    });
    const notes = readIdeaBoard(remote).notes;
    expect(notes.map((note) => note.title)).toEqual(['Host card']);
    expect(notes[0]!.votes).toEqual([]);
  });
});
