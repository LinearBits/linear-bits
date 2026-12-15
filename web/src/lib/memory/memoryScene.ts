/**
 * Canonical schema for a problem memory scene.
 *
 * Lives in `lib` so BOTH the persistence layer (`store/persistence/problemMemoryCards`)
 * and the studio UI (`shell/panels/problem/studioMemorySceneState`) validate against the
 * same rules. Previously the schema lived only in the shell, so the persistence layer
 * shipped whatever object it was handed — and the Go API rejected the whole batch.
 *
 * Every constraint below mirrors `normalizeProblemMemoryScene` in
 * backend/internal/domains/learning/learning/memory_cards_api.go.
 * Keep the two in lockstep: the backend decodes with `DisallowUnknownFields()`, so an
 * extra key anywhere in this payload fails the entire request with a non-retryable 400.
 */

import { clamp, finiteNumber } from '@/lib/utils/clamp';
import { isRecord } from '@/lib/utils/isRecord';

const MEMORY_SCENE_SHAPE_KINDS = [
  'dog',
  'burger',
  'crane',
  'crate',
  'shelf',
  'arrow',
  'star',
  'heart',
  'bubble',
  'warning',
  'hero',
  'label',
] as const;

const MEMORY_SCENE_COLOR_IDS = ['mint', 'amber', 'rose', 'blue', 'violet', 'ink'] as const;

const MEMORY_SCENE_BACKGROUND_IDS = ['grid', 'dots', 'night'] as const;

const MEMORY_SCENE_TEMPLATE_IDS = [
  'blank',
  'rear-loader',
  'hungry-dog',
  'hero-signal',
  'treasure-route',
  'custom',
] as const;

/** Server-enforced bounds. `MIN_SHAPES` is why an empty scene is not persistable. */
const MEMORY_SCENE_MIN_SHAPES = 1;
export const MEMORY_SCENE_MAX_SHAPES = 24;
export const MEMORY_SCENE_TITLE_MAX = 72;
export const MEMORY_SCENE_NOTE_MAX = 480;
export const MEMORY_SCENE_LABEL_MAX = 18;
const MEMORY_SCENE_SHAPE_ID_MAX = 80;

export type MemorySceneShapeKind = (typeof MEMORY_SCENE_SHAPE_KINDS)[number];
export type MemorySceneColorId = (typeof MEMORY_SCENE_COLOR_IDS)[number];
export type MemorySceneBackgroundId = (typeof MEMORY_SCENE_BACKGROUND_IDS)[number];
export type MemorySceneTemplateId = (typeof MEMORY_SCENE_TEMPLATE_IDS)[number];

export interface MemorySceneShape {
  id: string;
  kind: MemorySceneShapeKind;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  color: MemorySceneColorId;
  text?: string;
}

export interface StudioMemorySceneCard {
  version: 1;
  title: string;
  note: string;
  background: MemorySceneBackgroundId;
  templateId: MemorySceneTemplateId;
  shapes: MemorySceneShape[];
  updatedAt: number;
}

export type StudioMemorySceneDraft = Omit<StudioMemorySceneCard, 'version' | 'updatedAt'>;

const SHAPE_KINDS = new Set<string>(MEMORY_SCENE_SHAPE_KINDS);
const COLOR_IDS = new Set<string>(MEMORY_SCENE_COLOR_IDS);
const BACKGROUND_IDS = new Set<string>(MEMORY_SCENE_BACKGROUND_IDS);
const TEMPLATE_IDS = new Set<string>(MEMORY_SCENE_TEMPLATE_IDS);

/**
 * Trim and cap by CODE POINT, not UTF-16 code unit. Go counts runes, and a naive
 * `slice` can cut an astral character (emoji) in half — the lone surrogate then
 * round-trips through JSON as U+FFFD and silently corrupts the last character.
 */
export function cleanSceneText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  const points = Array.from(trimmed);
  return points.length <= maxLength ? trimmed : points.slice(0, maxLength).join('');
}

function normalizeShape(value: unknown, index: number): MemorySceneShape | null {
  if (!isRecord(value) || typeof value.kind !== 'string' || !SHAPE_KINDS.has(value.kind)) {
    return null;
  }
  const kind = value.kind as MemorySceneShapeKind;
  const color =
    typeof value.color === 'string' && COLOR_IDS.has(value.color)
      ? (value.color as MemorySceneColorId)
      : 'mint';
  const id = cleanSceneText(value.id, MEMORY_SCENE_SHAPE_ID_MAX) || `shape-${index + 1}`;
  // Only `label` shapes may carry text — the backend rejects text on any other kind.
  const text =
    kind === 'label' ? cleanSceneText(value.text, MEMORY_SCENE_LABEL_MAX) || 'REMEMBER' : undefined;
  return {
    id,
    kind,
    x: clamp(finiteNumber(value.x, 320), 28, 612),
    y: clamp(finiteNumber(value.y, 180), 28, 332),
    scale: clamp(finiteNumber(value.scale, 1), 0.55, 2.2),
    rotation: ((finiteNumber(value.rotation, 0) % 360) + 360) % 360,
    color,
    ...(text ? { text } : {}),
  };
}

export function createEmptyStudioMemoryScene(): StudioMemorySceneCard {
  return {
    version: 1,
    title: '',
    note: '',
    background: 'grid',
    templateId: 'custom',
    shapes: [],
    updatedAt: 0,
  };
}

/** Coerce arbitrary input into a valid scene. Never throws; drops what it cannot fix. */
export function hydrateStudioMemoryScene(value: unknown): StudioMemorySceneCard {
  if (!isRecord(value)) return createEmptyStudioMemoryScene();
  const seen = new Set<string>();
  const shapes: MemorySceneShape[] = [];
  if (Array.isArray(value.shapes)) {
    for (const [index, candidate] of value.shapes.entries()) {
      const shape = normalizeShape(candidate, index);
      if (!shape || seen.has(shape.id)) continue;
      seen.add(shape.id);
      shapes.push(shape);
      if (shapes.length === MEMORY_SCENE_MAX_SHAPES) break;
    }
  }
  const background =
    typeof value.background === 'string' && BACKGROUND_IDS.has(value.background)
      ? (value.background as MemorySceneBackgroundId)
      : 'grid';
  const templateId =
    typeof value.templateId === 'string' && TEMPLATE_IDS.has(value.templateId)
      ? (value.templateId as MemorySceneTemplateId)
      : 'custom';
  return {
    version: 1,
    title: cleanSceneText(value.title, MEMORY_SCENE_TITLE_MAX),
    note: cleanSceneText(value.note, MEMORY_SCENE_NOTE_MAX),
    background,
    templateId,
    shapes,
    updatedAt: Math.max(0, Math.trunc(finiteNumber(value.updatedAt, 0))),
  };
}

/**
 * The exact wire shape the API accepts — no `updatedAt` (the transport stamps it as
 * an ISO string) and no extra keys, because the decoder disallows unknown fields.
 */
export function memoryScenePayload(value: StudioMemorySceneCard): Record<string, unknown> {
  return {
    version: value.version,
    title: value.title,
    note: value.note,
    background: value.background,
    templateId: value.templateId,
    shapes: value.shapes,
  };
}

/** True when the scene carries at least one shape, i.e. the server will accept it. */
export function isPersistableMemoryScene(value: StudioMemorySceneCard): boolean {
  return value.shapes.length >= MEMORY_SCENE_MIN_SHAPES;
}
