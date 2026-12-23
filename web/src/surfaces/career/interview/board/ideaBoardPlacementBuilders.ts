import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import { getLiveCatalog } from '@/content/catalogStore';
import type { IdeaNotePreset, IdeaSection } from './ideaBoardDocument';
import { boundsOf, type Point, type Rect } from './ideaBoardGeometry';
import type { IdeaBoardApi } from './useIdeaBoardDocument';
import type { IdeaLibraryTab } from './IdeaBoardLibrary';
import { animationPreset } from './ideaAnimationNode';
import { copyIdeaSelection, type IdeaClipboard } from './ideaBoardClipboard';
import { BOARD_FULL_NOTICE, boardRoomNotice, clipboardCapNotice } from './boardCapNotices';
import { commentPasteNotice, refusedPasteCount } from './boardSharePolicy';
import {
  fittedImageCardSize,
  prepareBoardImage,
  sourceImageError,
  type PreparedBoardImage,
} from './ideaBoardImage';
import {
  SECTION_H,
  SECTION_W,
  defaultNoteSize,
  findOpenSpot,
  noteSize,
  type BoardRect,
  type Selection,
} from './ideaBoardSurfaceModel';

export function buildIdeaBoardPlacementExtras({
  board,
  boardRef,
  mountedRef,
  addNote,
  addNoteRef,
  occupiedRects,
  centerWorld,
  reveal,
  notify,
  setSelectedId,
  selectNotes,
  selectedNoteIds,
  selectionRects,
  openLibrary,
  refusedCard,
}: {
  board: IdeaBoardApi;
  boardRef: MutableRefObject<IdeaBoardApi>;
  mountedRef: MutableRefObject<boolean>;
  addNote: (
    section?: IdeaSection,
    requested?: IdeaNotePreset,
    customPoint?: { x: number; y: number },
    like?: string,
  ) => string | undefined;
  addNoteRef: MutableRefObject<
    (
      section?: IdeaSection,
      requested?: IdeaNotePreset,
      customPoint?: { x: number; y: number },
      like?: string,
    ) => string | undefined
  >;
  occupiedRects: () => BoardRect[];
  centerWorld: () => Point;
  reveal: (point: Point, size: { width: number; height: number }) => void;
  notify: (message: string) => void;
  setSelectedId: Dispatch<SetStateAction<Selection | null>>;
  selectNotes: (ids: string[]) => void;
  selectedNoteIds: () => string[];
  selectionRects: (ids: readonly string[]) => { id: string; rect: Rect }[];
  openLibrary: (tab: IdeaLibraryTab) => void;
  refusedCard: () => void;
}) {
  const addSection = (customPoint?: { x: number; y: number }) => {
    board.checkpoint();
    const size = { width: SECTION_W, height: SECTION_H };
    const center = customPoint ? null : centerWorld();
    const point =
      customPoint ??
      findOpenSpot(
        { x: Math.max(0, center!.x - SECTION_W / 2), y: Math.max(0, center!.y - SECTION_H / 2) },
        size,
        occupiedRects(),
      );
    if (point) {
      const id = board.addSection(point);
      if (id) setSelectedId({ id, kind: 'section' });
      reveal(point, size);
    }
  };

  const addCodeCard = (customPoint?: { x: number; y: number }) => {
    addNote(
      undefined,
      {
        kind: 'code',
        title: 'Solution.java',
        language: 'java',
        body: 'public class Solution {\n    public static void main(String[] args) {\n        // Implementation\n    }\n}\n',
      },
      customPoint,
    );
  };

  const addWhiteboardCard = (customPoint?: { x: number; y: number }) => {
    addNote(
      undefined,
      {
        kind: 'whiteboard',
        title: 'Sketch',
      },
      customPoint,
    );
  };

  const addImageCard = (
    image?: PreparedBoardImage,
    customPoint?: { x: number; y: number },
    title = 'Image',
  ) => {
    const base = defaultNoteSize('image');
    const size = image ? fittedImageCardSize(base, image, 31) : base;
    return addNoteRef.current(
      undefined,
      {
        kind: 'image',
        title,
        ...(image ? { media: image.dataUrl, meta: { w: image.width, h: image.height } } : {}),
        width: size.width,
        height: size.height,
      },
      customPoint,
    );
  };

  const addImageFile = (file: File, point?: { x: number; y: number }) =>
    prepareBoardImage(file)
      .then((image) => {
        if (!mountedRef.current) return;
        addImageCard(image, point, file.name.replace(/\.[^/.]+$/, '') || 'Image');
      })
      .catch((error: Error) => notify(error.message));

  const addImageFiles = (dropped: readonly File[], point: { x: number; y: number }) => {
    const files = dropped.slice(0, 3);
    const error = files.map(sourceImageError).find(Boolean);
    if (error) {
      notify(error);
      return;
    }
    files.forEach((file, index) => {
      void addImageFile(file, { x: point.x + index * 24, y: point.y + index * 24 });
    });
    if (dropped.length > files.length)
      notify('Added the first three images — add up to three at a time');
  };

  const addAnimationCard = (customPoint?: { x: number; y: number }) => {
    const problemNote = board.notes.find((n) => n.kind === 'problem' && n.referenceId);
    const catalog = getLiveCatalog();
    const problemId = problemNote?.referenceId;
    if (problemId) {
      const preset = animationPreset(problemId, catalog.getItem(problemId));
      if (preset) {
        addNote(undefined, preset, customPoint);
        return;
      }
    }
    openLibrary('problem');
  };

  const duplicateNote = (id: string) => {
    board.checkpoint();
    const copyId = board.duplicateNote(id);
    if (!copyId) {
      refusedCard();
      return;
    }
    setSelectedId({ id: copyId, kind: 'note' });
    requestAnimationFrame(() => {
      const copy = boardRef.current.notes.find((note) => note.id === copyId);
      if (copy) reveal(copy, noteSize(copy));
    });
  };

  const pasteClip = (clip: IdeaClipboard, anchor: Point): string[] => {
    if (!board.canEdit) return [];
    board.checkpoint();
    const ids = board.paste(clip, anchor, (note) => noteSize(note));
    if (ids.length) selectNotes(ids);
    if (ids.length < clip.notes.length && refusedPasteCount(board.guestAccess, clip.notes) > 0)
      notify(commentPasteNotice(ids.length, clip.notes.length));
    else if (ids.length < clip.notes.length && board.noteRoom() <= 0)
      notify(boardRoomNotice('Pasted', ids.length, clip.notes.length));
    return ids;
  };

  const duplicateSelection = () => {
    const ids = selectedNoteIds();
    const clip = copyIdeaSelection(board, ids);
    const bounds = boundsOf(selectionRects(ids).map((item) => item.rect));
    if (!clip || !bounds) return;
    const pasted = pasteClip(clip, { x: bounds.x + 40, y: bounds.y + 40 });
    const wanted = new Set(ids);
    const selected = board.notes.filter((note) => wanted.has(note.id)).length;
    if (pasted.length === clip.notes.length && selected > clip.notes.length)
      notify(clipboardCapNotice('Duplicated', clip.notes.length, selected));
  };

  void BOARD_FULL_NOTICE;

  return {
    addSection,
    addCodeCard,
    addWhiteboardCard,
    addImageCard,
    addImageFile,
    addImageFiles,
    addAnimationCard,
    duplicateNote,
    pasteClip,
    duplicateSelection,
  };
}
