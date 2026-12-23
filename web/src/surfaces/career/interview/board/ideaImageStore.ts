import { useSyncExternalStore } from 'react';
import type { IdeaNote } from './ideaBoardDocument';
import { fittedImageCardSize, prepareBoardImage } from './ideaBoardImage';
import type { IdeaNodeEnv } from './ideaNodeTypes';
import type { IdeaBoardApi } from './useIdeaBoardDocument';

export const IMAGE_SIZE = { width: 300, height: 220 };
const HEADER_HEIGHT = 30;
const META_ROW_HEIGHT = 24;
const CAPTION_HEIGHT = 23;
const CARD_BORDER = 2;
export const CAPTION_MAX = 140;
export const ALT_MAX = 300;
const SKETCH_CARD_WIDTH = 720;

export type ImageFit = 'contain' | 'cover';

export function imageFitOf(note: Pick<IdeaNote, 'meta'>): ImageFit {
  return note.meta.fit === 'cover' ? 'cover' : 'contain';
}

export function imageCaptionOf(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.caption === 'string'
    ? note.meta.caption.slice(0, CAPTION_MAX).trim()
    : '';
}

export function imageAltOf(note: Pick<IdeaNote, 'meta'>): string {
  return typeof note.meta.alt === 'string' ? note.meta.alt.slice(0, ALT_MAX).trim() : '';
}

export function isImageLink(media: string): boolean {
  return /^https?:\/\//.test(media);
}

/** Image links the board accepts: https only (the CSP blocks plain http images). */
export const IMAGE_LINK = /^https:\/\/\S+$/;

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next: T) => {
      value = next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export const imageLightbox = createStore<string | null>(null);

export function openImageLightbox(noteId: string): void {
  imageLightbox.set(noteId);
}

interface MeasuredSize {
  media: string;
  width: number;
  height: number;
}
const measured = createStore<ReadonlyMap<string, MeasuredSize>>(new Map());

export function recordImageSize(
  noteId: string,
  media: string,
  width: number,
  height: number,
): void {
  const current = measured.get().get(noteId);
  if (current && current.media === media && current.width === width && current.height === height)
    return;
  const next = new Map(measured.get());
  next.set(noteId, { media, width, height });
  measured.set(next);
}

export function forgetImageSize(noteId: string): void {
  if (!measured.get().has(noteId)) return;
  const next = new Map(measured.get());
  next.delete(noteId);
  measured.set(next);
}

function sizeFrom(
  note: Pick<IdeaNote, 'media' | 'meta'>,
  seen: MeasuredSize | undefined,
): { width: number; height: number } | null {
  if (!note.media) return null;
  if (seen && seen.media === note.media) return { width: seen.width, height: seen.height };
  const { w, h } = note.meta;
  return typeof w === 'number' && typeof h === 'number' && w > 0 && h > 0
    ? { width: w, height: h }
    : null;
}

export function imageSizeOf(
  note: Pick<IdeaNote, 'id' | 'media' | 'meta'>,
): { width: number; height: number } | null {
  return sizeFrom(note, measured.get().get(note.id));
}

export function useImageSize(note: Pick<IdeaNote, 'id' | 'media' | 'meta'>) {
  const id = note.id;
  const seen = useSyncExternalStore(measured.subscribe, () => measured.get().get(id));
  return sizeFrom(note, seen);
}

function fileTitle(name: string): string {
  return name
    .replace(/\.[^/.]+$/, '')
    .replace(/[-_]+/g, ' ')
    .trim()
    .slice(0, 100);
}

export async function applyImageFile(
  noteId: string,
  env: IdeaNodeEnv,
  file: File,
): Promise<string | null> {
  try {
    const prepared = await prepareBoardImage(file);
    const board = env.board();
    if (!board.canEdit) return 'This board is read-only.';
    board.checkpoint();
    if (!board.setNoteMedia(noteId, prepared.dataUrl))
      return 'That image could not be saved — if the board is full, use an image link instead.';
    board.setNoteMeta(noteId, { w: prepared.width, h: prepared.height });
    const note = board.notes?.find((candidate) => candidate.id === noteId);
    const title = fileTitle(file.name);
    if (note && !note.title.trim() && title) board.updateNote(noteId, { title });
    env.notify(
      prepared.resized
        ? `Image added — resized to ${prepared.width}×${prepared.height}`
        : 'Image added',
    );
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : 'The image could not be added.';
  }
}

export function applyImageUrl(noteId: string, board: IdeaBoardApi, raw: string): string | null {
  const url = raw.trim();
  if (!IMAGE_LINK.test(url) && !/^data:image\/(png|jpeg|webp|gif);base64,/.test(url)) {
    return 'Use an image link that starts with https://';
  }
  if (!board.canEdit) return 'This board is read-only.';
  board.checkpoint();
  if (!board.setNoteMedia(noteId, url)) return 'That link cannot be used as an image.';
  board.setNoteMeta(noteId, { w: null, h: null });
  return null;
}

export function removeImage(noteId: string, board: IdeaBoardApi): void {
  board.checkpoint();
  board.setNoteMedia(noteId, '');
  board.setNoteMeta(noteId, { w: null, h: null });
}

function cardChrome(note: IdeaNote, board: IdeaBoardApi): number {
  const linked = (board.links ?? []).some(
    (link) => link.source === note.id || link.target === note.id,
  );
  const metaRow = note.tags.length > 0 || !!note.assignee || note.votes.length > 0 || linked;
  return (
    HEADER_HEIGHT +
    CARD_BORDER +
    (metaRow ? META_ROW_HEIGHT : 0) +
    (imageCaptionOf(note) ? CAPTION_HEIGHT : 0)
  );
}

export function fitCardToImage(note: IdeaNote, board: IdeaBoardApi, env: IdeaNodeEnv): void {
  const size = imageSizeOf(note);
  if (!size) {
    env.notify('The image size is not known yet');
    return;
  }
  const next = fittedImageCardSize(
    { width: note.width ?? IMAGE_SIZE.width, height: note.height ?? IMAGE_SIZE.height },
    size,
    cardChrome(note, board),
  );
  board.checkpoint();
  board.updateNote(note.id, next);
}

export function annotateImage(note: IdeaNote, env: IdeaNodeEnv): void {
  const size = imageSizeOf(note);
  const cardWidth = note.width ?? IMAGE_SIZE.width;
  const cardHeight = note.height ?? IMAGE_SIZE.height;
  const aspect = size
    ? size.height / size.width
    : Math.max(0.3, (cardHeight - HEADER_HEIGHT) / cardWidth);
  const chrome = HEADER_HEIGHT + META_ROW_HEIGHT + CARD_BORDER;
  const fitted = fittedImageCardSize(
    { width: SKETCH_CARD_WIDTH, height: 0 },
    { width: 1, height: aspect },
    chrome,
    { minWidth: 440, minHeight: 320, maxHeight: 800 },
  );
  const id = env.addLinked(
    note.id,
    {
      kind: 'whiteboard',
      title: `Notes on ${note.title.trim() || 'image'}`.slice(0, 100),
      color: note.color,
      width: fitted.width,
      height: fitted.height,
      meta: { under: note.id, underAspect: Number(aspect.toFixed(4)), grid: false },
    },
    { side: 'right', label: 'annotates' },
  );
  if (id) env.notify('Sketch over the image — double-click the new card to draw');
}
