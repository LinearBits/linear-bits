import type { MutableRefObject, RefObject } from 'react';
import type { PeerSelection } from '@/surfaces/collaboration/collab/canvasCollabContext';
import type { IdeaLayoutDirection } from '@/lib/canvas/ideaBoardLayout';
import type { BoardAppearance, BoardDensity } from './ideaBoardAppearance';
import type { IdeaNote } from './ideaBoardDocument';
import { rectsOverlap, type Point, type Rect } from './ideaBoardGeometry';
import { IdeaBoardArrangeMenu } from './IdeaBoardArrangeMenu';
import { IdeaBoardPeerLayer } from './IdeaBoardCollab';
import { IdeaLinkEnds, IdeaLinkLabels, IdeaLinkSvg, IdeaLinkToolbar } from './IdeaBoardLinkLayer';
import { IdeaBoardSelectionBox } from './IdeaBoardSelectionBox';
import { IdeaNodeCard, type IdeaNodeRunView } from './IdeaNodeCard';
import { IdeaNodeErrorBoundary } from './IdeaNodeErrorBoundary';
import { IdeaSectionFrame } from './IdeaSectionFrame';
import {
  cardResetPatch,
  FAR_ZOOM,
  NO_MEMBERS,
  type Draft,
  type Marquee,
  type Selection,
  type Viewport,
} from './ideaBoardSurfaceModel';
import { kindReadsBoard } from './ideaNodeKinds';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import type { useIdeaBoardCardHandlers } from './useIdeaBoardCardHandlers';
import type { useIdeaBoardDerivedGeometry } from './useIdeaBoardDerivedGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import { IdeaBoardSpacingHints, type useIdeaBoardDragSnap } from './useIdeaBoardDragSnap';
import type { useIdeaBoardGestures } from './useIdeaBoardGestures';

type DerivedGeometry = ReturnType<typeof useIdeaBoardDerivedGeometry>;
type RenderedLinkEntry = DerivedGeometry['renderedLinks'][number];
type CardHandlers = ReturnType<typeof useIdeaBoardCardHandlers>;
type BoardDragSnap = ReturnType<typeof useIdeaBoardDragSnap>;
type Gestures = ReturnType<typeof useIdeaBoardGestures>;

/** The transformed world scene inside the board stage: peers, sections, links, selection & notes. */
export function IdeaBoardStageWorld({
  worldRef,
  viewport,
  board,
  cardBoard,
  isCollaborating,
  localLaserTrail,
  shownRects,
  visibleNotesById,
  sectionStacks,
  membersBySection,
  draft,
  groupDraft,
  selectedId,
  multi,
  multiSet,
  multiSections,
  dragging,
  sectionHandlers,
  cardHandlers,
  nodeEnv,
  dropGhost,
  renderedLinks,
  selectedLink,
  edgeLabels,
  erasing,
  connectionPreview,
  dragSnap,
  marquee,
  eraserTrail,
  reducedMotion,
  selectLink,
  focusIds,
  activeLinkIds,
  titleOf,
  editAccess,
  deleteLink,
  insertOnLinkAt,
  selectedRendered,
  lastWeightEditRef,
  linkDefaultsRef,
  setAppearance,
  setSelectedLink,
  beginReconnect,
  selectionBounds,
  density,
  beginSelectionResize,
  groupSelection,
  autoLayout,
  spreadOverlaps,
  duplicateSelection,
  deleteSelected,
  selectionRects,
  commitMoves,
  mountedIds,
  inlineEditId,
  renamingId,
  jumpedId,
  erasingNotes,
  connectionTargetId,
  intersectingNotes,
  pendingSource,
  connectMode,
  runViews,
  visibleWorld,
  linkCounts,
  peersByCard,
  matchingIds,
  revision,
  selfRevision,
}: {
  worldRef: RefObject<HTMLDivElement | null>;
  viewport: Viewport;
  board: IdeaBoardApi;
  cardBoard: IdeaBoardApi;
  isCollaborating: boolean;
  localLaserTrail: { x: number; y: number; t: number }[] | null;
  shownRects: DerivedGeometry['shownRects'];
  visibleNotesById: DerivedGeometry['visibleNotesById'];
  sectionStacks: DerivedGeometry['sectionStacks'];
  membersBySection: ReadonlyMap<string, IdeaNote[]>;
  draft: Draft | null;
  groupDraft: { dx: number; dy: number } | null;
  selectedId: Selection | null;
  multi: readonly string[];
  multiSet: ReadonlySet<string>;
  multiSections: readonly string[];
  dragging: string | null;
  sectionHandlers: CardHandlers['sectionHandlers'];
  cardHandlers: CardHandlers['cardHandlers'];
  nodeEnv: IdeaNodeEnv;
  dropGhost: { x: number; y: number; width: number; height: number; label: string } | null;
  renderedLinks: readonly RenderedLinkEntry[];
  selectedLink: string | null;
  edgeLabels: boolean;
  erasing: { notes: string[]; links: string[] };
  connectionPreview: { d: string; valid: boolean } | null;
  dragSnap: BoardDragSnap;
  marquee: Marquee | null;
  eraserTrail: Point[] | null;
  reducedMotion: boolean;
  selectLink: (id: string) => void;
  focusIds: ReadonlySet<string> | null;
  activeLinkIds: ReadonlySet<string> | undefined;
  titleOf: (id: string) => string;
  editAccess: boolean;
  deleteLink: (id: string) => void;
  insertOnLinkAt: (id: string, at: Point) => void;
  selectedRendered: RenderedLinkEntry | undefined;
  lastWeightEditRef: MutableRefObject<number>;
  linkDefaultsRef: MutableRefObject<BoardAppearance['linkDefaults']>;
  setAppearance: (patch: Partial<BoardAppearance>) => void;
  setSelectedLink: (id: string | null) => void;
  beginReconnect: Gestures['beginReconnect'];
  selectionBounds: Rect | null;
  density: BoardDensity;
  beginSelectionResize: Gestures['beginSelectionResize'];
  groupSelection: () => void;
  autoLayout: (direction: IdeaLayoutDirection) => Promise<void>;
  spreadOverlaps: () => void;
  duplicateSelection: () => void;
  deleteSelected: () => void;
  selectionRects: (ids: readonly string[]) => { id: string; rect: Rect }[];
  commitMoves: (positions: Map<string, Point>) => void;
  mountedIds: ReadonlySet<string> | null;
  inlineEditId: string | null;
  renamingId: string | null;
  jumpedId: string | null;
  erasingNotes: ReadonlySet<string>;
  connectionTargetId: string | null | undefined;
  intersectingNotes: ReadonlySet<string>;
  pendingSource: string | null;
  connectMode: boolean;
  runViews: ReadonlyMap<string, IdeaNodeRunView>;
  visibleWorld: Rect;
  linkCounts: ReadonlyMap<string, number>;
  peersByCard: ReadonlyMap<string, readonly PeerSelection[]>;
  matchingIds: ReadonlySet<string>;
  revision: object;
  selfRevision: object;
}) {
  return (
    <div
      ref={worldRef}
      className="idea-board__world"
      style={{
        transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.zoom})`,
        ['--idea-zoom' as string]: viewport.zoom,
      }}
    >
      <IdeaBoardPeerLayer
        rects={shownRects}
        doc={board.doc}
        localDoc={board.localDoc}
        live={isCollaborating}
        localLaserTrail={localLaserTrail}
        page={board.activePage}
      />
      {board.sections.map((section) => (
        <IdeaSectionFrame
          key={section.id}
          section={section}
          board={cardBoard}
          revision={selfRevision}
          members={membersBySection.get(section.id) ?? NO_MEMBERS}
          stackHeight={sectionStacks.get(section.id)?.height}
          draft={
            draft?.id === section.id
              ? draft
              : groupDraft && multiSections.includes(section.id)
                ? {
                    id: section.id,
                    x: section.x + groupDraft.dx,
                    y: section.y + groupDraft.dy,
                  }
                : undefined
          }
          selected={selectedId?.kind === 'section' && selectedId.id === section.id}
          grouped={multiSections.includes(section.id)}
          dragging={dragging === section.id}
          {...sectionHandlers}
          env={nodeEnv}
        />
      ))}
      {dropGhost ? (
        <div
          className="idea-board__drop-ghost"
          aria-hidden
          style={{
            transform: `translate(${dropGhost.x}px, ${dropGhost.y}px)`,
            width: dropGhost.width,
            height: dropGhost.height,
          }}
        >
          <span>{dropGhost.label}</span>
        </div>
      ) : null}
      <IdeaLinkSvg
        links={renderedLinks}
        selectedLink={selectedLink}
        erasing={erasing.links}
        preview={connectionPreview}
        guides={dragSnap.guides}
        marquee={marquee}
        eraserTrail={eraserTrail}
        animate={!reducedMotion}
        onSelectLink={selectLink}
        focusIds={focusIds ?? undefined}
        activeLinkIds={activeLinkIds}
        titleOf={titleOf}
      />
      <IdeaBoardSpacingHints spacing={dragSnap.guides?.spacing} />
      <IdeaLinkLabels
        links={renderedLinks}
        selectedLink={selectedLink}
        canEdit={editAccess}
        onSelectLink={selectLink}
        showLabels={edgeLabels}
        titleOf={titleOf}
        focusIds={focusIds ?? undefined}
        activeLinkIds={activeLinkIds}
        onDeleteLink={deleteLink}
        onInsertOnLink={insertOnLinkAt}
      />
      {selectedRendered ? (
        <>
          <IdeaLinkToolbar
            key={selectedRendered.link.id}
            link={selectedRendered.link}
            at={selectedRendered.geo.mid}
            canEdit={editAccess}
            onLabel={(label) => {
              board.checkpoint();
              board.updateLink(selectedRendered.link.id, label);
            }}
            onStyle={(style) => {
              // A weight slider drag is one undo step, not one per notch.
              const weightOnly = Object.keys(style).every((key) => key === 'weight');
              const now = Date.now();
              if (!weightOnly || now - lastWeightEditRef.current > 800) board.checkpoint();
              if (weightOnly) lastWeightEditRef.current = now;
              board.styleLink(selectedRendered.link.id, style);
              // New links copy the look, not one link's meaning or strength.
              const { weight: _weight, relation: _relation, ...look } = style;
              if (Object.keys(look).length)
                setAppearance({ linkDefaults: { ...linkDefaultsRef.current, ...look } });
            }}
            onReverse={() => {
              board.checkpoint();
              board.reverseLink(selectedRendered.link.id);
            }}
            onDelete={() => {
              board.checkpoint();
              board.removeLink(selectedRendered.link.id);
              setSelectedLink(null);
            }}
            onDone={() => setSelectedLink(null)}
          />
          {board.canEdit ? (
            <IdeaLinkEnds
              link={selectedRendered.link}
              source={selectedRendered.anchors.source}
              target={selectedRendered.anchors.target}
              onBegin={(event, end) => beginReconnect(event, selectedRendered.link.id, end)}
            />
          ) : null}
        </>
      ) : null}
      {selectionBounds ? (
        <IdeaBoardSelectionBox
          bounds={selectionBounds}
          cardCount={multi.length}
          sectionCount={multiSections.length}
          canEdit={board.canEdit}
          resizable={density === 'comfortable'}
          moving={!!groupDraft}
          onResize={beginSelectionResize}
          onGroup={groupSelection}
          onLayout={(direction) => void autoLayout(direction)}
          onSpread={spreadOverlaps}
          onDuplicate={duplicateSelection}
          onDelete={deleteSelected}
          arrangeMenu={
            multiSections.length ? null : (
              <IdeaBoardArrangeMenu items={() => selectionRects(multi)} onArrange={commitMoves} />
            )
          }
        />
      ) : null}
      {board.notes.map((note) => {
        const rect = shownRects.get(note.id);
        if (!rect) return null;
        const selected = selectedId?.kind === 'note' && selectedId.id === note.id;
        if (
          mountedIds &&
          !mountedIds.has(note.id) &&
          !selected &&
          note.id !== inlineEditId &&
          note.id !== renamingId &&
          note.id !== jumpedId &&
          note.id !== dragging
        )
          return null;
        const live = visibleNotesById.get(note.id) ?? note;
        const grouped = multiSet.has(note.id);
        const stack = note.sectionId ? sectionStacks.get(note.sectionId) : undefined;
        const stackRect = stack?.rects.get(note.id);
        return (
          <IdeaNodeErrorBoundary
            key={note.id}
            resetKey={note}
            kind={note.kind}
            onReset={() => {
              const clears = cardResetPatch(note.meta);
              if (board.canEdit && Object.keys(clears).length) {
                board.checkpoint();
                board.setNoteMeta(note.id, clears);
              }
            }}
          >
            <IdeaNodeCard
              note={note}
              board={cardBoard}
              canEdit={board.canEdit}
              // The selected card's toolbar actions read other cards too.
              revision={selected || kindReadsBoard(note.kind, note) ? revision : selfRevision}
              env={nodeEnv}
              x={stackRect?.x ?? live.x}
              y={stackRect?.y ?? live.y}
              stackIndex={stack ? stack.order.indexOf(note.id) : undefined}
              selected={selected}
              grouped={grouped}
              mark={
                erasingNotes.has(note.id)
                  ? 'erase'
                  : connectionTargetId === note.id
                    ? 'target'
                    : intersectingNotes.has(note.id)
                      ? 'intersect'
                      : undefined
              }
              dragging={
                dragging === note.id ||
                (!!note.sectionId && dragging === note.sectionId) ||
                (grouped && !!groupDraft)
              }
              {...cardHandlers}
              pendingSource={pendingSource}
              connecting={connectMode}
              width={rect.width}
              height={rect.height}
              density={density}
              unfocused={!!focusIds && !focusIds.has(note.id)}
              run={runViews.get(note.id)}
              editing={inlineEditId === note.id}
              renaming={renamingId === note.id}
              far={viewport.zoom < FAR_ZOOM}
              onStage={selected || rectsOverlap(rect, visibleWorld, 160)}
              linkCount={linkCounts.get(note.id) ?? 0}
              peers={peersByCard.get(note.id)}
              highlighted={matchingIds.has(note.id)}
              jumped={jumpedId === note.id}
            />
          </IdeaNodeErrorBoundary>
        );
      })}
    </div>
  );
}
