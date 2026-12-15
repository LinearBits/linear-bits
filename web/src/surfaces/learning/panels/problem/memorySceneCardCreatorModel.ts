import { clamp } from '@/lib/utils/clamp';
import type { getSyncStatus } from '@/store/persistence/sync';
import type {
  MemorySceneBackgroundId,
  MemorySceneColorId,
  MemorySceneShape,
  MemorySceneShapeKind,
  MemorySceneTemplateId,
  StudioMemorySceneDraft,
} from './studioMemorySceneState';

export const SCENE_WIDTH = 640;
export const SCENE_HEIGHT = 360;

/** Undo and redo each keep at most this many scenes. */
const HISTORY_LIMIT = 30;

export const SHAPE_COLORS: Readonly<Record<MemorySceneColorId, string>> = {
  mint: 'var(--accent)',
  amber: '#d68a1f',
  rose: '#d45d72',
  blue: '#4c83d6',
  violet: '#8666cf',
  ink: 'var(--ink)',
};

export const SHAPE_CATALOG: readonly {
  kind: MemorySceneShapeKind;
  label: string;
  color: MemorySceneColorId;
}[] = [
  { kind: 'dog', label: 'Dog', color: 'amber' },
  { kind: 'burger', label: 'Burger', color: 'rose' },
  { kind: 'hero', label: 'Hero', color: 'blue' },
  { kind: 'crane', label: 'Crane', color: 'amber' },
  { kind: 'crate', label: 'Crate', color: 'violet' },
  { kind: 'shelf', label: 'Shelf', color: 'blue' },
  { kind: 'arrow', label: 'Arrow', color: 'mint' },
  { kind: 'star', label: 'Star', color: 'amber' },
  { kind: 'heart', label: 'Heart', color: 'rose' },
  { kind: 'bubble', label: 'Bubble', color: 'blue' },
  { kind: 'warning', label: 'Warning', color: 'rose' },
  { kind: 'label', label: 'Word', color: 'ink' },
];

export interface MemorySceneTemplate {
  id: Exclude<MemorySceneTemplateId, 'custom'>;
  title: string;
  subtitle: string;
  background: MemorySceneBackgroundId;
  cardTitle: string;
  note: string;
  shapes: MemorySceneShape[];
}

export function sceneDraft(value: StudioMemorySceneDraft): StudioMemorySceneDraft {
  return {
    title: value.title,
    note: value.note,
    background: value.background,
    templateId: value.templateId,
    shapes: value.shapes.map((shape) => ({ ...shape })),
  };
}

export function materializeTemplate(template: MemorySceneTemplate): StudioMemorySceneDraft {
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  return {
    title: template.cardTitle,
    note: template.note,
    background: template.background,
    templateId: template.id,
    shapes: template.shapes.map((shape, index) => ({
      ...shape,
      id: `${template.id}-${suffix}-${index}`,
    })),
  };
}

export function shapeLabel(kind: MemorySceneShapeKind): string {
  return SHAPE_CATALOG.find((candidate) => candidate.kind === kind)?.label ?? kind;
}

/** The SVG transform that centres a 64×64 shape drawing on its scene position. */
export function shapeTransform(shape: MemorySceneShape): string {
  return `translate(${shape.x} ${shape.y}) rotate(${shape.rotation}) scale(${shape.scale}) translate(-32 -32)`;
}

/** `shapes` as a hand-edited (custom) scene. */
export function withShapes(
  scene: StudioMemorySceneDraft,
  shapes: MemorySceneShape[],
): StudioMemorySceneDraft {
  return { ...scene, templateId: 'custom', shapes };
}

/** `history` with `entry` appended, dropping the oldest past the limit. */
export function pushHistory(
  history: StudioMemorySceneDraft[],
  entry: StudioMemorySceneDraft,
): StudioMemorySceneDraft[] {
  return [...history.slice(-(HISTORY_LIMIT - 1)), entry];
}

/** `future` with `entry` prepended, dropping the farthest past the limit. */
export function unshiftFuture(
  future: StudioMemorySceneDraft[],
  entry: StudioMemorySceneDraft,
): StudioMemorySceneDraft[] {
  return [entry, ...future].slice(0, HISTORY_LIMIT);
}

/** Keeps a piece's centre inside the scene's padded frame. */
export function clampToScene(x: number, y: number): { x: number; y: number } {
  return { x: clamp(x, 28, 612), y: clamp(y, 28, 332) };
}

function snap(value: number): number {
  return Math.round(value / 4) * 4;
}

/** Arrow-key nudge for a piece: 4 units, 16 with Shift; null for any other key. */
export function shapeKeyMovement(key: string, shiftKey: boolean): { x: number; y: number } | null {
  const delta = shiftKey ? 16 : 4;
  if (key === 'ArrowLeft') return { x: -delta, y: 0 };
  if (key === 'ArrowRight') return { x: delta, y: 0 };
  if (key === 'ArrowUp') return { x: 0, y: -delta };
  if (key === 'ArrowDown') return { x: 0, y: delta };
  return null;
}

export type CanvasRect = { left: number; top: number; width: number; height: number };

type ScenePoint = { x: number; y: number };

/** A client position in scene units, or null when the canvas has no size. */
export function scenePointFromClient(
  clientX: number,
  clientY: number,
  rect: CanvasRect | undefined,
): ScenePoint | null {
  if (!rect || rect.width === 0 || rect.height === 0) return null;
  return {
    x: ((clientX - rect.left) / rect.width) * SCENE_WIDTH,
    y: ((clientY - rect.top) / rect.height) * SCENE_HEIGHT,
  };
}

export type DragState = {
  id: string;
  offsetX: number;
  offsetY: number;
  canvasRect: CanvasRect;
  before: StudioMemorySceneDraft;
  /** Newest pointer position in scene units; null until the pointer moves. */
  point: ScenePoint | null;
  /** Whether `point` has yet to reach the scene. */
  pending: boolean;
};

/** The scene with the dragged piece under `point`, or `scene` itself when nothing would change. */
export function dragShapeTo(
  scene: StudioMemorySceneDraft,
  drag: Pick<DragState, 'id' | 'offsetX' | 'offsetY'>,
  point: ScenePoint,
): StudioMemorySceneDraft {
  const { x, y } = clampToScene(snap(point.x - drag.offsetX), snap(point.y - drag.offsetY));
  const shape = scene.shapes.find(({ id }) => id === drag.id);
  if (scene.templateId === 'custom' && (!shape || (shape.x === x && shape.y === y))) return scene;
  return withShapes(
    scene,
    scene.shapes.map((candidate) =>
      candidate.id === drag.id ? { ...candidate, x, y } : candidate,
    ),
  );
}

type SyncHealth = ReturnType<typeof getSyncStatus>['health'];

/**
 * A failed push is otherwise invisible: the engine just marks the store dirty. Say so,
 * so the learner knows the scene lives only on this device and can retry.
 */
export function sceneSyncMessage(syncsToAccount: boolean, health: SyncHealth): string {
  if (!syncsToAccount) return '';
  if (health === 'signed-out') {
    return 'Your session expired — this scene is saved on this device only. Sign in again to sync it.';
  }
  if (health === 'error') {
    return 'Saved on this device. Syncing to your account failed — it will retry on your next edit.';
  }
  return '';
}
