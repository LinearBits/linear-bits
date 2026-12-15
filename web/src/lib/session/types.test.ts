import { describe, expect, it } from 'vitest';
import { collabSession, defaultSession, interviewSession, isSessionMeta } from '@/lib/session';
import {
  MAX_SUBDOC_ELEMENTS,
  MAX_SUBDOC_FILES,
  MAX_SUBDOC_TEXT_CHARS,
  SUBDOC_TAG,
  isSubDocOp,
  type SubDocSnapshot,
} from '@/lib/session/subdocProtocol';
import {
  buildCanvasRoomState,
  buildRoomEnvelope,
  extractCanvasDoc,
  extractSessionMeta,
  extractSubDocs,
  isRoomEnvelope,
} from '@/surfaces/collaboration/realtime/roomState';

import type { CanvasDoc } from '@/surfaces/collaboration/collab';
const sampleDoc: CanvasDoc = {
  v: 1,
  rev: 1,
  nodes: [],
  edges: [],
  removedPanels: [],
  removedEdges: [],
  comments: [],
};

describe('session types', () => {
  it('builds interview session with defaults', () => {
    const s = interviewSession('two-sum');
    expect(s.kind).toBe('interview');
    expect(s.activeProblemId).toBe('two-sum');
    expect(s.interview?.hideHints).toBe(true);
  });

  it('guards session meta', () => {
    expect(isSessionMeta(defaultSession('solo'))).toBe(true);
    expect(isSessionMeta({ kind: 'nope' })).toBe(false);
  });

  it('rejects an interview envelope with a non-numeric timer (poisoned peer payload)', () => {
    const valid = interviewSession('two-sum');
    expect(isSessionMeta(valid)).toBe(true);
    expect(
      isSessionMeta({
        ...valid,
        interviewRuntime: {
          ...valid.interviewRuntime,
          timer: { durationMs: NaN, remainingMs: 0, endsAt: null, running: false },
        },
      }),
    ).toBe(false);
    expect(
      isSessionMeta({
        ...valid,
        interviewRuntime: {
          ...valid.interviewRuntime,
          timer: { durationMs: 1000, remainingMs: 1000, endsAt: 'soon', running: true },
        },
      }),
    ).toBe(false);
  });
});

describe('room shared envelope', () => {
  it('extracts canvas doc from envelope only', () => {
    const session = collabSession();
    const envelope = buildCanvasRoomState(session, sampleDoc);
    expect(isRoomEnvelope(envelope)).toBe(true);
    expect(extractCanvasDoc(envelope)).toEqual(sampleDoc);
    expect(extractSessionMeta(envelope)).toEqual(session);
    expect(extractCanvasDoc(sampleDoc)).toBeNull();
  });

  it('buildRoomEnvelope attaches content channels independently', () => {
    const session = collabSession();
    const notes: SubDocSnapshot = {
      nodeId: 'notes',
      kind: 'notes',
      rev: 3,
      payload: { text: 'shared' },
    };
    const subsOnly = buildRoomEnvelope(session, { subDocs: { notes } });
    expect(isRoomEnvelope(subsOnly)).toBe(true);
    expect(extractCanvasDoc(subsOnly)).toBeNull();
    expect(extractSubDocs(subsOnly)).toEqual({ notes });

    const full = buildRoomEnvelope(session, { canvas: sampleDoc, subDocs: { notes } });
    expect(extractCanvasDoc(full)).toEqual(sampleDoc);
    expect(extractSubDocs(full)).toEqual({ notes });

    const sessionOnly = buildRoomEnvelope(session, { subDocs: {} });
    expect(sessionOnly.subDocs).toBeUndefined();
    expect(extractSubDocs(sessionOnly)).toEqual({});
  });
});

describe('subdoc ops', () => {
  it('recognizes the notes patch op', () => {
    expect(isSubDocOp({ [SUBDOC_TAG]: 'patch-notes', nodeId: 'n', text: 'hi', rev: 1 })).toBe(true);
    expect(isSubDocOp({ [SUBDOC_TAG]: 'patch-nope', nodeId: 'n' })).toBe(false);
  });

  it('rejects a well-tagged op whose applied fields are the wrong type', () => {
    const ok = { [SUBDOC_TAG]: 'patch-editor', nodeId: 'n', text: 'ok', language: 'js', rev: 2 };
    expect(isSubDocOp(ok)).toBe(true);
    expect(isSubDocOp({ ...ok, text: 123 })).toBe(false); // non-string text
    expect(isSubDocOp({ ...ok, rev: NaN })).toBe(false); // non-finite rev
    expect(isSubDocOp({ [SUBDOC_TAG]: 'patch-notes', nodeId: 5, text: 'hi', rev: 1 })).toBe(false);
  });

  it('validates whiteboard elements and removed ids, not just that they are arrays', () => {
    const ok = {
      [SUBDOC_TAG]: 'patch-whiteboard',
      nodeId: 'wb',
      elements: [{ id: 'a', version: 1 }],
      removedIds: ['b'],
      rev: 3,
    };
    expect(isSubDocOp(ok)).toBe(true);
    expect(isSubDocOp({ ...ok, elements: [null] })).toBe(false);
    expect(isSubDocOp({ ...ok, elements: [{ version: 1 }] })).toBe(false);
    expect(isSubDocOp({ ...ok, removedIds: [7] })).toBe(false);
  });

  it('validates a snapshot payload against its kind', () => {
    const snap = (kind: string, payload: unknown) => ({
      [SUBDOC_TAG]: 'snapshot',
      doc: { nodeId: 'n', kind, rev: 1, payload },
    });
    expect(isSubDocOp(snap('notes', { text: 'hi' }))).toBe(true);
    expect(isSubDocOp(snap('notes', { text: 5 }))).toBe(false);
    expect(isSubDocOp(snap('collab-code', { text: 'x', language: 'go' }))).toBe(true);
    expect(isSubDocOp(snap('collab-code', { text: 'x' }))).toBe(false);
    expect(isSubDocOp(snap('whiteboard', { elements: [{ id: 'a' }] }))).toBe(true);
    expect(isSubDocOp(snap('whiteboard', { elements: 'nope' }))).toBe(false);
    expect(isSubDocOp(snap('whiteboard', []))).toBe(false);
  });

  it('drops oversize peer ops instead of applying them', () => {
    const bigText = 'x'.repeat(MAX_SUBDOC_TEXT_CHARS + 1);
    expect(isSubDocOp({ [SUBDOC_TAG]: 'patch-notes', nodeId: 'n', text: bigText, rev: 1 })).toBe(
      false,
    );
    expect(
      isSubDocOp({
        [SUBDOC_TAG]: 'patch-editor',
        nodeId: 'n',
        text: bigText,
        language: 'go',
        rev: 1,
      }),
    ).toBe(false);
    const elements = Array.from({ length: MAX_SUBDOC_ELEMENTS + 1 }, (_, i) => ({ id: `e${i}` }));
    expect(isSubDocOp({ [SUBDOC_TAG]: 'patch-whiteboard', nodeId: 'wb', elements, rev: 1 })).toBe(
      false,
    );
    const files = Object.fromEntries(
      Array.from({ length: MAX_SUBDOC_FILES + 1 }, (_, i) => [`f${i}`, {}]),
    );
    expect(
      isSubDocOp({
        [SUBDOC_TAG]: 'snapshot',
        doc: { nodeId: 'wb', kind: 'whiteboard', rev: 1, payload: { elements: [], files } },
      }),
    ).toBe(false);
  });

  it('validates sysElements entries inside whiteboard subdoc payloads', () => {
    const validEl = {
      id: 's1',
      type: 'cache',
      x: 100,
      y: 200,
      width: 140,
      height: 80,
      label: 'Redis',
    };
    const snap = (sysElements: unknown) => ({
      [SUBDOC_TAG]: 'snapshot',
      doc: { nodeId: 'wb', kind: 'whiteboard', rev: 1, payload: { elements: [], sysElements } },
    });
    expect(isSubDocOp(snap([validEl]))).toBe(true);
    expect(isSubDocOp(snap([{ ...validEl, type: 'evil-type' }]))).toBe(false);
    expect(isSubDocOp(snap([{ ...validEl, x: NaN }]))).toBe(false);
    expect(isSubDocOp(snap([{ ...validEl, width: 0 }]))).toBe(false);
    expect(isSubDocOp(snap([null]))).toBe(false);
  });
});
