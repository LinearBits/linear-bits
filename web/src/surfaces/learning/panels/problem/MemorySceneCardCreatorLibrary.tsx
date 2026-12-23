import { MEMORY_SCENE_MAX_SHAPES } from '@/lib/memory/memoryScene';
import {
  SHAPE_CATALOG,
  SHAPE_COLORS,
  type MemorySceneTemplate,
} from './memorySceneCardCreatorModel';
import { ShapeSymbol, TemplateThumbnail } from './MemorySceneCardCreatorShapes';
import type {
  MemorySceneColorId,
  MemorySceneShapeKind,
  MemorySceneTemplateId,
} from './studioMemorySceneState';

/** The template picker and the shape library the learner builds a scene from. */
export function MemorySceneCardCreatorLibrary({
  headingId,
  templates,
  activeTemplateId,
  shapeCount,
  onApplyTemplate,
  onAddShape,
}: {
  headingId: string;
  templates: readonly MemorySceneTemplate[];
  activeTemplateId: MemorySceneTemplateId;
  shapeCount: number;
  onApplyTemplate: (template: MemorySceneTemplate) => void;
  onAddShape: (kind: MemorySceneShapeKind, color: MemorySceneColorId) => void;
}) {
  return (
    <>
      <section className="memory-scene-creator__section" aria-labelledby={`${headingId}-templates`}>
        <div className="memory-scene-creator__section-heading">
          <span id={`${headingId}-templates`}>Scene templates</span>
          <small>Tap one, then move every piece</small>
        </div>
        <div className="memory-scene-creator__templates">
          {templates.map((template) => (
            <button
              tabIndex={0}
              key={template.id}
              type="button"
              aria-pressed={activeTemplateId === template.id}
              data-active={activeTemplateId === template.id || undefined}
              onClick={() => onApplyTemplate(template)}
            >
              <TemplateThumbnail template={template} />
              <span>{template.title}</span>
              <small>{template.subtitle}</small>
            </button>
          ))}
        </div>
      </section>

      <section className="memory-scene-creator__section" aria-labelledby={`${headingId}-pieces`}>
        <div className="memory-scene-creator__section-heading">
          <span id={`${headingId}-pieces`}>Shape library</span>
          <small>
            {shapeCount}/{MEMORY_SCENE_MAX_SHAPES} pieces
          </small>
        </div>
        <div className="memory-scene-creator__pieces">
          {SHAPE_CATALOG.map((shape) => (
            <button
              tabIndex={0}
              key={shape.kind}
              type="button"
              aria-label={`Add ${shape.label}`}
              disabled={shapeCount >= MEMORY_SCENE_MAX_SHAPES}
              onClick={() => onAddShape(shape.kind, shape.color)}
            >
              <svg viewBox="0 0 64 64" aria-hidden>
                <g style={{ color: SHAPE_COLORS[shape.color] }}>
                  <ShapeSymbol
                    shape={{
                      id: shape.kind,
                      kind: shape.kind,
                      x: 32,
                      y: 32,
                      scale: 1,
                      rotation: 0,
                      color: shape.color,
                      ...(shape.kind === 'label' ? { text: 'WORD' } : {}),
                    }}
                    compact
                  />
                </g>
              </svg>
              <span>{shape.label}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
