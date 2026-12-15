/**
 * The study layout a problem's study canvas starts from (and returns to on a
 * reset): the problem page laid out as cards, left to right in the order a
 * learner works through it. Read the problem (and what it resembles), watch
 * the replay beside the code it walks, explain it with the doodles, then
 * remember it (memory room, scene).
 * Parts a problem does not have are simply left out.
 */
import type { Item } from '@/content/types';
import { listProblemAnimations } from '@/content/problemAnimations';
import { animationPreset } from './ideaAnimationNode';
import type { IdeaColor, IdeaNotePreset } from './ideaBoardDocument';
import type {
  BlueprintLink,
  BlueprintNote,
  BlueprintSection,
  BoardBlueprint,
} from './ideaBoardPresets';
import { problemRoomPreset } from './ideaRoomNode';
import { SECTION_GAP, SECTION_INSET, sectionInsetTop } from './ideaSectionActions';

/**
 * Card sizes keep the replay and its code readable side by side.
 */
export const PROBLEM_CANVAS_PROBLEM_WIDTH = 520;
export const PROBLEM_CANVAS_DOODLE_WIDTH = 720;

const PROBLEM_CANVAS_SIZES = {
  problem: { width: PROBLEM_CANVAS_PROBLEM_WIDTH, height: 580 },
  similar: { width: 400, height: 196 },
  animation: { width: 520, height: 560 },
  animCode: { width: 460, height: 560 },
  doodle: { width: PROBLEM_CANVAS_DOODLE_WIDTH, height: 480 },
  room: { width: 800, height: 540 },
  scene: { width: 800, height: 540 },
} as const;

const COLUMN_GAP = 48;
const STACK_GAP = 36;

export interface ProblemCanvasParts {
  /** The problem has a doodle explainer (`hasScribbleExplainer`). */
  doodle?: boolean | undefined;
  /** The `similar_problems` flag; absent reads as on. */
  similar?: boolean | undefined;
}

export function sharedProblemCanvasBlueprint(
  item: Item,
  parts: ProblemCanvasParts = {},
): BoardBlueprint {
  return problemCanvasBlueprint(item, parts);
}

interface SectionSpec {
  key: string;
  title: string;
  color: IdeaColor;
  description: string;
  cardLayout?: 'row' | 'column';
  cards: { key: string; size: { width: number; height: number }; preset: IdeaNotePreset }[];
}

/** Lay sections across one row; each section chooses how its own cards flow. */
function row(
  specs: readonly SectionSpec[],
  y: number,
): { sections: BlueprintSection[]; notes: BlueprintNote[]; height: number } {
  const sections: BlueprintSection[] = [];
  const notes: BlueprintNote[] = [];
  let x = 0;
  let height = 0;
  for (const spec of specs) {
    if (!spec.cards.length) continue;
    const across = spec.cardLayout === 'row';
    const inner = across
      ? spec.cards.reduce((total, card) => total + card.size.width, 0) +
        SECTION_GAP * (spec.cards.length - 1)
      : Math.max(...spec.cards.map((card) => card.size.width));
    const sectionWidth = SECTION_INSET.left + inner + SECTION_INSET.right;
    const top = sectionInsetTop({ width: sectionWidth, description: spec.description });
    let cardX = x + SECTION_INSET.left;
    let cardY = y + top;
    for (const card of spec.cards) {
      notes.push({
        key: card.key,
        sectionKey: spec.key,
        x: cardX,
        y: cardY,
        width: card.size.width,
        height: card.size.height,
        title: card.preset.title ?? '',
        ...presetFields(card.preset),
      });
      if (across) cardX += card.size.width + SECTION_GAP;
      else cardY += card.size.height + SECTION_GAP;
    }
    const sectionHeight =
      top +
      (across
        ? Math.max(...spec.cards.map((card) => card.size.height))
        : cardY - (y + top) - SECTION_GAP) +
      SECTION_INSET.bottom;
    sections.push({
      key: spec.key,
      title: spec.title,
      color: spec.color,
      description: spec.description,
      x,
      y,
      width: sectionWidth,
      height: sectionHeight,
    });
    height = Math.max(height, sectionHeight);
    x += sectionWidth + COLUMN_GAP;
  }
  return { sections, notes, height };
}

function presetFields(preset: IdeaNotePreset): Omit<BlueprintNote, 'key' | 'x' | 'y' | 'title'> {
  return {
    kind: preset.kind ?? 'idea',
    ...(preset.body !== undefined ? { body: preset.body } : {}),
    ...(preset.color ? { color: preset.color } : {}),
    ...(preset.language ? { language: preset.language } : {}),
    ...(preset.referenceId ? { referenceId: preset.referenceId } : {}),
    ...(preset.palaceId ? { palaceId: preset.palaceId } : {}),
    ...(preset.meta ? { meta: preset.meta as BlueprintNote['meta'] } : {}),
  };
}

/** The study layout for one problem. */
export function problemCanvasBlueprint(item: Item, parts: ProblemCanvasParts = {}): BoardBlueprint {
  const S = PROBLEM_CANVAS_SIZES;
  const id = item.id;
  const hasReplay = listProblemAnimations(item).length > 0;
  const replay = hasReplay ? animationPreset(id, item) : null;
  const room = problemRoomPreset(id, item, item.title);

  const read: SectionSpec = {
    key: 'read',
    title: 'Read it',
    color: 'sky',
    description: 'The problem, and the ones like it.',
    cards: [
      {
        key: 'problem',
        size: S.problem,
        preset: {
          kind: 'problem',
          title: item.title,
          referenceId: id,
          color: 'sky',
          meta: { view: 'page' },
        },
      },
      ...(parts.similar !== false
        ? [
            {
              key: 'similar',
              size: S.similar,
              preset: {
                kind: 'similar',
                title: 'Similar problems',
                referenceId: id,
                color: 'sky',
              } satisfies IdeaNotePreset,
            },
          ]
        : []),
    ],
  };
  const watch: SectionSpec = {
    key: 'watch',
    title: 'Watch it run',
    color: 'lavender',
    description: 'Step the replay; the code lights each line.',
    cardLayout: 'row',
    cards: replay
      ? [
          { key: 'animation', size: S.animation, preset: replay },
          {
            key: 'anim-code',
            size: S.animCode,
            preset: {
              kind: 'anim-code',
              title: 'Animation code',
              referenceId: id,
              color: 'lavender',
            },
          },
        ]
      : [],
  };
  const explain: SectionSpec = {
    key: 'explain',
    title: 'Explain it',
    color: 'sun',
    description: 'The idea, drawn step by step.',
    cards: parts.doodle
      ? [
          {
            key: 'doodle',
            size: S.doodle,
            preset: { kind: 'doodle', title: 'Doodles', referenceId: id, color: 'sun' },
          },
        ]
      : [],
  };
  const remember: SectionSpec = {
    key: 'remember',
    title: 'Remember it',
    color: 'rose',
    description: 'The room and scene that hold it.',
    cards: [
      ...(room ? [{ key: 'room', size: S.room, preset: room }] : []),
      {
        key: 'scene',
        size: S.scene,
        preset: {
          kind: 'scene-link',
          title: `${item.title} scene`.slice(0, 100),
          color: 'rose',
          meta: { sceneId: id },
        },
      },
    ],
  };
  const rows = [
    [read, watch],
    [explain, remember],
  ];
  const sections: BlueprintSection[] = [];
  const notes: BlueprintNote[] = [];
  let y = 0;
  for (const specs of rows) {
    const laid = row(specs, y);
    if (!laid.sections.length) continue;
    sections.push(...laid.sections);
    notes.push(...laid.notes);
    y += laid.height + STACK_GAP;
  }

  const has = new Set(notes.map((note) => note.key));
  const links: BlueprintLink[] = (
    [
      { from: 'problem', to: 'animation', label: 'watch', relation: 'leads' },
      { from: 'animation', to: 'anim-code', label: 'same step', relation: 'supports' },
      { from: 'problem', to: 'room', label: 'remember', relation: 'leads' },
    ] satisfies BlueprintLink[]
  ).filter((link) => has.has(link.from) && has.has(link.to));
  return { sections, notes, links };
}
