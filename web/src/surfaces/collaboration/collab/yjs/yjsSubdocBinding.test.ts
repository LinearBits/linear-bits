import { describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import type { EditorPayload, NotesPayload, WhiteboardPayload } from '../protocol/subdocProtocol';
import { snapshotFromPayload } from '../protocol/subdocMerge';
import {
  bindSubdocRoot,
  observeSubdocPanel,
  pruneYjsSubdocsForNodes,
  readSubdocPanel,
  readYjsSubdocs,
  seedSubdocPanel,
  seedYjsSubdocs,
  writeEditorSubdoc,
  writeNotesSubdoc,
  writeWhiteboardSubdoc,
} from './yjsSubdocBinding';

function board(...ids: string[]): WhiteboardPayload {
  return { elements: ids.map((id) => ({ id, type: 'rectangle' })) };
}

/** Deltas of the panel's shared text from here on. */
function observeText(doc: Y.Doc, nodeId: string): unknown[] {
  const text = doc.getText(`subdoc:${nodeId}:text`);
  const deltas: unknown[] = [];
  text.observe((event) => deltas.push(event.delta));
  return deltas;
}

/** Two docs wired like two clients of one room. */
function linkedDocs(): [Y.Doc, Y.Doc] {
  const a = new Y.Doc();
  const b = new Y.Doc();
  a.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== b) Y.applyUpdate(b, update, a);
  });
  b.on('update', (update: Uint8Array, origin: unknown) => {
    if (origin !== a) Y.applyUpdate(a, update, b);
  });
  return [a, b];
}

function boardElement(doc: Y.Doc, nodeId: string, id: string) {
  const read = readSubdocPanel(doc, nodeId);
  return (read?.payload as WhiteboardPayload).elements.find((e) => e.id === id);
}

function boardIds(doc: Y.Doc, nodeId: string): string[] {
  const read = readSubdocPanel(doc, nodeId);
  return (read?.payload as WhiteboardPayload).elements.map((e) => e.id).sort();
}

describe('yjsSubdocBinding', () => {
  it('round-trips editor subdoc via seed and read', () => {
    const doc = new Y.Doc();
    const snap = snapshotFromPayload('code-1', 'collab-code', 3, {
      text: 'func main() {}',
      language: 'go',
      locked: false,
    } satisfies EditorPayload);
    seedSubdocPanel(doc, snap);
    const read = readSubdocPanel(doc, 'code-1');
    expect(read?.kind).toBe('collab-code');
    expect((read?.payload as EditorPayload).text).toBe('func main() {}');
    expect(read?.rev).toBe(3);
  });

  it('writeEditorSubdoc updates Y.Text incrementally', () => {
    const doc = new Y.Doc();
    writeEditorSubdoc(doc, 'code-2', { text: 'a', language: 'go' }, 1);
    const deltas = observeText(doc, 'code-2');
    writeEditorSubdoc(doc, 'code-2', { text: 'ab', language: 'go' }, 2);
    const read = readSubdocPanel(doc, 'code-2');
    expect((read?.payload as EditorPayload).text).toBe('ab');
    expect(read?.rev).toBe(2);
    // One appended key is one inserted character, not the document again.
    expect(deltas).toEqual([[{ retain: 1 }, { insert: 'b' }]]);
  });

  it('replaces only the changed span of a shared text', () => {
    const doc = new Y.Doc();
    writeNotesSubdoc(doc, 'notes-span', { text: 'hello world' }, 1);
    const deltas = observeText(doc, 'notes-span');
    writeNotesSubdoc(doc, 'notes-span', { text: 'hello brave world' }, 2);
    writeNotesSubdoc(doc, 'notes-span', { text: 'hello world' }, 3);
    writeNotesSubdoc(doc, 'notes-span', { text: 'hello world' }, 4);
    expect(deltas).toEqual([
      [{ retain: 6 }, { insert: 'brave ' }],
      [{ retain: 6 }, { delete: 6 }],
    ]);
    expect((readSubdocPanel(doc, 'notes-span')?.payload as NotesPayload).text).toBe('hello world');
  });

  it('never splits a surrogate pair when diffing shared text', () => {
    const doc = new Y.Doc();
    writeNotesSubdoc(doc, 'emoji', { text: 'a\u{1F600}b' }, 1);
    writeNotesSubdoc(doc, 'emoji', { text: 'a\u{1F601}b' }, 2);
    expect((readSubdocPanel(doc, 'emoji')?.payload as NotesPayload).text).toBe('a\u{1F601}b');
    // Same low surrogate, different high one: the common suffix starts mid-pair.
    writeEditorSubdoc(doc, 'emoji-code', { text: 'x\u{1F600}', language: 'go' }, 1);
    writeEditorSubdoc(doc, 'emoji-code', { text: 'x\u{1F200}', language: 'go' }, 2);
    expect((readSubdocPanel(doc, 'emoji-code')?.payload as EditorPayload).text).toBe('x\u{1F200}');
  });

  it('uses the app default for a legacy editor subdoc without a language', () => {
    const doc = new Y.Doc();
    writeEditorSubdoc(doc, 'legacy-code', { text: 'class Main {}', language: 'go' }, 1);
    bindSubdocRoot(doc).get('legacy-code')?.delete('language');
    const read = readSubdocPanel(doc, 'legacy-code');
    expect((read?.payload as EditorPayload).language).toBe(DEFAULT_PROGRAMMING_LANGUAGE);
  });

  it('round-trips notes subdoc via seed and read', () => {
    const doc = new Y.Doc();
    const snap = snapshotFromPayload('notes-1', 'notes', 2, {
      text: 'edge case: empty array',
    } satisfies NotesPayload);
    seedSubdocPanel(doc, snap);
    const read = readSubdocPanel(doc, 'notes-1');
    expect(read?.kind).toBe('notes');
    expect((read?.payload as NotesPayload).text).toBe('edge case: empty array');
    expect(read?.rev).toBe(2);
  });

  it('writeNotesSubdoc updates the shared text', () => {
    const doc = new Y.Doc();
    writeNotesSubdoc(doc, 'notes-2', { text: 'a' }, 1);
    writeNotesSubdoc(doc, 'notes-2', { text: 'ab' }, 2);
    const read = readSubdocPanel(doc, 'notes-2');
    expect((read?.payload as NotesPayload).text).toBe('ab');
    expect(read?.rev).toBe(2);
  });

  it('observeSubdocPanel ignores edits to other panels', () => {
    const doc = new Y.Doc();
    writeEditorSubdoc(doc, 'code-a', { text: 'a', language: 'go' }, 1);
    writeEditorSubdoc(doc, 'code-b', { text: 'b', language: 'go' }, 1);
    let calls = 0;
    const stop = observeSubdocPanel(doc, 'code-a', () => {
      calls += 1;
    });
    const afterSubscribe = calls;
    writeEditorSubdoc(doc, 'code-b', { text: 'bb', language: 'go' }, 2);
    expect(calls).toBe(afterSubscribe);
    writeEditorSubdoc(doc, 'code-a', { text: 'aa', language: 'go' }, 2);
    expect(calls).toBeGreaterThan(afterSubscribe);
    stop();
  });

  it('observeSubdocPanel picks up a panel created after subscribing', () => {
    const doc = new Y.Doc();
    const seen: (string | null)[] = [];
    const stop = observeSubdocPanel(doc, 'late', (snap) => {
      seen.push(snap ? (snap.payload as NotesPayload).text : null);
    });
    writeNotesSubdoc(doc, 'late', { text: 'hello' }, 1);
    expect(seen.at(-1)).toBe('hello');
    writeNotesSubdoc(doc, 'late', { text: 'hello there' }, 2);
    expect(seen.at(-1)).toBe('hello there');
    stop();
  });

  it('observeSubdocPanel stops notifying after unsubscribe', () => {
    const doc = new Y.Doc();
    writeNotesSubdoc(doc, 'n', { text: 'a' }, 1);
    let calls = 0;
    const stop = observeSubdocPanel(doc, 'n', () => {
      calls += 1;
    });
    stop();
    const afterStop = calls;
    writeNotesSubdoc(doc, 'n', { text: 'b' }, 2);
    expect(calls).toBe(afterStop);
  });

  // Excalidraw payloads are debounced, so a writer's board routinely predates a
  // peer's stroke. A full-snapshot write deleted that stroke for everyone.
  it('writeWhiteboardSubdoc keeps elements the writer has not observed', () => {
    const doc = new Y.Doc();
    writeWhiteboardSubdoc(doc, 'wb', board('mine'), 1);
    writeWhiteboardSubdoc(doc, 'wb', board('peer'), 2);
    writeWhiteboardSubdoc(doc, 'wb', board('mine', 'mine-2'), 3);
    expect(boardIds(doc, 'wb')).toEqual(['mine', 'mine-2', 'peer']);
  });

  it('writeWhiteboardSubdoc leaves unchanged elements untouched', () => {
    const doc = new Y.Doc();
    const first = board('a', 'b');
    writeWhiteboardSubdoc(doc, 'wb', first, 1);
    const elements = doc.getMap('subdoc:wb:elements');
    const changed: string[][] = [];
    elements.observe((event) => changed.push([...event.keysChanged].sort()));
    // A debounced re-send of the same scene, as fresh objects.
    writeWhiteboardSubdoc(doc, 'wb', board('a', 'b'), 2);
    expect(changed).toEqual([]);
    writeWhiteboardSubdoc(
      doc,
      'wb',
      { elements: [first.elements[0]!, { id: 'b', type: 'ellipse' }] },
      3,
    );
    expect(changed).toEqual([['b']]);
    expect(readSubdocPanel(doc, 'wb')?.rev).toBe(3);
  });

  // Excalidraw's mutateElement rewrites the scene's own element object and bumps
  // its version, and the next onChange hands that same object over again.
  it('writeWhiteboardSubdoc ships an element edited in place', () => {
    const [host, peer] = linkedDocs();
    const rect = { id: 'r', type: 'rectangle', x: 0, version: 1, versionNonce: 11 };
    writeWhiteboardSubdoc(host, 'wb', { elements: [rect] }, 1);
    Object.assign(rect, { x: 400, version: 2, versionNonce: 22 });
    writeWhiteboardSubdoc(host, 'wb', { elements: [rect] }, 2);
    expect(boardElement(peer, 'wb', 'r')).toMatchObject({ x: 400, version: 2 });

    const elements = host.getMap('subdoc:wb:elements');
    const changed: string[][] = [];
    elements.observe((event) => changed.push([...event.keysChanged]));
    writeWhiteboardSubdoc(host, 'wb', { elements: [rect] }, 3);
    expect(changed).toEqual([]);
  });

  // A received element is the very object the peer's scene then edits in place.
  it("writeWhiteboardSubdoc ships an in-place edit of a peer's element", () => {
    const [host, peer] = linkedDocs();
    const rect = { id: 'r', type: 'rectangle', y: 0, version: 1, versionNonce: 11 };
    writeWhiteboardSubdoc(host, 'wb', { elements: [rect] }, 1);
    const scene = (readSubdocPanel(peer, 'wb')?.payload as WhiteboardPayload).elements;
    Object.assign(scene[0]!, { y: 777, version: 2, versionNonce: 22 });
    writeWhiteboardSubdoc(peer, 'wb', { elements: scene }, 2);
    expect(boardElement(host, 'wb', 'r')).toMatchObject({ y: 777, version: 2 });
  });

  // A debounced scene captured before the peer's edit arrived still holds the old copy.
  it("writeWhiteboardSubdoc never puts back an older version of a peer's element", () => {
    const [host, peer] = linkedDocs();
    const rect = { id: 'r', type: 'rectangle', x: 0, version: 1, versionNonce: 11 };
    const dot = { id: 'd', type: 'ellipse', x: 5, version: 1, versionNonce: 12 };
    writeWhiteboardSubdoc(host, 'wb', { elements: [rect, dot] }, 1);
    const stale = (readSubdocPanel(peer, 'wb')?.payload as WhiteboardPayload).elements.map(
      (el) => ({ ...el }),
    );
    writeWhiteboardSubdoc(
      host,
      'wb',
      {
        elements: [
          { ...rect, x: 400, version: 2, versionNonce: 21 },
          { ...dot, isDeleted: true, version: 2, versionNonce: 22 },
        ],
      },
      2,
    );
    writeWhiteboardSubdoc(
      peer,
      'wb',
      { elements: [...stale, { id: 'n', type: 'line', version: 1, versionNonce: 13 }] },
      2,
    );
    for (const doc of [host, peer]) {
      expect(boardElement(doc, 'wb', 'r')).toMatchObject({ x: 400, version: 2 });
      expect(boardElement(doc, 'wb', 'd')).toMatchObject({ isDeleted: true, version: 2 });
      expect(boardElement(doc, 'wb', 'n')).toMatchObject({ version: 1 });
    }
  });

  it('seedSubdocPanel ships an element edited in place', () => {
    const [host, peer] = linkedDocs();
    const rect = { id: 'r', type: 'rectangle', x: 0, version: 1, versionNonce: 11 };
    seedSubdocPanel(host, snapshotFromPayload('wb', 'whiteboard', 1, { elements: [rect] }));
    Object.assign(rect, { x: 99, version: 2, versionNonce: 22 });
    seedSubdocPanel(host, snapshotFromPayload('wb', 'whiteboard', 2, { elements: [rect] }));
    expect(boardElement(peer, 'wb', 'r')).toMatchObject({ x: 99, version: 2 });
  });

  it('writeWhiteboardSubdoc deletes only the ids the writer removed', () => {
    const doc = new Y.Doc();
    writeWhiteboardSubdoc(doc, 'wb', board('a', 'b'), 1);
    writeWhiteboardSubdoc(doc, 'wb', board('b'), 2, ['a']);
    expect(boardIds(doc, 'wb')).toEqual(['b']);
    expect(readSubdocPanel(doc, 'wb')?.rev).toBe(2);
  });

  it('seedYjsSubdocs hydrates multiple panels', () => {
    const doc = new Y.Doc();
    seedYjsSubdocs(doc, {
      a: snapshotFromPayload('a', 'collab-code', 1, { text: 'x', language: 'go' }),
      b: snapshotFromPayload('b', 'whiteboard', 1, { elements: [] }),
      c: snapshotFromPayload('c', 'notes', 1, { text: 'n' }),
    });
    const all = readYjsSubdocs(doc);
    expect(Object.keys(all).sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('editor sub-doc keystroke writes', () => {
  it('re-sets only the revision when language and lock are unchanged', () => {
    const doc = new Y.Doc();
    const payload: EditorPayload = { text: 'a', language: 'go', locked: false };
    writeEditorSubdoc(doc, 'ed', payload, 1);
    const panel = bindSubdocRoot(doc).get('ed')!;
    const keys: string[] = [];
    panel.observe((event) => keys.push(...event.keysChanged));

    const rev = `rev:${doc.clientID}`;
    writeEditorSubdoc(doc, 'ed', { ...payload, text: 'ab' }, 2);
    expect(keys).toEqual([rev]);

    writeEditorSubdoc(doc, 'ed', { ...payload, text: 'ab', locked: true }, 3);
    expect(keys.sort()).toEqual(['locked', rev, rev]);
  });
});

describe('observeSubdocPanel skipOrigin', () => {
  it("skips the writer's own tagged transactions but reports everyone else's", () => {
    const doc = new Y.Doc();
    const origin = {};
    const seen: (string | undefined)[] = [];
    const stop = observeSubdocPanel(
      doc,
      'n',
      (snap) => seen.push((snap?.payload as NotesPayload | undefined)?.text),
      origin,
    );
    seen.length = 0;

    writeNotesSubdoc(doc, 'n', { text: 'mine' }, 1, origin);
    writeNotesSubdoc(doc, 'n', { text: 'mine too' }, 2, origin);
    expect(seen).toEqual([]);

    writeNotesSubdoc(doc, 'n', { text: 'theirs' }, 3);
    expect(seen).toEqual(['theirs']);
    stop();
  });
});

/** Hand each doc what the other wrote since they last talked. */
function exchange(a: Y.Doc, b: Y.Doc): void {
  const toB = Y.encodeStateAsUpdate(a, Y.encodeStateVector(b));
  const toA = Y.encodeStateAsUpdate(b, Y.encodeStateVector(a));
  Y.applyUpdate(b, toB);
  Y.applyUpdate(a, toA);
}

const notesText = (doc: Y.Doc, nodeId: string) =>
  (readSubdocPanel(doc, nodeId)?.payload as NotesPayload | undefined)?.text;

describe('two peers writing before they exchange updates', () => {
  it('keeps both first writes to a new text panel', () => {
    const host = new Y.Doc();
    const guest = new Y.Doc();
    writeEditorSubdoc(host, 'code', { text: 'host', language: 'go' }, 1);
    writeEditorSubdoc(guest, 'code', { text: 'guest', language: 'go' }, 1);
    exchange(host, guest);
    const text = (readSubdocPanel(host, 'code')?.payload as EditorPayload).text;
    expect(text).toContain('host');
    expect(text).toContain('guest');
    expect((readSubdocPanel(guest, 'code')?.payload as EditorPayload).text).toBe(text);
  });

  it('keeps both first strokes on a new board', () => {
    const host = new Y.Doc();
    const guest = new Y.Doc();
    writeWhiteboardSubdoc(host, 'wb', { ...board('h'), strokes: ['s-h'] }, 1);
    writeWhiteboardSubdoc(guest, 'wb', { ...board('g'), strokes: ['s-g'] }, 1);
    exchange(host, guest);
    for (const doc of [host, guest]) {
      expect(boardIds(doc, 'wb')).toEqual(['g', 'h']);
      const strokes = (readSubdocPanel(doc, 'wb')?.payload as WhiteboardPayload).strokes;
      expect([...(strokes ?? [])].sort()).toEqual(['s-g', 's-h']);
    }
  });

  it('keeps both edits when two peers type into the same text', () => {
    const host = new Y.Doc();
    const guest = new Y.Doc();
    writeNotesSubdoc(host, 'n', { text: 'hello world' }, 1);
    exchange(host, guest);
    writeNotesSubdoc(host, 'n', { text: 'hello brave world' }, 2);
    writeNotesSubdoc(guest, 'n', { text: 'hello world!' }, 2);
    exchange(host, guest);
    expect(notesText(host, 'n')).toBe('hello brave world!');
    expect(notesText(guest, 'n')).toBe('hello brave world!');
  });

  it("keeps a peer's insert that reached the document before the writer's editor", () => {
    const [host, guest] = linkedDocs();
    writeEditorSubdoc(host, 'code', { text: 'abc', language: 'go' }, 1);
    const shown = readSubdocPanel(guest, 'code')!.payload as EditorPayload;
    writeEditorSubdoc(host, 'code', { text: 'aXbc', language: 'go' }, 2);
    // The guest's editor still shows 'abc' when the next key lands.
    const stored = writeEditorSubdoc(
      guest,
      'code',
      { ...shown, text: 'abcd' },
      3,
      undefined,
      shown,
    );
    expect(stored.text).toBe('aXbcd');
    expect((readSubdocPanel(host, 'code')?.payload as EditorPayload).text).toBe('aXbcd');
  });

  it("keeps a peer's language when the writer only typed", () => {
    const [host, guest] = linkedDocs();
    writeEditorSubdoc(host, 'code', { text: 'x', language: 'go' }, 1);
    const shown = readSubdocPanel(guest, 'code')!.payload as EditorPayload;
    writeEditorSubdoc(host, 'code', { text: 'x', language: 'python' }, 2);
    const stored = writeEditorSubdoc(guest, 'code', { ...shown, text: 'x!' }, 3, undefined, shown);
    expect(stored).toEqual({ text: 'x!', language: 'python' });
    expect(readSubdocPanel(host, 'code')?.payload).toEqual({ text: 'x!', language: 'python' });
  });

  it('moves the revision for each of two writes made at the same revision', () => {
    const host = new Y.Doc();
    const guest = new Y.Doc();
    writeWhiteboardSubdoc(host, 'wb', board('a'), 41);
    exchange(host, guest);
    writeWhiteboardSubdoc(host, 'wb', board('a', 'h'), 42);
    writeWhiteboardSubdoc(guest, 'wb', board('a', 'g'), 42);
    expect(readSubdocPanel(host, 'wb')?.rev).toBe(42);
    exchange(host, guest);
    expect(readSubdocPanel(host, 'wb')?.rev).toBe(43);
    expect(readSubdocPanel(guest, 'wb')?.rev).toBe(43);
  });

  it('reports a peer panel that arrives after subscribing', () => {
    const host = new Y.Doc();
    const guest = new Y.Doc();
    const seen: (string | undefined)[] = [];
    const stop = observeSubdocPanel(guest, 'n', (snap) =>
      seen.push((snap?.payload as NotesPayload | undefined)?.text),
    );
    writeNotesSubdoc(host, 'n', { text: 'hi' }, 1);
    exchange(host, guest);
    expect(seen.at(-1)).toBe('hi');
    writeNotesSubdoc(host, 'n', { text: 'hi there' }, 2);
    exchange(host, guest);
    expect(seen.at(-1)).toBe('hi there');
    stop();
  });

  it("releases a removed panel's content", () => {
    const doc = new Y.Doc();
    writeNotesSubdoc(doc, 'n', { text: 'old notes' }, 1);
    pruneYjsSubdocsForNodes(doc, new Set<string>());
    expect(readSubdocPanel(doc, 'n')).toBeNull();
    expect(doc.getText('subdoc:n:text').length).toBe(0);
  });
});

describe('system design element order', () => {
  it('reads the order once per write, however many elements the board has', () => {
    const doc = new Y.Doc();
    const sysElements = Array.from({ length: 50 }, (_, i) => ({ id: `s${i}` }));
    writeWhiteboardSubdoc(
      doc,
      'wb',
      { elements: [], sysElements } as unknown as WhiteboardPayload,
      1,
    );
    const toArray = vi.spyOn(Y.Array.prototype, 'toArray');
    try {
      writeWhiteboardSubdoc(
        doc,
        'wb',
        {
          elements: [],
          sysElements: [...sysElements.slice(1), { id: 'new' }],
        } as unknown as WhiteboardPayload,
        2,
        ['s0'],
      );
      expect(toArray).toHaveBeenCalledTimes(1);
    } finally {
      toArray.mockRestore();
    }
    const read = readSubdocPanel(doc, 'wb')?.payload as WhiteboardPayload;
    expect(read.sysElements?.map((e) => e.id)).toEqual([
      ...sysElements.slice(1).map((e) => e.id),
      'new',
    ]);
  });
});
