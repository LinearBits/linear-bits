/**
 * A slide in miniature: the sections and cards inside the slide's frame,
 * drawn as coloured blocks. Used by the slide strip, the overview grid, the
 * presenter view and the slide-order editor.
 */
import { memo } from 'react';
import { IDEA_COLOR_OPTIONS } from './IdeaNodeTopPanel';
import type { IdeaColor, IdeaNote, IdeaSection } from './ideaBoardDocument';
import { rectsOverlap, type Rect } from './ideaBoardGeometry';
import type { PresentationSlide } from './ideaBoardPresentation';

const HEX = Object.fromEntries(
  IDEA_COLOR_OPTIONS.map((option) => [option.id, option.hex]),
) as Record<IdeaColor, string>;

export interface ThumbScene {
  notes: readonly IdeaNote[];
  sections: readonly IdeaSection[];
  sizeOf: (note: IdeaNote) => { width: number; height: number };
}

export const IdeaBoardSlideThumb = memo(function IdeaBoardSlideThumb({
  slide,
  scene,
  className,
}: {
  slide: Pick<PresentationSlide, 'rect' | 'focus'>;
  scene: ThumbScene;
  className?: string;
}) {
  const frame = slide.focus ?? slide.rect;
  const pad = Math.max(frame.width, frame.height) * 0.05;
  const box: Rect = {
    x: frame.x - pad,
    y: frame.y - pad,
    width: frame.width + pad * 2,
    height: frame.height + pad * 2,
  };
  const radius = Math.max(box.width, box.height) / 90;
  const sections = scene.sections.filter((section) => rectsOverlap(section, box));
  const cards = scene.notes
    .map((note) => ({ note, rect: { x: note.x, y: note.y, ...scene.sizeOf(note) } }))
    .filter(({ rect }) => rectsOverlap(rect, box));
  return (
    <svg
      className={['idea-slide-thumb', className].filter(Boolean).join(' ')}
      viewBox={`${box.x} ${box.y} ${box.width} ${box.height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      {sections.map((section) => (
        <rect
          key={section.id}
          x={section.x}
          y={section.y}
          width={section.width}
          height={section.collapsed ? Math.min(section.height, 64) : section.height}
          rx={radius * 2}
          className="idea-slide-thumb__section"
          style={{ stroke: HEX[section.color], fill: HEX[section.color] }}
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {cards.map(({ note, rect }) => (
        <rect
          key={note.id}
          x={rect.x}
          y={rect.y}
          width={rect.width}
          height={rect.height}
          rx={radius}
          className="idea-slide-thumb__card"
          style={{ fill: HEX[note.color] }}
        />
      ))}
    </svg>
  );
});
