import type { IdeaNote } from '../ideaBoardDocument';
import {
  boardFileName,
  downloadBoardFile,
  svgToImageDataUrl,
  type PreparedBoardImage,
} from '../ideaBoardImage';
import type { IdeaNodeEnv } from '../ideaNodeTypes';
import { IDEA_NODE_MANIFEST } from '../ideaNodeManifest';
import { storedSizeOver } from '../ideaNodeSize';
import {
  SKETCH_WIDTH,
  decodeStroke,
  sketchSvgMarkup,
  sketchViewHeight,
  strokeBounds,
  type SketchBox,
  type SketchStroke,
} from '../ideaSketchStrokes';
import {
  decodeSystemElements,
  systemElementsBounds,
  type SystemDesignElement,
} from '../ideaSystemPrimitives';
import type { IdeaBoardApi } from '../useIdeaBoardDocument';
import {
  EXPORT_BACKGROUND,
  EXPORT_MAX_EDGE,
  EXPORT_PADDING,
  HEADER_HEIGHT,
} from './whiteboardPrefs';

export interface Underlay {
  id: string;
  href: string;
  /** Underlay height in canvas units (width-anchored), when its aspect is known. */
  height: number | null;
}

/** Resolves an image card annotated beneath a whiteboard sketch, if still present. */
export function underlayOf(
  under: unknown,
  aspect: unknown,
  notes: readonly Pick<IdeaNote, 'id' | 'media'>[] | undefined,
): Underlay | null {
  const id = typeof under === 'string' ? under : '';
  if (!id) return null;
  if (!notes || notes.length === 0) return null;
  const image = notes.find((candidate) => candidate.id === id);
  if (!image?.media) return null;
  return {
    id,
    href: image.media,
    height: typeof aspect === 'number' && aspect > 0 ? Math.round(SKETCH_WIDTH * aspect) : null,
  };
}

/** Returns the virtual canvas height corresponding to a card's current size. */
export function cardViewHeight(note: Pick<IdeaNote, 'width' | 'height'>): number {
  const size = storedSizeOver(IDEA_NODE_MANIFEST.whiteboard.size, note);
  const height = size.height - HEADER_HEIGHT;
  return sketchViewHeight(size.width, height);
}

interface SketchExport {
  svg: string;
  width: number;
  height: number;
}

function exportBox(
  strokes: readonly (SketchStroke | null)[],
  under: Underlay | null,
  viewHeight: number,
  elements: readonly SystemDesignElement[] = [],
): SketchBox | null {
  const ink = strokeBounds(strokes);
  const image = under
    ? { x: 0, y: 0, width: SKETCH_WIDTH, height: under.height ?? viewHeight }
    : null;
  const sys = systemElementsBounds(elements);
  const boxes = [ink, image, sys].filter((b): b is SketchBox => b !== null);
  if (boxes.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  }
  return {
    x: minX - EXPORT_PADDING,
    y: minY - EXPORT_PADDING,
    width: maxX - minX + EXPORT_PADDING * 2,
    height: maxY - minY + EXPORT_PADDING * 2,
  };
}

/** Standalone SVG of the drawing, cropped to the ink (and underlay) plus padding. */
function sketchExport(
  note: IdeaNote,
  board: IdeaBoardApi,
  options: { underlay?: boolean } = {},
): SketchExport | null {
  const strokes = note.strokes.map(decodeStroke);
  const under =
    options.underlay === false
      ? null
      : underlayOf(note.meta.under, note.meta.underAspect, board.notes);
  const viewHeight = cardViewHeight(note);
  const elements = decodeSystemElements(note.meta.sysElements, viewHeight);
  const box = exportBox(strokes, under, viewHeight, elements);
  if (!box) return null;
  const scale = Math.min(2, EXPORT_MAX_EDGE / Math.max(box.width, box.height));
  const width = Math.max(1, Math.round(box.width * scale));
  const height = Math.max(1, Math.round(box.height * scale));
  const svg = sketchSvgMarkup(strokes, {
    box,
    width,
    height,
    background: EXPORT_BACKGROUND,
    underlay: under ? { href: under.href, height: under.height ?? viewHeight } : undefined,
    elements,
    roughShapes: note.meta.roughShapes === true,
  });
  return { svg, width, height };
}

/** PNG of the drawing; retries without a cross-origin underlay that taints the canvas. */
async function sketchImage(
  note: IdeaNote,
  board: IdeaBoardApi,
): Promise<PreparedBoardImage | null> {
  const full = sketchExport(note, board);
  if (!full) return null;
  try {
    return await svgToImageDataUrl(full.svg, full.width, full.height);
  } catch (error) {
    const bare = underlayOf(note.meta.under, note.meta.underAspect, board.notes)
      ? sketchExport(note, board, { underlay: false })
      : null;
    if (!bare) throw error;
    return svgToImageDataUrl(bare.svg, bare.width, bare.height);
  }
}

/** Normalized display title used when naming exported sketch files or cards. */
export function sketchTitle(note: IdeaNote): string {
  return note.title.trim() || 'Sketch';
}

/** Downloads a sketch card as either standalone `.svg` or raster `.png`. */
export async function downloadSketch(
  note: IdeaNote,
  env: IdeaNodeEnv,
  format: 'png' | 'svg',
): Promise<void> {
  const board = env.board();
  if (format === 'svg') {
    const exported = sketchExport(note, board);
    if (!exported) return env.notify('Nothing to export yet');
    downloadBoardFile(
      new Blob([exported.svg], { type: 'image/svg+xml;charset=utf-8' }),
      boardFileName(sketchTitle(note), 'svg', 'sketch'),
    );
    return;
  }
  try {
    const image = await sketchImage(note, board);
    if (!image) return env.notify('Nothing to export yet');
    downloadBoardFile(image.dataUrl, boardFileName(sketchTitle(note), 'png', 'sketch'));
  } catch {
    env.notify('The sketch could not be rendered as an image');
  }
}

/** Snapshot the drawing into a new linked image card. */
export async function copyAsImageCard(note: IdeaNote, env: IdeaNodeEnv): Promise<void> {
  let image: PreparedBoardImage | null = null;
  try {
    image = await sketchImage(note, env.board());
  } catch {
    env.notify('The sketch could not be rendered as an image');
    return;
  }
  if (!image) {
    env.notify('Draw something first');
    return;
  }
  const width = 300;
  const height = Math.min(
    560,
    Math.max(140, Math.round((width * image.height) / image.width) + HEADER_HEIGHT + 26),
  );
  const id = env.addLinked(
    note.id,
    {
      kind: 'image',
      title: `${sketchTitle(note)} (image)`.slice(0, 100),
      color: note.color,
      media: image.dataUrl,
      width,
      height,
      meta: {
        fit: 'contain',
        w: image.width,
        h: image.height,
        alt: `Sketch: ${sketchTitle(note)}`.slice(0, 300),
      },
    },
    { side: 'right', label: 'snapshot' },
  );
  env.notify(id ? 'Sketch copied to an image card' : 'The image card could not be added');
}
