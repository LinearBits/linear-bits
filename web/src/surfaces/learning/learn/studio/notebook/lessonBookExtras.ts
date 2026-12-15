import type { LessonBlock } from '@/content/lessons/types';
import { isRecord } from '@/lib/utils/isRecord';
import type { ScribbleSpec, SpecStep } from './scribble/spec/scribbleSpec';

/**
 * The lesson book's study row, delivered with the access-checked lesson body
 * under `lessonBook` (a course pack's `PackLesson.book` lands here). The
 * definition box and quiz ride in `notebookContent`, the comic in
 * `notebookComic`, so the notebook skin reads them like any other lesson.
 *
 * Packs are checked in full when the catalog is built; this only keeps a
 * malformed body from reaching the renderer.
 */
export type LessonBookExtras = {
  /** Animate: one framed doodle step, played on open. */
  animation?: SpecStep;
  /** Doodles: a step-by-step explainer ending on the lesson's code. */
  doodles?: Pick<ScribbleSpec, 'title' | 'kicker' | 'steps'>;
  /** Games: a Dojo game id. */
  game?: string;
  /** Similar: catalog item ids that teach a related idea. */
  similar?: string[];
};

const FRAMED = new Set(['array', 'grid', 'graph', 'plot']);

const isText = (value: unknown): value is string =>
  typeof value === 'string' && value.trim().length > 0;
const isNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value);
const isRecordList = (value: unknown): value is Record<string, unknown>[] =>
  Array.isArray(value) && value.every(isRecord);
const isNonEmptyRecordList = (value: unknown): value is Record<string, unknown>[] =>
  isRecordList(value) && value.length > 0;
const isAxis = (value: unknown) => isRecord(value) && isNumber(value.min) && isNumber(value.max);
const isPoint = (value: unknown) =>
  Array.isArray(value) && value.length === 2 && isNumber(value[0]) && isNumber(value[1]);

/** The arrays each scene's renderer walks, so a malformed body never reaches it. */
function isScene(value: unknown): boolean {
  if (!isRecord(value) || typeof value.kind !== 'string') return false;
  if (FRAMED.has(value.kind)) {
    if (
      !isNonEmptyRecordList(value.frames) ||
      !value.frames.every((frame) => typeof frame.hint === 'string')
    ) {
      return false;
    }
  }
  switch (value.kind) {
    case 'story':
      return isNonEmptyRecordList(value.props);
    case 'cards':
      return (
        isNonEmptyRecordList(value.cards) && value.cards.every((card) => Array.isArray(card.lines))
      );
    case 'growth':
      return isNonEmptyRecordList(value.rows);
    case 'array':
      return (
        isNonEmptyRecordList(value.rows) && value.rows.every((row) => Array.isArray(row.values))
      );
    case 'grid':
      return (
        Array.isArray(value.cells) && value.cells.length > 0 && value.cells.every(Array.isArray)
      );
    case 'graph':
      return isNonEmptyRecordList(value.nodes) && isRecordList(value.edges);
    case 'plot':
      return (
        isAxis(value.x) &&
        isAxis(value.y) &&
        isNonEmptyRecordList(value.curves) &&
        value.curves.every(
          (curve) =>
            Array.isArray(curve.points) && curve.points.length >= 2 && curve.points.every(isPoint),
        )
      );
    case 'code':
      return (
        isText(value.code) &&
        isRecordList(value.notes) &&
        value.notes.every(
          (note) => typeof note.match === 'string' && typeof note.note === 'string',
        ) &&
        isRecord(value.cost)
      );
    default:
      return false;
  }
}

function isStep(value: unknown): value is SpecStep {
  return (
    isRecord(value) &&
    isText(value.id) &&
    isText(value.label) &&
    isText(value.title) &&
    isText(value.tone) &&
    Array.isArray(value.body) &&
    value.body.every((paragraph) => typeof paragraph === 'string') &&
    isScene(value.scene)
  );
}

export function lessonBookExtrasFromBody(
  body: unknown,
  blocks: readonly LessonBlock[] = [],
): LessonBookExtras {
  const raw = isRecord(body) && isRecord(body.lessonBook) ? body.lessonBook : {};
  const extras: LessonBookExtras = {};
  if (isStep(raw.animation) && FRAMED.has(raw.animation.scene.kind)) {
    extras.animation = raw.animation;
  }
  const doodles = raw.doodles;
  if (
    isRecord(doodles) &&
    isText(doodles.title) &&
    typeof doodles.kicker === 'string' &&
    Array.isArray(doodles.steps) &&
    doodles.steps.length > 0 &&
    doodles.steps.every(isStep)
  ) {
    extras.doodles = { title: doodles.title, kicker: doodles.kicker, steps: doodles.steps };
  }
  if (isText(raw.game)) extras.game = raw.game.trim();
  const authored = Array.isArray(raw.similar) ? raw.similar.filter(isText) : [];
  const problemRefs = blocks.flatMap((block) =>
    block.kind === 'problemRef' ? [block.itemId] : [],
  );
  const similar = [
    ...new Set((authored.length ? authored : problemRefs).filter(isText).map((id) => id.trim())),
  ];
  if (similar.length) extras.similar = similar;
  return extras;
}

/** The one-step explainer a lesson's Animate chip opens. */
export function lessonAnimationSpec(
  lessonId: string,
  lessonTitle: string,
  animation: SpecStep,
): ScribbleSpec {
  return { itemId: lessonId, title: animation.title, kicker: lessonTitle, steps: [animation] };
}

/** The explainer a lesson's Doodles chip opens. */
export function lessonDoodleSpec(
  lessonId: string,
  doodles: NonNullable<LessonBookExtras['doodles']>,
): ScribbleSpec {
  return { itemId: lessonId, title: doodles.title, kicker: doodles.kicker, steps: doodles.steps };
}
