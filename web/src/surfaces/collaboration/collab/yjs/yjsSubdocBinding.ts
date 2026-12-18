/**
 * Yjs bindings for panel subdocuments (whiteboard + collab-code).
 *
 * Phase B shadow: full snapshot seed per panel (parity with host relay).
 * Phase B transport: editor uses Y.Text; whiteboard uses per-element Y.Map.
 */
import * as Y from 'yjs';
import { DEFAULT_PROGRAMMING_LANGUAGE } from '@/lib/programmingLanguage';
import type {
  EditorPayload,
  NotesPayload,
  SubDocKind,
  SubDocSnapshot,
  WhiteboardElement,
  WhiteboardPayload,
} from '../protocol/subdocProtocol';
import { snapshotFromPayload } from '../protocol/subdocMerge';
import { mergeTextEdits, textSpanChange } from '../protocol/textDiff';
import { sameEntity } from './yjsEntitySync';
import type { SystemDesignElement } from '@/lib/session/systemDesignElement';
import { computeStrokeSignature } from '@/lib/canvas/ideaSketchBasics';

const YJS_SUBDOC_KEY = 'subdocs' as const;

export function bindSubdocRoot(doc: Y.Doc): Y.Map<Y.Map<unknown>> {
  return doc.getMap<Y.Map<unknown>>(YJS_SUBDOC_KEY);
}

const CONTENT_TYPES = {
  text: Y.Text,
  elements: Y.Map,
  strokes: Y.Array,
  sysElements: Y.Map,
  sysElementOrder: Y.Array,
} as const;
type ContentField = keyof typeof CONTENT_TYPES;
type ContentType<F extends ContentField> = InstanceType<(typeof CONTENT_TYPES)[F]>;
const CONTENT_FIELDS = Object.keys(CONTENT_TYPES) as ContentField[];

const contentName = (nodeId: string, field: ContentField) => `subdoc:${nodeId}:${field}`;

/**
 * A panel's shared text, element map or stroke list. Created inside the panel
 * map, it raced: two peers whose first writes to a new panel crossed each set
 * their own under one key, and Yjs keeps one value per key, so the other
 * peer's text or strokes were dropped. A top-level type is found by name, so
 * every peer's first write lands in the same one. Panels whose content is
 * already nested in their map keep it there.
 */
function panelContent<F extends ContentField>(
  doc: Y.Doc,
  panel: Y.Map<unknown>,
  nodeId: string,
  field: F,
  create = true,
): ContentType<F> | undefined {
  const Type = CONTENT_TYPES[field];
  const nested = panel.get(field);
  if (nested instanceof Type) return nested as ContentType<F>;
  const name = contentName(nodeId, field);
  if (!create && !doc.share.has(name)) return undefined;
  return doc.get(name, Type) as ContentType<F>;
}

/** Remove a panel and empty its top-level content (top-level types cannot be deleted). */
function deletePanel(doc: Y.Doc, root: Y.Map<Y.Map<unknown>>, nodeId: string): void {
  root.delete(nodeId);
  for (const field of CONTENT_FIELDS) {
    const name = contentName(nodeId, field);
    if (!doc.share.has(name)) continue;
    const type = doc.get(name, CONTENT_TYPES[field]);
    if (type instanceof Y.Map) for (const key of [...type.keys()]) type.delete(key);
    else if (type.length > 0) type.delete(0, type.length);
  }
}

/** A removed panel must release its Yjs content as well as its graph node. */
export function pruneYjsSubdocsForNodes(
  doc: Y.Doc,
  liveNodes: { has(nodeId: string): boolean },
): void {
  if (!doc.share.has(YJS_SUBDOC_KEY)) return;
  const root = bindSubdocRoot(doc);
  for (const nodeId of [...root.keys()]) {
    if (!liveNodes.has(nodeId)) deletePanel(doc, root, nodeId);
  }
}

/** Hydrate all subdoc snapshots (shadow dual-write). */
export function seedYjsSubdocs(doc: Y.Doc, subDocs: Record<string, SubDocSnapshot>): void {
  const root = bindSubdocRoot(doc);
  doc.transact(() => {
    for (const id of [...root.keys()]) {
      if (!subDocs[id]) deletePanel(doc, root, id);
    }
    for (const snap of Object.values(subDocs)) {
      seedSubdocPanel(doc, snap);
    }
  });
}

/** Materialize all subdoc snapshots from Yjs. */
export function readYjsSubdocs(doc: Y.Doc): Record<string, SubDocSnapshot> {
  const root = bindSubdocRoot(doc);
  const out: Record<string, SubDocSnapshot> = {};
  for (const [nodeId, panel] of root.entries()) {
    const snap = readSubdocPanelMap(doc, nodeId, panel);
    if (snap) out[nodeId] = snap;
  }
  return out;
}

function panelMap(doc: Y.Doc, nodeId: string, kind: SubDocKind): Y.Map<unknown> {
  const root = bindSubdocRoot(doc);
  let panel = root.get(nodeId);
  if (!panel) {
    panel = new Y.Map<unknown>();
    panel.set('kind', kind);
    root.set(nodeId, panel);
  }
  return panel;
}

/**
 * Rewrite `text` to `next` by replacing only the span between the common
 * prefix and suffix. Deleting and re-inserting the whole string shipped the
 * full document on every keystroke and left a document-sized tombstone behind
 * each one.
 *
 * With `base` (the text `next` was edited from) only that edit is applied: a
 * peer's insert that reached the document but not yet the writer's editor is
 * kept, where diffing `next` against the live text read it as a deletion.
 */
function replaceYText(text: Y.Text, next: string, base?: string): void {
  const live = text.toString();
  const change = textSpanChange(live, base === undefined ? next : mergeTextEdits(base, next, live));
  if (!change) return;
  if (change.to > change.from) text.delete(change.from, change.to - change.from);
  if (change.insert) text.insert(change.from, change.insert);
}

/**
 * A panel's revision is a grow-only counter: each client raises its own
 * `rev:<clientID>` key and the revision is their sum on top of the seeded `rev`.
 * A single `rev` key is last-writer-wins, so two writes made at once from the
 * same revision both landed on the next number and a watcher keyed on it (the
 * interview board saver) never saw the second one.
 */
const REV_PREFIX = 'rev:';

export function subdocPanelRev(panel: Y.Map<unknown>): number {
  let rev = Number(panel.get('rev') ?? 0) || 0;
  for (const [key, value] of panel.entries()) {
    if (key.startsWith(REV_PREFIX)) rev += Number(value) || 0;
  }
  return rev;
}

/** Move the revision up by at least one, and to at least `rev`. */
function bumpRev(doc: Y.Doc, panel: Y.Map<unknown>, rev: number): void {
  const key = `${REV_PREFIX}${doc.clientID}`;
  const own = Number(panel.get(key) ?? 0) || 0;
  panel.set(key, own + Math.max(1, rev - subdocPanelRev(panel)));
}

/** A seed raises the revision to `rev` and never lowers it. */
function seedRev(panel: Y.Map<unknown>, rev: number): void {
  const current = subdocPanelRev(panel);
  if (rev > current) panel.set('rev', (Number(panel.get('rev') ?? 0) || 0) + rev - current);
}

/** Seed one panel snapshot into Yjs. */
export function seedSubdocPanel(doc: Y.Doc, snap: SubDocSnapshot): void {
  doc.transact(() => {
    const panel = panelMap(doc, snap.nodeId, snap.kind);
    setPrimitive(panel, 'kind', snap.kind);
    seedRev(panel, snap.rev);
    if (snap.kind === 'collab-code') {
      const payload = snap.payload as EditorPayload;
      replaceYText(panelContent(doc, panel, snap.nodeId, 'text')!, payload.text);
      setPrimitive(panel, 'language', payload.language);
      if (payload.locked != null) setPrimitive(panel, 'locked', payload.locked);
    } else if (snap.kind === 'notes') {
      const text = panelContent(doc, panel, snap.nodeId, 'text')!;
      replaceYText(text, (snap.payload as NotesPayload).text);
    } else {
      const payload = snap.payload as WhiteboardPayload;
      const elements = panelContent(
        doc,
        panel,
        snap.nodeId,
        'elements',
      ) as Y.Map<WhiteboardElement>;
      const nextIds = new Set(payload.elements.map((e) => e.id));
      for (const id of [...elements.keys()]) {
        if (!nextIds.has(id)) elements.delete(id);
      }
      for (const el of payload.elements) upsertElement(elements, el);

      // Hydrate native strokes
      if (Array.isArray(payload.strokes)) {
        const strokes = panelContent(doc, panel, snap.nodeId, 'strokes') as Y.Array<string>;
        if (strokes.length > 0) strokes.delete(0, strokes.length);
        if (payload.strokes.length > 0) strokes.push(payload.strokes);
      }

      // Hydrate native system design elements
      if (Array.isArray(payload.sysElements)) {
        const sysMap = panelContent(
          doc,
          panel,
          snap.nodeId,
          'sysElements',
        ) as Y.Map<SystemDesignElement>;
        const order = panelContent(doc, panel, snap.nodeId, 'sysElementOrder') as Y.Array<string>;
        const nextSysIds = new Set(payload.sysElements.map((e) => e.id));
        for (const id of [...sysMap.keys()]) {
          if (!nextSysIds.has(id)) sysMap.delete(id);
        }
        for (const el of payload.sysElements) {
          sysMap.set(el.id, el);
        }
        if (order.length > 0) order.delete(0, order.length);
        if (payload.sysElements.length > 0) {
          order.push(payload.sysElements.map((e) => e.id));
        }
      }

      setIfChanged(panel, 'appState', payload.appState);
      setIfChanged(panel, 'files', payload.files);
    }
  });
}

/**
 * The stamp each element object carried when it last entered or left a panel's
 * element map. Excalidraw edits its scene elements in place (x/y rewritten,
 * version bumped), and Y.Map stores and hands back the very objects it is given:
 * after a write the stored value is the writer's live element, and after a read
 * the reader's scene holds the stored value. Comparing the stored value with the
 * incoming one then always matched, so moves and resizes never reached peers.
 */
const shippedStamps = new WeakMap<Y.Map<WhiteboardElement>, WeakMap<object, string>>();

function stampsOf(elements: Y.Map<WhiteboardElement>): WeakMap<object, string> {
  let stamps = shippedStamps.get(elements);
  if (!stamps) {
    stamps = new WeakMap();
    shippedStamps.set(elements, stamps);
  }
  return stamps;
}

/** Excalidraw bumps version and versionNonce on every edit; anything else compares as JSON. */
function elementStamp(el: WhiteboardElement): string | null {
  if (typeof el.version === 'number') return `v${el.version}:${el.versionNonce ?? 0}`;
  try {
    return JSON.stringify(el);
  } catch {
    return null;
  }
}

/** Set `el` unless the map already holds this version of it, or a newer one. */
function upsertElement(elements: Y.Map<WhiteboardElement>, el: WhiteboardElement): void {
  const stamps = stampsOf(elements);
  const stamp = elementStamp(el);
  const stored = elements.get(el.id);
  if (stamp !== null && stored !== undefined) {
    if ((stamps.get(stored) ?? elementStamp(stored)) === stamp) return;
    // Every write carries the whole scene, and a debounced one is often captured
    // before a peer's edit arrived: its older copy of that element reverted the
    // peer's move, or brought back what they deleted. Versions only go up.
    if (
      typeof stored.version === 'number' &&
      typeof el.version === 'number' &&
      stored.version > el.version
    )
      return;
  }
  elements.set(el.id, el);
  if (stamp !== null) stamps.set(el, stamp);
}

/** The map's elements, stamped as they leave so later in-place edits still read as changes. */
function handOutElements(elements: Y.Map<WhiteboardElement>): WhiteboardElement[] {
  const stamps = stampsOf(elements);
  const out = [...elements.values()];
  for (const el of out) {
    if (stamps.has(el)) continue;
    const stamp = elementStamp(el);
    if (stamp !== null) stamps.set(el, stamp);
  }
  return out;
}

/** Set a scalar `key` unless it already holds `value` (Y.Map.set re-ships identical values). */
function setPrimitive(panel: Y.Map<unknown>, key: string, value: string | number | boolean): void {
  if (panel.get(key) !== value) panel.set(key, value);
}

/** Set `key` unless the stored value already equals `value`; absent values are left alone. */
function setIfChanged(panel: Y.Map<unknown>, key: string, value: unknown): void {
  if (value && !sameEntity(panel.get(key), value)) panel.set(key, value);
}

function readEditorPayload(panel: Y.Map<unknown>, text: Y.Text | undefined): EditorPayload {
  const language = String(panel.get('language') ?? DEFAULT_PROGRAMMING_LANGUAGE);
  const locked = panel.get('locked') as boolean | undefined;
  return { text: text?.toString() ?? '', language, ...(locked != null ? { locked } : {}) };
}

function readSubdocPanelMap(
  doc: Y.Doc,
  nodeId: string,
  panel: Y.Map<unknown>,
): SubDocSnapshot | null {
  const kind = panel.get('kind') as SubDocKind | undefined;
  const rev = subdocPanelRev(panel);
  if (!kind) return null;

  if (kind === 'collab-code') {
    const payload = readEditorPayload(panel, panelContent(doc, panel, nodeId, 'text', false));
    return snapshotFromPayload(nodeId, kind, rev, payload);
  }

  if (kind === 'notes') {
    const text = panelContent(doc, panel, nodeId, 'text', false)?.toString() ?? '';
    const payload: NotesPayload = { text };
    return snapshotFromPayload(nodeId, kind, rev, payload);
  }

  const elementsMap = panelContent(doc, panel, nodeId, 'elements', false) as
    | Y.Map<WhiteboardElement>
    | undefined;
  const elements = elementsMap ? handOutElements(elementsMap) : [];

  let strokes: string[] | undefined;
  const rawStrokes = panelContent(doc, panel, nodeId, 'strokes', false) ?? panel.get('strokes');
  if (rawStrokes instanceof Y.Array) {
    strokes = Array.from(new Set((rawStrokes as Y.Array<string>).toArray()));
  } else if (Array.isArray(rawStrokes)) {
    strokes = Array.from(new Set(rawStrokes as string[]));
  } else if (panel.get('appState') && typeof panel.get('appState') === 'object') {
    const appState = panel.get('appState') as Record<string, unknown>;
    if (Array.isArray(appState.strokes)) {
      strokes = Array.from(new Set(appState.strokes as string[]));
    }
  }

  let sysElements: SystemDesignElement[] | undefined;
  const rawSysMap =
    panelContent(doc, panel, nodeId, 'sysElements', false) ?? panel.get('sysElements');
  const rawOrder = panelContent(doc, panel, nodeId, 'sysElementOrder', false);
  if (rawSysMap instanceof Y.Map) {
    const map = rawSysMap as Y.Map<SystemDesignElement>;
    if (rawOrder instanceof Y.Array) {
      const orderedIds = (rawOrder as Y.Array<string>).toArray();
      const seen = new Set<string>();
      const list: SystemDesignElement[] = [];
      for (const id of orderedIds) {
        const item = map.get(id);
        if (item) {
          list.push(item);
          seen.add(id);
        }
      }
      for (const [id, item] of map.entries()) {
        if (!seen.has(id)) {
          list.push(item);
        }
      }
      sysElements = list;
    } else {
      sysElements = [...map.values()];
    }
  } else if (Array.isArray(rawSysMap)) {
    sysElements = rawSysMap as SystemDesignElement[];
  } else if (panel.get('appState') && typeof panel.get('appState') === 'object') {
    const appState = panel.get('appState') as Record<string, unknown>;
    if (Array.isArray(appState.sysElements)) {
      sysElements = appState.sysElements as SystemDesignElement[];
    }
  }

  const payload: WhiteboardPayload = {
    elements,
    ...(strokes !== undefined ? { strokes } : {}),
    ...(sysElements !== undefined ? { sysElements } : {}),
    ...(panel.get('appState')
      ? { appState: panel.get('appState') as Record<string, unknown> }
      : {}),
    ...(panel.get('files') ? { files: panel.get('files') as Record<string, unknown> } : {}),
  };
  return snapshotFromPayload(nodeId, kind, rev, payload);
}

export function readSubdocPanel(doc: Y.Doc, nodeId: string): SubDocSnapshot | null {
  const panel = bindSubdocRoot(doc).get(nodeId);
  if (!panel) return null;
  return readSubdocPanelMap(doc, nodeId, panel);
}

/**
 * Write an editor panel and return what it now holds. With `base` (the payload
 * the editor showed when `payload` was made) only what this client changed is
 * written: its text edit, and the language or lock only when it changed them,
 * so a payload built from a render that predates a peer's edit does not revert it.
 */
export function writeEditorSubdoc(
  doc: Y.Doc,
  nodeId: string,
  payload: EditorPayload,
  rev: number,
  origin?: unknown,
  base?: EditorPayload,
): EditorPayload {
  let stored!: EditorPayload;
  doc.transact(() => {
    const panel = panelMap(doc, nodeId, 'collab-code');
    const text = panelContent(doc, panel, nodeId, 'text')!;
    bumpRev(doc, panel, rev);
    if (!base || payload.language !== base.language || !panel.has('language')) {
      setPrimitive(panel, 'language', payload.language);
    }
    if (payload.locked != null && (!base || payload.locked !== base.locked)) {
      setPrimitive(panel, 'locked', payload.locked);
    }
    replaceYText(text, payload.text, base?.text);
    stored = readEditorPayload(panel, text);
  }, origin);
  return stored;
}

/** Write a notes panel and return what it now holds; `base` as for {@link writeEditorSubdoc}. */
export function writeNotesSubdoc(
  doc: Y.Doc,
  nodeId: string,
  payload: NotesPayload,
  rev: number,
  origin?: unknown,
  base?: NotesPayload,
): NotesPayload {
  let stored!: NotesPayload;
  doc.transact(() => {
    const panel = panelMap(doc, nodeId, 'notes');
    const text = panelContent(doc, panel, nodeId, 'text')!;
    bumpRev(doc, panel, rev);
    replaceYText(text, payload.text, base?.text);
    stored = { text: text.toString() };
  }, origin);
  return stored;
}

/**
 * Incremental whiteboard write: upsert the payload's elements and delete only
 * `removedIds`. Pruning everything absent from the payload (what a full seed
 * does) also deleted peers' elements the writer had not received yet, so two
 * people drawing at once erased each other's strokes from the shared map.
 */
export function writeWhiteboardSubdoc(
  doc: Y.Doc,
  nodeId: string,
  payload: WhiteboardPayload,
  rev: number,
  removedIds: string[] = [],
): void {
  doc.transact(() => {
    const panel = panelMap(doc, nodeId, 'whiteboard');
    if (panel.get('kind') !== 'whiteboard') panel.set('kind', 'whiteboard');
    bumpRev(doc, panel, rev);
    const elements = panelContent(doc, panel, nodeId, 'elements') as Y.Map<WhiteboardElement>;
    for (const id of removedIds) elements.delete(id);
    // A debounced board change carries every element; re-setting the unchanged
    // ones shipped (and tombstoned) the whole scene per stroke.
    for (const el of payload.elements) upsertElement(elements, el);

    // Incremental strokes synchronization (preserves concurrent additions)
    if (Array.isArray(payload.strokes)) {
      const strokes = panelContent(doc, panel, nodeId, 'strokes') as Y.Array<string>;
      if (strokes.length === 0) {
        if (payload.strokes.length > 0) strokes.push(payload.strokes);
      } else {
        const existing = new Set(strokes.toArray());
        const toAdd = payload.strokes.filter((s) => !existing.has(s));
        if (toAdd.length > 0) strokes.push(toAdd);
      }
      if (removedIds.length > 0) {
        const removedSet = new Set(removedIds);
        for (let i = strokes.length - 1; i >= 0; i--) {
          const val = strokes.get(i);
          if (typeof val === 'string') {
            const sig = computeStrokeSignature(val);
            if (removedSet.has(sig) || removedSet.has(val)) {
              strokes.delete(i, 1);
            }
          }
        }
      }
    }

    // Incremental system design elements synchronization (per-element CRDT)
    if (Array.isArray(payload.sysElements)) {
      const sysMap = panelContent(doc, panel, nodeId, 'sysElements') as Y.Map<SystemDesignElement>;
      const order = panelContent(doc, panel, nodeId, 'sysElementOrder') as Y.Array<string>;
      // One read of the order per write: a membership scan per element copied
      // the whole order once for every element on the board.
      const ordered = order.toArray();
      const inOrder = new Set(ordered);
      if (removedIds.length > 0) {
        for (const id of removedIds) {
          sysMap.delete(id);
          inOrder.delete(id);
        }
        for (let i = ordered.length - 1; i >= 0; i--) {
          if (!inOrder.has(ordered[i]!)) order.delete(i, 1);
        }
      }
      const appended: string[] = [];
      for (const el of payload.sysElements) {
        if (!sameEntity(sysMap.get(el.id), el)) sysMap.set(el.id, el);
        if (!inOrder.has(el.id)) {
          inOrder.add(el.id);
          appended.push(el.id);
        }
      }
      if (appended.length > 0) order.push(appended);
    }

    setIfChanged(panel, 'appState', payload.appState);
    setIfChanged(panel, 'files', payload.files);
  });
}

/**
 * Subscribe to a single panel's Yjs state. Transactions tagged `skipOrigin`
 * are not reported: a writer that already holds what it wrote need not read
 * the whole document back.
 */
export function observeSubdocPanel(
  doc: Y.Doc,
  nodeId: string,
  onChange: (snap: SubDocSnapshot | null) => void,
  skipOrigin?: unknown,
): () => void {
  const root = bindSubdocRoot(doc);
  const emit = () => onChange(readSubdocPanel(doc, nodeId));
  // The panel's top-level content, watched from when it exists: a first write
  // creates it in the same transaction that bumps the panel's revision.
  const content = new Set<ContentType<ContentField>>();
  const watchContent = () => {
    const current = root.get(nodeId);
    if (!current) return;
    for (const field of CONTENT_FIELDS) {
      const type = panelContent(doc, current, nodeId, field, false);
      if (!type || content.has(type)) continue;
      content.add(type);
      type.observeDeep(onPanel);
    }
  };
  // A write touches the panel map and its content: report the transaction once.
  let reported: Y.Transaction | null = null;
  const onPanel = (_events: unknown, transaction: Y.Transaction) => {
    if (transaction === reported) return;
    reported = transaction;
    watchContent();
    if (skipOrigin === undefined || transaction.origin !== skipOrigin) emit();
  };
  let panel = root.get(nodeId) ?? null;
  panel?.observeDeep(onPanel);
  watchContent();
  // Root is watched shallowly and only for this key: a deep root observer fired
  // for every other panel's keystroke too, so one typist re-rendered every open
  // panel in the room.
  const rootHandler = (event: Y.YMapEvent<Y.Map<unknown>>, transaction: Y.Transaction) => {
    if (!event.keysChanged.has(nodeId)) return;
    const next = root.get(nodeId) ?? null;
    if (next === panel) return;
    panel?.unobserveDeep(onPanel);
    panel = next;
    panel?.observeDeep(onPanel);
    onPanel(event, transaction);
  };
  root.observe(rootHandler);
  emit();
  return () => {
    root.unobserve(rootHandler);
    panel?.unobserveDeep(onPanel);
    for (const type of content) type.unobserveDeep(onPanel);
  };
}
