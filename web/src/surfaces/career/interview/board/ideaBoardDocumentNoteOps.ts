import type * as Y from 'yjs';
import type { GuestAccess, GuestWrite } from './boardSharePolicy';
import { OWNER_META_KEY } from './boardSharePolicy';
import {
  addIdeaNote,
  addIdeaSection,
  addIdeaStroke,
  clearIdeaStrokes,
  duplicateIdeaNote,
  ideaBoardMaps,
  ideaPageFits,
  removeIdeaNote,
  removeIdeaSection,
  removeIdeaStrokes,
  removeStrokesBySignatures,
  replaceIdeaStrokes,
  setIdeaNoteMedia,
  setIdeaNoteMeta,
  toggleIdeaVote,
  UNTRACKED_ORIGIN,
  updateIdeaNote,
  updateIdeaNoteBlocks,
  updateIdeaNoteRich,
  updateIdeaSection,
  moveIdeaNotes,
  type IdeaNote,
  type IdeaNoteMetaPatch,
  type IdeaNotePreset,
  type IdeaSection,
  type IdeaVisibility,
} from './ideaBoardDocument';
import { isInterviewerCard } from './ideaInterviewPanels';
import { setLocalNoteSection, type LayerItems, type LayerMove } from './ideaBoardPrivateLayer';
import { PIN_META_KEY } from './ideaBoardNavigation';
import { localLayerOf, type IdeaBoardLayer, type Layers } from './ideaBoardDocumentLayers';

export interface IdeaBoardNoteOpsContext {
  doc: Y.Doc | null;
  local: Y.Doc;
  author: string;
  voterId: string;
  effectiveVoter: string;
  isGuest: boolean;
  guestAccess: GuestAccess;
  hideInterviewTools: boolean;
  latest: {
    current: {
      layers: Layers;
    };
  };
  isLocalNote: (id: string) => boolean;
  isLocalSection: (id: string | null | undefined) => boolean;
  sharedNote: (id: string) => IdeaNote | undefined;
  protectedIds: () => Set<string>;
  stamped: (preset: IdeaNotePreset) => IdeaNotePreset;
  newCardLayer: (sectionId: string | null, preset: IdeaNotePreset) => IdeaVisibility | null;
  addLocalNote: (
    layer: IdeaVisibility,
    point: { x: number; y: number },
    sectionId: string | null,
    preset: IdeaNotePreset,
  ) => string | undefined;
  placeLocal: (id: string, sectionId: string | null | undefined) => void;
  mayRelayer: (items: LayerItems, to: IdeaBoardLayer) => boolean;
  relayerItems: (
    doc: Y.Doc | null,
    local: Y.Doc,
    items: LayerItems,
    to: IdeaBoardLayer,
  ) => LayerMove | null;
  writeShared: <T>(fn: (active: Y.Doc) => T, check?: GuestWrite) => T | undefined;
  writeLocal: <T>(fn: (active: Y.Doc) => T) => T | undefined;
  onNote: <T>(
    id: string,
    fn: (active: Y.Doc) => T,
    check?: (note: IdeaNote | undefined) => GuestWrite,
  ) => T | undefined;
  checkpoint: () => void;
  stepCount: () => number;
  joinSteps: (from: number) => void;
  recordWithLayerMoves: (
    from: number,
    sunkMoves: { move: LayerMove; to: IdeaVisibility }[],
  ) => void;
}

export function buildIdeaBoardNoteAndSectionOps(ctx: IdeaBoardNoteOpsContext) {
  const localMaps = () => ideaBoardMaps(ctx.local);
  const {
    doc,
    local,
    author,
    voterId,
    effectiveVoter,
    isGuest,
    hideInterviewTools,
    latest,
    isLocalNote,
    isLocalSection,
    sharedNote,
    protectedIds,
    stamped,
    newCardLayer,
    addLocalNote,
    placeLocal,
    mayRelayer,
    relayerItems,
    writeShared,
    writeLocal,
    onNote,
    checkpoint,
    stepCount,
    joinSteps,
    recordWithLayerMoves,
  } = ctx;

  return {
    addNote: (
      point: { x: number; y: number },
      sectionId: string | null = null,
      preset: IdeaNotePreset = {},
      options?: {
        like?: string | undefined;
        id?: string | undefined;
      },
    ) => {
      if (hideInterviewTools && isInterviewerCard({ kind: preset.kind ?? '' })) return undefined;
      const like = options?.like && isLocalNote(options.like) ? options.like : null;
      const layer = like ? localLayerOf(localMaps().notes, like) : newCardLayer(sectionId, preset);
      if (layer) return addLocalNote(layer, point, sectionId, preset);
      return writeShared(
        (active) => addIdeaNote(active, point, author, sectionId, stamped(preset), options?.id),
        { op: 'add', kind: preset.kind ?? 'idea' },
      );
    },
    updateNote: (
      id: string,
      change: Partial<
        Pick<
          IdeaNote,
          | 'title'
          | 'body'
          | 'color'
          | 'kind'
          | 'status'
          | 'assignee'
          | 'tags'
          | 'priority'
          | 'referenceId'
          | 'palaceId'
          | 'language'
          | 'shape'
          | 'x'
          | 'y'
          | 'width'
          | 'height'
          | 'sectionId'
        >
      >,
    ) => {
      if (
        (hideInterviewTools &&
          change.kind !== undefined &&
          isInterviewerCard({ kind: change.kind })) ||
        ((change.body !== undefined ||
          change.kind !== undefined ||
          change.language !== undefined) &&
          protectedIds().has(id))
      )
        return undefined;
      const sunkMoves: { move: LayerMove; to: IdeaVisibility }[] = [];
      if (
        !isLocalNote(id) &&
        isLocalSection(change.sectionId) &&
        mayRelayer({ notes: [id] }, 'private')
      ) {
        checkpoint();
        const to = localLayerOf(localMaps().sections, change.sectionId!);
        const move = relayerItems(doc, local, { notes: [id] }, to);
        if (move) sunkMoves.push({ move, to });
      }
      const from = stepCount();
      if (isLocalNote(id)) {
        const res = writeLocal((active) =>
          active.transact(() => {
            const { sectionId, ...rest } = change;
            updateIdeaNote(active, id, rest);
            placeLocal(id, sectionId);
          }),
        );
        recordWithLayerMoves(from, sunkMoves);
        return res;
      }
      return onNote(id, (active) => updateIdeaNote(active, id, change));
    },
    updateNoteBlocks: (id: string, json: string, baseJson?: string) =>
      onNote(id, (active) => updateIdeaNoteBlocks(active, id, json, baseJson)),
    pageFits: (id: string, json: string, baseJson?: string): boolean =>
      onNote(id, (active) => ideaPageFits(active, id, json, baseJson)) ?? true,
    updateNoteRich: (id: string, rawJson: string) =>
      onNote(id, (active) => updateIdeaNoteRich(active, id, rawJson)),
    setNoteMeta: (id: string, patch: IdeaNoteMetaPatch, options?: { untracked?: boolean }) => {
      if (isGuest && OWNER_META_KEY in patch) return undefined;
      return onNote(id, (active) =>
        setIdeaNoteMeta(active, id, patch, options?.untracked ? UNTRACKED_ORIGIN : null),
      );
    },
    setNoteMedia: (id: string, media: string) =>
      onNote(id, (active) => setIdeaNoteMedia(active, id, media)) ?? false,
    addStroke: (id: string, stroke: string) =>
      onNote(id, (active) => addIdeaStroke(active, id, stroke)) ?? false,
    removeStrokes: (id: string, targets: readonly (number | string)[]) =>
      onNote(id, (active) => removeIdeaStrokes(active, id, targets)),
    removeStrokesBySignatures: (id: string, signatures: readonly string[]) =>
      onNote(id, (active) => removeStrokesBySignatures(active, id, signatures)),
    clearStrokes: (id: string) => onNote(id, (active) => clearIdeaStrokes(active, id)),
    replaceStrokes: (id: string, strokes: readonly string[]) =>
      onNote(id, (active) => replaceIdeaStrokes(active, id, strokes)) ?? false,
    removeNote: (id: string) => {
      if (protectedIds().has(id)) return undefined;
      const steps = stepCount();
      const removed = onNote(id, (active) => {
        removeIdeaNote(active, id);
        return true;
      });
      if (removed && doc && !ideaBoardMaps(doc).notes.has(id)) {
        removeIdeaNote(local, id);
        joinSteps(steps);
      }
      return undefined;
    },
    duplicateNote: (id: string) => {
      if (isLocalNote(id)) {
        const layer = localLayerOf(localMaps().notes, id);
        return writeLocal((active) => {
          const copy = duplicateIdeaNote(active, id, author, latest.current.layers.local);
          if (copy) ideaBoardMaps(active).notes.get(copy)?.set('layer', layer);
          return copy;
        });
      }
      const note = sharedNote(id);
      return writeShared(
        (active) => {
          let copy: string | undefined;
          active.transact(() => {
            copy = duplicateIdeaNote(active, id, author, latest.current.layers.shared);
            if (copy)
              setIdeaNoteMeta(active, copy, {
                [OWNER_META_KEY]: isGuest ? voterId : null,
                [PIN_META_KEY]: null,
              });
          });
          return copy;
        },
        { op: 'add', kind: note?.kind ?? 'idea' },
      );
    },
    toggleVote: (id: string) =>
      effectiveVoter
        ? onNote(
            id,
            (active) => toggleIdeaVote(active, id, effectiveVoter),
            () => ({ op: 'vote' }),
          )
        : undefined,
    addSection: (
      point: { x: number; y: number },
      options?: {
        id?: string | undefined;
        like?: string | undefined;
      },
    ) => {
      if (options?.like && isLocalSection(options.like)) {
        const layer = localLayerOf(localMaps().sections, options.like);
        return writeLocal((active) => {
          const id = addIdeaSection(active, point);
          if (id) ideaBoardMaps(active).sections.get(id)?.set('layer', layer);
          return id;
        });
      }
      return writeShared((active) => addIdeaSection(active, point, options?.id), {
        op: 'section',
      });
    },
    updateSection: (
      id: string,
      change: Partial<
        Pick<
          IdeaSection,
          | 'title'
          | 'color'
          | 'x'
          | 'y'
          | 'width'
          | 'height'
          | 'collapsed'
          | 'stacked'
          | 'label'
          | 'description'
        >
      >,
      options?: { carryNotes?: boolean },
    ) => {
      if (isLocalSection(id))
        return writeLocal((active) => updateIdeaSection(active, id, change, options));
      const before = latest.current.layers.shared.sections.find((section) => section.id === id);
      const steps = stepCount();
      const done = writeShared(
        (active) => {
          updateIdeaSection(active, id, change, options);
          return true;
        },
        { op: 'section' },
      );
      if (
        done &&
        before &&
        options?.carryNotes !== false &&
        (change.x !== undefined || change.y !== undefined)
      ) {
        const dx = (change.x ?? before.x) - before.x;
        const dy = (change.y ?? before.y) - before.y;
        const riders = latest.current.layers.local.notes.filter((note) => note.sectionId === id);
        if ((dx || dy) && riders.length) {
          moveIdeaNotes(
            local,
            riders.map((note) => ({ id: note.id, x: note.x + dx, y: note.y + dy })),
          );
          joinSteps(steps);
        }
      }
      return undefined;
    },
    removeSection: (id: string) => {
      if (isLocalSection(id)) return writeLocal((active) => removeIdeaSection(active, id));
      const steps = stepCount();
      const done = writeShared(
        (active) => {
          removeIdeaSection(active, id);
          return true;
        },
        { op: 'section' },
      );
      if (done) {
        local.transact(() => {
          for (const note of latest.current.layers.local.notes)
            if (note.sectionId === id) setLocalNoteSection(local, note.id, null);
        });
        joinSteps(steps);
      }
      return undefined;
    },
  };
}
