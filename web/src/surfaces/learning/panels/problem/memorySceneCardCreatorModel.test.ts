import { describe, expect, it } from 'vitest';
import {
  clampToScene,
  dragShapeTo,
  materializeTemplate,
  pushHistory,
  sceneSyncMessage,
  scenePointFromClient,
  shapeKeyMovement,
  shapeLabel,
  unshiftFuture,
  type MemorySceneTemplate,
} from './memorySceneCardCreatorModel';
import type { MemorySceneShape, StudioMemorySceneDraft } from './studioMemorySceneState';

const dog: MemorySceneShape = {
  id: 'dog',
  kind: 'dog',
  x: 100,
  y: 100,
  scale: 1,
  rotation: 0,
  color: 'amber',
};

function scene(overrides: Partial<StudioMemorySceneDraft> = {}): StudioMemorySceneDraft {
  return {
    title: '',
    note: '',
    background: 'grid',
    templateId: 'custom',
    shapes: [dog],
    ...overrides,
  };
}

describe('memorySceneCardCreatorModel', () => {
  it('labels shapes from the catalog', () => {
    expect(shapeLabel('label')).toBe('Word');
    expect(shapeLabel('dog')).toBe('Dog');
  });

  it('materializes a template with fresh, unique shape ids', () => {
    const template: MemorySceneTemplate = {
      id: 'hungry-dog',
      title: 'Dog',
      subtitle: '',
      background: 'dots',
      cardTitle: 'Card',
      note: 'Note',
      shapes: [dog, { ...dog, id: 'dog-2' }],
    };
    const draft = materializeTemplate(template);
    expect(draft).toMatchObject({ title: 'Card', note: 'Note', templateId: 'hungry-dog' });
    const ids = draft.shapes.map(({ id }) => id);
    expect(new Set(ids).size).toBe(2);
    expect(ids.every((id) => id.startsWith('hungry-dog-'))).toBe(true);
  });

  it('caps history and future at 30 entries', () => {
    const entries = Array.from({ length: 30 }, (_, index) => scene({ title: String(index) }));
    const pushed = pushHistory(entries, scene({ title: 'new' }));
    expect(pushed).toHaveLength(30);
    expect(pushed[0]!.title).toBe('1');
    expect(pushed.at(-1)!.title).toBe('new');

    const unshifted = unshiftFuture(entries, scene({ title: 'new' }));
    expect(unshifted).toHaveLength(30);
    expect(unshifted[0]!.title).toBe('new');
    expect(unshifted.at(-1)!.title).toBe('28');
  });

  it('nudges by 4, or 16 with Shift, only for arrow keys', () => {
    expect(shapeKeyMovement('ArrowLeft', false)).toEqual({ x: -4, y: 0 });
    expect(shapeKeyMovement('ArrowDown', true)).toEqual({ x: 0, y: 16 });
    expect(shapeKeyMovement('a', false)).toBeNull();
  });

  it('keeps piece centres inside the padded frame', () => {
    expect(clampToScene(-10, 999)).toEqual({ x: 28, y: 332 });
    expect(clampToScene(300, 200)).toEqual({ x: 300, y: 200 });
  });

  it('maps client points into scene units and rejects an unsized canvas', () => {
    const rect = { left: 10, top: 20, width: 320, height: 180 };
    expect(scenePointFromClient(170, 110, rect)).toEqual({ x: 320, y: 180 });
    expect(scenePointFromClient(0, 0, { ...rect, width: 0 })).toBeNull();
    expect(scenePointFromClient(0, 0, undefined)).toBeNull();
  });

  it('drags a piece to a snapped point and returns the same scene when nothing moves', () => {
    const drag = { id: 'dog', offsetX: 0, offsetY: 0 };
    const moved = dragShapeTo(scene(), drag, { x: 201, y: 150 });
    expect(moved.shapes[0]).toMatchObject({ x: 200, y: 152 });

    const unchanged = scene();
    expect(dragShapeTo(unchanged, drag, { x: 100, y: 100 })).toBe(unchanged);
    // A template scene still flips to custom on the first drag.
    expect(
      dragShapeTo(scene({ templateId: 'hungry-dog' }), drag, { x: 100, y: 100 }),
    ).toMatchObject({ templateId: 'custom' });
  });

  it('reports sync trouble only for account-synced scenes', () => {
    expect(sceneSyncMessage(false, 'error')).toBe('');
    expect(sceneSyncMessage(true, 'pending')).toBe('');
    expect(sceneSyncMessage(true, 'error')).toMatch(/Syncing to your account failed/);
    expect(sceneSyncMessage(true, 'signed-out')).toMatch(/session expired/);
  });
});
