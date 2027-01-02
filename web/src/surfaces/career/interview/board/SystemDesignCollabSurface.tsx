/**
 * Collaborative System Design Studio — full-screen native system architecture
 * & diagramming canvas living alongside Board and Tools (`view=design`).
 *
 * Syncs per-element architecture nodes and vector strokes via Yjs CRDT
 * (`writeWhiteboardSubdoc` / `observeSubdocPanel`) in live collaboration rooms,
 * streams multiplayer cursors through `CanvasSubDocs`, persists solo work in
 * local storage (auto-seeding the live room when the host starts), and lets
 * collaborators pin a live architecture card directly onto the Ideas board.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftIcon, CheckIcon, LockIcon, NetworkIcon, PinIcon, UsersIcon } from 'lucide-react';
import { safeLocal } from '@/lib/persistence/safeStorage';
import { computeStrokeSignature } from '@/lib/canvas/ideaSketchBasics';
import { SUBDOC_TAG, type WhiteboardPayload } from '@/lib/session/subdocProtocol';
import { countLabel } from '@/lib/utils/plural';
import {
  useCanvasCollabOptional,
  useCanvasSubDocsOptional,
  useSubDocsSelector,
} from '@/surfaces/collaboration/collab/canvasCollabContext';
import { useYjsCollab } from '@/surfaces/collaboration/collab/yjs/YjsCollabContext';
import {
  observeSubdocPanel,
  readSubdocPanel,
  writeWhiteboardSubdoc,
} from '@/surfaces/collaboration/collab/yjs/yjsSubdocBinding';
import { encodeSystemElements, type SystemDesignElement } from './ideaSystemPrimitives';
import { pushNoteToBoard } from './boardPushEvents';
import { NativeWhiteboardSurface } from './NativeWhiteboardSurface';
import type { CollaboratorPointer } from './whiteboard/nativeWhiteboardModel';
import './system-design-collab.css';

export const COLLAB_SYSTEM_DESIGN_DOC_ID = 'collab-system-design';
const SOLO_STORAGE_PREFIX = 'linearbits:collab-system-design:';
const CURSOR_THROTTLE_MS = 40;
const CURSOR_STALE_MS = 12_000;
const PIN_FEEDBACK_MS = 3000;
const LOCAL_YJS_ORIGIN = Symbol('collab-system-design-local');

interface StoredDesignPayload {
  strokes: string[];
  sysElements: SystemDesignElement[];
}

function emptyPayload(): WhiteboardPayload {
  return { elements: [], strokes: [], sysElements: [] };
}

function readSoloDesign(storageKey: string): WhiteboardPayload {
  try {
    const raw = safeLocal.getItem(storageKey);
    if (!raw) return emptyPayload();
    const parsed = JSON.parse(raw) as Partial<StoredDesignPayload>;
    const strokes = Array.isArray(parsed.strokes)
      ? parsed.strokes.filter((s): s is string => typeof s === 'string')
      : [];
    const sysElements = Array.isArray(parsed.sysElements)
      ? parsed.sysElements.filter(
          (el): el is SystemDesignElement =>
            !!el && typeof el === 'object' && typeof el.id === 'string',
        )
      : [];
    return { elements: [], strokes, sysElements };
  } catch {
    return emptyPayload();
  }
}

function writeSoloDesign(storageKey: string, payload: WhiteboardPayload): void {
  const data: StoredDesignPayload = {
    strokes: payload.strokes ?? [],
    sysElements: payload.sysElements ?? [],
  };
  safeLocal.setItem(storageKey, JSON.stringify(data));
}

function computeRemovedIds(prev: WhiteboardPayload, next: WhiteboardPayload): string[] {
  const removed: string[] = [];
  const nextElementIds = new Set((next.sysElements ?? []).map((el) => el.id));
  for (const el of prev.sysElements ?? []) {
    if (!nextElementIds.has(el.id)) removed.push(el.id);
  }
  const nextStrokeSet = new Set(next.strokes ?? []);
  for (const raw of prev.strokes ?? []) {
    if (!nextStrokeSet.has(raw)) {
      removed.push(computeStrokeSignature(raw));
    }
  }
  return removed;
}

export interface SystemDesignCollabSurfaceProps {
  active: boolean;
  canEdit: boolean;
  scopeKey?: string | undefined;
  onBackToBoard?: (() => void) | undefined;
}

export function SystemDesignCollabSurface({
  active,
  canEdit,
  scopeKey = 'solo',
  onBackToBoard,
}: SystemDesignCollabSurfaceProps) {
  const collab = useCanvasCollabOptional();
  const subDocs = useCanvasSubDocsOptional();
  const { doc: yjsDoc, synced: yjsSynced } = useYjsCollab();

  const isCollaborating = !!collab?.isCollaborating;
  const isHost = !!collab?.isHost;
  const storageKey = `${SOLO_STORAGE_PREFIX}${scopeKey}`;

  const [initialData, setInitialData] = useState<WhiteboardPayload>(() =>
    readSoloDesign(storageKey),
  );
  const [remoteRev, setRemoteRev] = useState(0);
  const [counts, setCounts] = useState(() => ({
    nodes: initialData.sysElements?.length ?? 0,
    strokes: initialData.strokes?.length ?? 0,
  }));
  const [pinState, setPinState] = useState<'idle' | 'pinned' | 'error'>('idle');
  const pinTimerRef = useRef<number | null>(null);
  const latestPayloadRef = useRef<WhiteboardPayload>(initialData);
  const writeRevRef = useRef(1);
  const seededDocRef = useRef<typeof yjsDoc>(null);

  useEffect(
    () => () => {
      if (pinTimerRef.current !== null) window.clearTimeout(pinTimerRef.current);
    },
    [],
  );

  // When a host goes live in a fresh room with Yjs, seed any solo architecture work
  // into the shared Yjs panel so prep work comes live immediately.
  useEffect(() => {
    if (!isCollaborating || !isHost || !yjsDoc || !yjsSynced) return;
    if (seededDocRef.current === yjsDoc) return;
    seededDocRef.current = yjsDoc;
    const existing = readSubdocPanel(yjsDoc, COLLAB_SYSTEM_DESIGN_DOC_ID);
    const existingWb =
      existing?.kind === 'whiteboard' ? (existing.payload as WhiteboardPayload) : null;
    const hasRemote =
      (existingWb?.sysElements?.length ?? 0) > 0 || (existingWb?.strokes?.length ?? 0) > 0;
    if (hasRemote) return;
    const local = latestPayloadRef.current;
    if ((local.sysElements?.length ?? 0) === 0 && (local.strokes?.length ?? 0) === 0) return;
    writeRevRef.current += 1;
    writeWhiteboardSubdoc(
      yjsDoc,
      COLLAB_SYSTEM_DESIGN_DOC_ID,
      local,
      writeRevRef.current,
      [],
      LOCAL_YJS_ORIGIN,
    );
  }, [isCollaborating, isHost, yjsDoc, yjsSynced]);

  // Subscribe to remote Yjs subdoc updates in live rooms.
  useEffect(() => {
    if (!isCollaborating || !yjsDoc) return;
    return observeSubdocPanel(
      yjsDoc,
      COLLAB_SYSTEM_DESIGN_DOC_ID,
      (snap) => {
        if (!snap || snap.kind !== 'whiteboard') return;
        const payload = snap.payload as WhiteboardPayload;
        const next: WhiteboardPayload = {
          elements: payload.elements ?? [],
          strokes: payload.strokes ?? [],
          sysElements: payload.sysElements ?? [],
        };
        latestPayloadRef.current = next;
        setInitialData(next);
        setCounts({
          nodes: next.sysElements?.length ?? 0,
          strokes: next.strokes?.length ?? 0,
        });
        setRemoteRev((r) => r + 1);
      },
      LOCAL_YJS_ORIGIN,
    );
  }, [isCollaborating, yjsDoc]);

  // Relay-only fallback when collaborating without a Yjs doc.
  const relaySnap = useSubDocsSelector(
    isCollaborating && !yjsDoc ? subDocs : null,
    (docs) => docs[COLLAB_SYSTEM_DESIGN_DOC_ID] ?? null,
  );
  const lastRelayRevRef = useRef(-1);
  useEffect(() => {
    if (!isCollaborating || yjsDoc || !relaySnap || relaySnap.kind !== 'whiteboard') return;
    if (relaySnap.rev === lastRelayRevRef.current) return;
    lastRelayRevRef.current = relaySnap.rev;
    const payload = relaySnap.payload as WhiteboardPayload;
    const next: WhiteboardPayload = {
      elements: payload.elements ?? [],
      strokes: payload.strokes ?? [],
      sysElements: payload.sysElements ?? [],
    };
    latestPayloadRef.current = next;
    setInitialData(next);
    setCounts({
      nodes: next.sysElements?.length ?? 0,
      strokes: next.strokes?.length ?? 0,
    });
    setRemoteRev((r) => r + 1);
  }, [isCollaborating, yjsDoc, relaySnap]);

  // Live multiplayer cursors inside the System Design canvas.
  const [collaborators, setCollaborators] = useState<Map<string, CollaboratorPointer>>(
    () => new Map(),
  );
  const selfPeerId = collab?.self?.id ?? null;
  useEffect(() => {
    if (!isCollaborating || !subDocs) {
      setCollaborators(new Map());
      return;
    }
    const syncCursors = () => {
      const peers = subDocs.getSubDocCursors(COLLAB_SYSTEM_DESIGN_DOC_ID);
      const now = Date.now();
      const map = new Map<string, CollaboratorPointer>();
      for (const [peerId, cursor] of Object.entries(peers)) {
        if (peerId === selfPeerId) continue;
        if (now - cursor.at > CURSOR_STALE_MS) continue;
        map.set(peerId, {
          username: cursor.name,
          pointer: { x: cursor.x, y: cursor.y, tool: 'pointer' },
          color: { background: cursor.color, stroke: cursor.color },
        });
      }
      setCollaborators(map);
    };
    syncCursors();
    return subDocs.subscribeSubDocCursors(COLLAB_SYSTEM_DESIGN_DOC_ID, syncCursors);
  }, [isCollaborating, subDocs, selfPeerId]);

  const lastCursorSentRef = useRef(0);
  const handlePointerUpdate = useCallback(
    (payload: {
      readonly pointer: { readonly x: number; readonly y: number };
      readonly button: 'up' | 'down';
    }) => {
      if (!isCollaborating || !subDocs) return;
      const now = Date.now();
      if (now - lastCursorSentRef.current < CURSOR_THROTTLE_MS) return;
      lastCursorSentRef.current = now;
      subDocs.emitSubDoc({
        [SUBDOC_TAG]: 'cursor',
        nodeId: COLLAB_SYSTEM_DESIGN_DOC_ID,
        kind: 'whiteboard',
        x: Math.round(payload.pointer.x),
        y: Math.round(payload.pointer.y),
      });
    },
    [isCollaborating, subDocs],
  );

  const handleChange = useCallback(
    (payload: WhiteboardPayload) => {
      const prev = latestPayloadRef.current;
      const next: WhiteboardPayload = {
        elements: payload.elements ?? [],
        strokes: payload.strokes ?? [],
        sysElements: payload.sysElements ?? [],
      };
      latestPayloadRef.current = next;
      setCounts({
        nodes: next.sysElements?.length ?? 0,
        strokes: next.strokes?.length ?? 0,
      });

      if (!isCollaborating) {
        writeSoloDesign(storageKey, next);
        return;
      }

      if (yjsDoc) {
        const removedIds = computeRemovedIds(prev, next);
        writeRevRef.current += 1;
        writeWhiteboardSubdoc(
          yjsDoc,
          COLLAB_SYSTEM_DESIGN_DOC_ID,
          next,
          writeRevRef.current,
          removedIds,
          LOCAL_YJS_ORIGIN,
        );
      } else if (subDocs) {
        subDocs.updateSubDocPayload(COLLAB_SYSTEM_DESIGN_DOC_ID, 'whiteboard', () => next);
      }
    },
    [isCollaborating, storageKey, yjsDoc, subDocs],
  );

  const handlePinToBoard = useCallback(() => {
    if (!canEdit) return;
    const current = latestPayloadRef.current;
    const sysElements = current.sysElements ?? [];
    const strokes = current.strokes ?? [];
    if (sysElements.length === 0 && strokes.length === 0) return;

    const encodedElements = sysElements.length ? encodeSystemElements(sysElements) : null;
    const summaryParts: string[] = [];
    if (sysElements.length) summaryParts.push(countLabel(sysElements.length, 'node'));
    if (strokes.length) summaryParts.push(countLabel(strokes.length, 'stroke'));

    const added = pushNoteToBoard({
      kind: 'whiteboard',
      title: 'System Design Architecture',
      body: summaryParts.join(' · '),
      color: 'lavender',
      tags: ['system-design'],
      width: 780,
      height: 520,
      strokes,
      ...(encodedElements ? { meta: { sysElements: encodedElements } } : {}),
    });

    if (pinTimerRef.current !== null) window.clearTimeout(pinTimerRef.current);
    setPinState(added > 0 ? 'pinned' : 'error');
    pinTimerRef.current = window.setTimeout(() => setPinState('idle'), PIN_FEEDBACK_MS);
  }, [canEdit]);

  const peerCount = useMemo(() => {
    if (!collab || !isCollaborating) return 1;
    return new Set([...collab.players.map((p) => p.id), ...(collab.self ? [collab.self.id] : [])])
      .size;
  }, [collab, isCollaborating]);

  const hasContent = counts.nodes > 0 || counts.strokes > 0;

  return (
    <section
      className="sd-collab"
      aria-label="System Design Studio"
      data-testid="system-design-collab-surface"
      style={active ? undefined : { display: 'none' }}
    >
      <header className="sd-collab__bar">
        <div className="sd-collab__identity">
          <span className="sd-collab__icon" aria-hidden="true">
            <NetworkIcon size={14} />
          </span>
          <h2 className="sd-collab__title">System Design Studio</h2>
          {isCollaborating ? (
            <span
              className="sd-collab__pill sd-collab__pill--live"
              role="status"
              data-testid="sd-collab-status"
            >
              <span className="sd-collab__dot" aria-hidden="true" />
              <UsersIcon size={11} aria-hidden="true" />
              <span>Live · {peerCount} online</span>
            </span>
          ) : (
            <span className="sd-collab__pill" role="status" data-testid="sd-collab-status">
              <span className="sd-collab__dot" aria-hidden="true" />
              <span>Solo · Saved locally</span>
            </span>
          )}
          {!canEdit ? (
            <span className="sd-collab__pill sd-collab__pill--readonly">
              <LockIcon size={10} aria-hidden="true" />
              <span>Read-only</span>
            </span>
          ) : null}
          {hasContent ? (
            <span className="sd-collab__stats">
              {[
                counts.nodes ? countLabel(counts.nodes, 'node') : '',
                counts.strokes ? countLabel(counts.strokes, 'stroke') : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          ) : null}
        </div>

        <div className="sd-collab__actions">
          {canEdit ? (
            <button
              tabIndex={0}
              type="button"
              className={`sd-collab__btn ${pinState === 'pinned' ? 'sd-collab__btn--done' : 'sd-collab__btn--primary'}`}
              data-testid="sd-collab-pin-to-board"
              disabled={!hasContent}
              title={
                hasContent
                  ? 'Pin a live copy of this architecture onto the Ideas board'
                  : 'Add components or draw first to pin onto the board'
              }
              onClick={handlePinToBoard}
            >
              {pinState === 'pinned' ? (
                <CheckIcon size={13} aria-hidden="true" />
              ) : (
                <PinIcon size={13} aria-hidden="true" />
              )}
              <span role="status" aria-live="polite">
                {pinState === 'pinned'
                  ? 'Pinned to Board'
                  : pinState === 'error'
                    ? 'Could not pin'
                    : 'Pin to Board'}
              </span>
            </button>
          ) : null}
          {onBackToBoard ? (
            <button
              tabIndex={0}
              type="button"
              className="sd-collab__btn"
              data-testid="sd-collab-back-to-board"
              onClick={onBackToBoard}
            >
              <ArrowLeftIcon size={13} aria-hidden="true" />
              <span>Board</span>
            </button>
          ) : null}
        </div>
      </header>

      <div className="sd-collab__stage">
        <NativeWhiteboardSurface
          readOnly={!canEdit}
          isCollaborating={isCollaborating}
          initialData={initialData}
          remoteRev={remoteRev}
          collaborators={collaborators}
          currentUserName={collab?.self?.name}
          onChange={handleChange}
          onPointerUpdate={handlePointerUpdate}
          flushOnUnmount
        />
      </div>
    </section>
  );
}
