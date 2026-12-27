import { describe, expect, it } from 'vitest';
import {
  hydrateStudioMemoryScene,
  MEMORY_SCENE_LABEL_MAX,
  MEMORY_SCENE_MAX_SHAPES,
  MEMORY_SCENE_NOTE_MAX,
  MEMORY_SCENE_TITLE_MAX,
  memoryScenePayload,
} from '@/lib/memory/memoryScene';
import { MEMORY_SCENE_TEMPLATES } from './MemorySceneCardCreator';
import { activeStarterId, clampToScene, materializeTemplate } from './memorySceneCardCreatorModel';
import { PATTERN_SCENE_STARTERS } from './memorySceneStarters';

describe('memory scene starters', () => {
  it('keeps ids and titles distinct', () => {
    const ids = MEMORY_SCENE_TEMPLATES.map((template) => template.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(MEMORY_SCENE_TEMPLATES.map((template) => template.title)).size).toBe(ids.length);
  });

  it.each(PATTERN_SCENE_STARTERS.map((template) => [template.id, template] as const))(
    'saves %s without losing a piece or a word',
    (_id, template) => {
      expect(template.shapes.length).toBeLessThanOrEqual(MEMORY_SCENE_MAX_SHAPES);
      expect(template.cardTitle.length).toBeLessThanOrEqual(MEMORY_SCENE_TITLE_MAX);
      expect(template.note.length).toBeLessThanOrEqual(MEMORY_SCENE_NOTE_MAX);
      for (const shape of template.shapes) {
        expect(clampToScene(shape.x, shape.y), shape.id).toEqual({ x: shape.x, y: shape.y });
        expect((shape.text ?? '').length).toBeLessThanOrEqual(MEMORY_SCENE_LABEL_MAX);
      }

      const draft = materializeTemplate(template);
      const stored = hydrateStudioMemoryScene({
        ...memoryScenePayload({ ...draft, version: 1, updatedAt: 1 }),
        updatedAt: 1,
      });
      expect(stored).toMatchObject({
        title: template.cardTitle,
        note: template.note,
        background: template.background,
        templateId: 'custom',
      });
      expect(stored.shapes).toEqual(draft.shapes);
    },
  );

  it('still names the starter after a save, and stops once a piece moves', () => {
    const starter = PATTERN_SCENE_STARTERS[0]!;
    const draft = materializeTemplate(starter);
    expect(activeStarterId(draft, MEMORY_SCENE_TEMPLATES)).toBe(starter.id);
    const [first, ...rest] = draft.shapes;
    expect(
      activeStarterId(
        { ...draft, shapes: [{ ...first!, x: first!.x + 8 }, ...rest] },
        MEMORY_SCENE_TEMPLATES,
      ),
    ).toBe('custom');
  });
});
