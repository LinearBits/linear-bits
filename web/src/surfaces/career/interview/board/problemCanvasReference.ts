import * as Y from 'yjs';
import type { Item } from '@/content/types';
import {
  IDEA_SECTION_LIMIT,
  addIdeaLink,
  addIdeaSection,
  ideaBoardMaps,
  readIdeaBoard,
  removeIdeaNote,
  removeIdeaSection,
  updateIdeaNote,
  updateIdeaSection,
} from './ideaBoardDocument';
import { DEFAULT_PAGE_ID, readIdeaPages } from './ideaBoardPages';
import { SECTION_GAP, SECTION_INSET, sectionInsetTop } from './ideaSectionActions';
import {
  PROBLEM_CANVAS_DOODLE_WIDTH,
  PROBLEM_CANVAS_PROBLEM_WIDTH,
  problemCanvasBlueprint,
} from './problemCanvasBlueprint';

const COLUMN_GAP = 48;
const STACK_GAP = 36;
const CODE_SECTION_ID = 'study-section:solution';
const REFERENCE_NOTE_ID = 'study:solution';
const ANIMATION_CODE_ID = 'study:anim-code';
const STATE_MAP = 'problem-canvas-v1';
const LAYOUT_VERSION = 2;
const GRID_LAYOUT_VERSION = 1;
const PROBLEM_WIDTH_VERSION = 1;
const PREVIOUS_PROBLEM_WIDTH = 400;
const DOODLE_WIDTH_VERSION = 1;
const PREVIOUS_DOODLE_WIDTH = 560;

function occupiedHeight(
  maps: ReturnType<typeof ideaBoardMaps>,
  sectionId: string,
  top: number,
  minimum: number,
): number {
  let height = minimum;
  maps.notes.forEach((note) => {
    if (note.get('sectionId') !== sectionId) return;
    const y = note.get('y');
    const cardHeight = note.get('height');
    if (typeof y === 'number' && typeof cardHeight === 'number')
      height = Math.max(height, y + cardHeight + SECTION_INSET.bottom - top);
  });
  return Math.ceil(height);
}

/** Replace the added reference card with the existing replay's animation-code card. */
export function ensureProblemCanvasReference(doc: Y.Doc, item: Item): string | null {
  const maps = ideaBoardMaps(doc);
  const state = doc.getMap<unknown>(STATE_MAP);
  if (state.get('studyCodeLayoutVersion') === LAYOUT_VERSION && !maps.notes.has(REFERENCE_NOTE_ID))
    return null;

  const firstPage = readIdeaPages(doc)[0]?.id ?? DEFAULT_PAGE_ID;
  const onFirst = (page?: string) =>
    !page || page === firstPage || (page === DEFAULT_PAGE_ID && firstPage !== DEFAULT_PAGE_ID);
  const snapshot = readIdeaBoard(doc);
  const watch = snapshot.sections.find(
    (section) => section.id === 'study-section:watch' && onFirst(section.page),
  );
  const oldCodeSection = snapshot.sections.find(
    (section) => section.id === CODE_SECTION_ID && onFirst(section.page),
  );
  const animation = snapshot.notes.find(
    (note) => note.id === 'study:animation' && onFirst(note.page),
  );
  const animationCode = snapshot.notes.find(
    (note) => note.id === ANIMATION_CODE_ID && onFirst(note.page),
  );
  const blueprint = problemCanvasBlueprint(item);
  const codeCard = blueprint.notes.find((note) => note.key === 'anim-code');
  const codeSection = codeCard
    ? {
        title: 'Animation code',
        color: 'lavender' as const,
        description: 'Follow the highlighted lines beside the replay.',
        width: SECTION_INSET.left + (codeCard.width ?? 460) + SECTION_INSET.right,
        height:
          sectionInsetTop({
            width: SECTION_INSET.left + (codeCard.width ?? 460) + SECTION_INSET.right,
            description: 'Follow the highlighted lines beside the replay.',
          }) +
          (codeCard.height ?? 560) +
          SECTION_INSET.bottom,
      }
    : null;
  const watchSection = blueprint.sections.find((section) => section.key === 'watch');
  const moveCode = !!(watch && animation && animationCode && codeSection && codeCard);

  if (!moveCode && !maps.notes.has(REFERENCE_NOTE_ID) && !oldCodeSection) return null;
  if (moveCode && !oldCodeSection && maps.sections.size >= IDEA_SECTION_LIMIT)
    return 'Not enough room to move animation code beside the replay';

  doc.transact(() => {
    if (maps.notes.has(REFERENCE_NOTE_ID)) removeIdeaNote(doc, REFERENCE_NOTE_ID);

    if (!moveCode || !watch || !animation || !animationCode || !codeSection || !codeCard) {
      if (oldCodeSection) {
        const hasOtherCards = [...maps.notes.values()].some(
          (note) => note.get('sectionId') === CODE_SECTION_ID,
        );
        if (hasOtherCards) {
          updateIdeaSection(doc, CODE_SECTION_ID, { title: 'Study notes' });
        } else {
          removeIdeaSection(doc, CODE_SECTION_ID);
          const edge = oldCodeSection.x + oldCodeSection.width + COLUMN_GAP;
          const occupied =
            snapshot.sections.some(
              (section) =>
                section.id !== CODE_SECTION_ID &&
                onFirst(section.page) &&
                section.x === oldCodeSection.x,
            ) ||
            snapshot.notes.some(
              (note) =>
                note.id !== REFERENCE_NOTE_ID &&
                onFirst(note.page) &&
                note.x >= oldCodeSection.x &&
                note.x < edge,
            );
          if (!occupied) {
            for (const section of snapshot.sections) {
              if (section.id !== CODE_SECTION_ID && onFirst(section.page) && section.x >= edge)
                maps.sections
                  .get(section.id)
                  ?.set('x', section.x - oldCodeSection.width - COLUMN_GAP);
            }
            for (const note of snapshot.notes) {
              if (note.id !== REFERENCE_NOTE_ID && onFirst(note.page) && note.x >= edge)
                maps.notes.get(note.id)?.set('x', note.x - oldCodeSection.width - COLUMN_GAP);
            }
          }
        }
      }
      state.set('studyCodeLayoutVersion', LAYOUT_VERSION);
      return;
    }

    const x = watch.x + watch.width + COLUMN_GAP;
    const y = watch.y;
    if (!oldCodeSection) {
      const shift = codeSection.width + COLUMN_GAP;
      const needsSpace = snapshot.sections.some(
        (section) => onFirst(section.page) && section.x >= x && section.x < x + shift,
      );
      if (needsSpace) {
        for (const section of snapshot.sections) {
          if (onFirst(section.page) && section.x >= x)
            maps.sections.get(section.id)?.set('x', section.x + shift);
        }
        for (const note of snapshot.notes) {
          if (onFirst(note.page) && note.x >= x) maps.notes.get(note.id)?.set('x', note.x + shift);
        }
      }
      addIdeaSection(doc, { x, y }, CODE_SECTION_ID);
      maps.sections.get(CODE_SECTION_ID)?.set('page', firstPage);
    }

    updateIdeaSection(doc, CODE_SECTION_ID, {
      title: codeSection.title,
      color: codeSection.color,
      description: codeSection.description ?? '',
      x,
      y,
      width: codeSection.width,
    });
    updateIdeaNote(doc, ANIMATION_CODE_ID, {
      sectionId: CODE_SECTION_ID,
      x: x + SECTION_INSET.left,
      y: animation.y,
      width: codeCard.width,
      height: codeCard.height,
    });
    const codeHeight = occupiedHeight(maps, CODE_SECTION_ID, y, codeSection.height);
    updateIdeaSection(doc, CODE_SECTION_ID, { height: codeHeight });
    if (watchSection)
      updateIdeaSection(doc, watch.id, {
        height: occupiedHeight(maps, watch.id, watch.y, watchSection.height),
      });

    const explain = snapshot.sections.find(
      (section) =>
        section.id === 'study-section:explain' &&
        oldCodeSection &&
        section.x === oldCodeSection.x &&
        section.y === oldCodeSection.y + oldCodeSection.height + STACK_GAP,
    );
    if (explain) updateIdeaSection(doc, explain.id, { x, y: y + codeHeight + STACK_GAP });
    maps.links.delete('study-link:problem:scratch');
    if (maps.notes.has('study:scratch'))
      addIdeaLink(
        doc,
        ANIMATION_CODE_ID,
        'study:scratch',
        { relation: 'leads' },
        'try it',
        'study-link:anim-code:scratch',
      );
    state.set('studyCodeLayoutVersion', LAYOUT_VERSION);
  }, 'problem-canvas-code-layout');
  return null;
}

/** Remove the seeded Similar problems card while keeping learner-added cards. */
export function removeProblemCanvasMainSimilarity(doc: Y.Doc): boolean {
  const firstPage = readIdeaPages(doc)[0]?.id ?? DEFAULT_PAGE_ID;
  const onFirst = (page?: string) =>
    !page || page === firstPage || (page === DEFAULT_PAGE_ID && firstPage !== DEFAULT_PAGE_ID);
  const snapshot = readIdeaBoard(doc);
  const similar = snapshot.notes.find(
    (note) => note.id === 'study:similar' && note.kind === 'similar' && onFirst(note.page),
  );
  if (!similar) return false;
  const section = (key: string) =>
    snapshot.sections.find((part) => part.id === `study-section:${key}` && onFirst(part.page));
  const read = section('read');
  const watch = section('watch');
  const write = section('write');

  doc.transact(() => {
    removeIdeaNote(doc, similar.id);
    if (!read || similar.sectionId !== read.id) return;
    const seededHeight = similar.y + (similar.height ?? 196) + SECTION_INSET.bottom - read.y;
    const height =
      read.height > seededHeight + 8
        ? read.height
        : occupiedHeight(ideaBoardMaps(doc), read.id, read.y, 280);
    if (height === read.height) return;
    updateIdeaSection(doc, read.id, { height });

    const oldRowHeight = Math.max(read.height, watch?.height ?? 0, write?.height ?? 0);
    const newRowHeight = Math.max(height, watch?.height ?? 0, write?.height ?? 0);
    const oldSecondY = read.y + oldRowHeight + STACK_GAP;
    const newSecondY = read.y + newRowHeight + STACK_GAP;
    if (newSecondY >= oldSecondY) return;
    for (const key of ['explain', 'remember', 'practise']) {
      const part = section(key);
      if (part?.y === oldSecondY) updateIdeaSection(doc, part.id, { y: newSecondY });
    }
  }, 'problem-canvas-remove-main-similarity');
  return true;
}

/** Bring saved study sections into the three-across layout without replacing learner cards. */
export function ensureProblemCanvasGrid(doc: Y.Doc): boolean {
  const state = doc.getMap<unknown>(STATE_MAP);
  if (state.get('studyGridLayoutVersion') === GRID_LAYOUT_VERSION) return false;
  const firstPage = readIdeaPages(doc)[0]?.id ?? DEFAULT_PAGE_ID;
  const snapshot = readIdeaBoard(doc);
  const onFirst = (page?: string) =>
    !page || page === firstPage || (page === DEFAULT_PAGE_ID && firstPage !== DEFAULT_PAGE_ID);
  const section = (key: string) =>
    snapshot.sections.find((part) => part.id === `study-section:${key}` && onFirst(part.page));
  const read = section('read');
  if (!read) return false;

  const watch = section('watch');
  const oldCodeSection = section('solution');
  const animation = snapshot.notes.find(
    (note) => note.id === 'study:animation' && onFirst(note.page),
  );
  const code = snapshot.notes.find((note) => note.id === ANIMATION_CODE_ID && onFirst(note.page));
  const rows = [
    ['read', 'watch', 'write'],
    ['explain', 'remember', 'practise'],
  ];

  doc.transact(() => {
    if (watch && oldCodeSection && animation && code && code.sectionId === oldCodeSection.id) {
      const codeX = animation.x + (animation.width ?? 0) + SECTION_GAP;
      updateIdeaNote(doc, code.id, { sectionId: watch.id, x: codeX, y: animation.y });
      const maps = ideaBoardMaps(doc);
      updateIdeaSection(doc, watch.id, {
        width: Math.max(watch.width, codeX + (code.width ?? 0) + SECTION_INSET.right - watch.x),
        height: occupiedHeight(maps, watch.id, watch.y, 280),
      });
      const hasOtherCards = [...maps.notes.values()].some(
        (note) => note.get('sectionId') === oldCodeSection.id,
      );
      if (hasOtherCards) updateIdeaSection(doc, oldCodeSection.id, { title: 'Study notes' });
      else removeIdeaSection(doc, oldCodeSection.id);
    }

    const current = readIdeaBoard(doc);
    const byId = new Map(current.sections.map((part) => [part.id, part]));
    let y = read.y;
    for (const keys of rows) {
      let x = read.x;
      let rowHeight = 0;
      for (const key of keys) {
        const part = byId.get(`study-section:${key}`);
        if (!part || !onFirst(part.page)) continue;
        updateIdeaSection(doc, part.id, { x, y });
        x += part.width + COLUMN_GAP;
        rowHeight = Math.max(rowHeight, part.height);
      }
      if (rowHeight) y += rowHeight + STACK_GAP;
    }
    state.set('studyGridLayoutVersion', GRID_LAYOUT_VERSION);
  }, 'problem-canvas-grid-layout');
  return true;
}

/** Widen the original study card and its section without changing a resized card. */
export function ensureProblemCanvasProblemWidth(doc: Y.Doc): boolean {
  const state = doc.getMap<unknown>(STATE_MAP);
  if (state.get('studyProblemWidthVersion') === PROBLEM_WIDTH_VERSION) return false;
  const firstPage = readIdeaPages(doc)[0]?.id ?? DEFAULT_PAGE_ID;
  const onFirst = (page?: string) =>
    !page || page === firstPage || (page === DEFAULT_PAGE_ID && firstPage !== DEFAULT_PAGE_ID);
  const snapshot = readIdeaBoard(doc);
  const read = snapshot.sections.find(
    (section) => section.id === 'study-section:read' && onFirst(section.page),
  );
  const problem = snapshot.notes.find(
    (note) => note.id === 'study:problem' && note.kind === 'problem' && onFirst(note.page),
  );
  if (!read || !problem || problem.sectionId !== read.id) return false;

  const widen = problem.width === PREVIOUS_PROBLEM_WIDTH;
  doc.transact(() => {
    if (widen) {
      updateIdeaNote(doc, problem.id, { width: PROBLEM_CANVAS_PROBLEM_WIDTH });
      const neededWidth = problem.x + PROBLEM_CANVAS_PROBLEM_WIDTH + SECTION_INSET.right - read.x;
      if (neededWidth > read.width) {
        const delta = neededWidth - read.width;
        updateIdeaSection(doc, read.id, { width: neededWidth });
        const next = snapshot.sections.find(
          (section) =>
            section.id === 'study-section:watch' &&
            onFirst(section.page) &&
            section.y === read.y &&
            section.x === read.x + read.width + COLUMN_GAP,
        );
        if (next) {
          for (const section of snapshot.sections) {
            if (onFirst(section.page) && section.y === read.y && section.x >= next.x)
              updateIdeaSection(doc, section.id, { x: section.x + delta });
          }
        }
      }
    }
    state.set('studyProblemWidthVersion', PROBLEM_WIDTH_VERSION);
  }, 'problem-canvas-problem-width');
  return widen;
}

/** Widen a saved default doodle card and keep the next section beside it. */
export function ensureProblemCanvasDoodleWidth(doc: Y.Doc): boolean {
  const state = doc.getMap<unknown>(STATE_MAP);
  if (state.get('studyDoodleWidthVersion') === DOODLE_WIDTH_VERSION) return false;
  const firstPage = readIdeaPages(doc)[0]?.id ?? DEFAULT_PAGE_ID;
  const onFirst = (page?: string) =>
    !page || page === firstPage || (page === DEFAULT_PAGE_ID && firstPage !== DEFAULT_PAGE_ID);
  const snapshot = readIdeaBoard(doc);
  const doodle = snapshot.notes.find(
    (note) => note.id === 'study:doodle' && note.kind === 'doodle' && onFirst(note.page),
  );
  const explain = snapshot.sections.find(
    (section) => section.id === 'study-section:explain' && onFirst(section.page),
  );
  const widen = doodle?.width === PREVIOUS_DOODLE_WIDTH;

  doc.transact(() => {
    if (widen && doodle) {
      updateIdeaNote(doc, doodle.id, { width: PROBLEM_CANVAS_DOODLE_WIDTH });
      if (explain && doodle.sectionId === explain.id) {
        const neededWidth =
          doodle.x + PROBLEM_CANVAS_DOODLE_WIDTH + SECTION_INSET.right - explain.x;
        if (neededWidth > explain.width) {
          const delta = neededWidth - explain.width;
          updateIdeaSection(doc, explain.id, { width: neededWidth });
          const next = snapshot.sections.find(
            (section) =>
              section.id === 'study-section:remember' &&
              onFirst(section.page) &&
              section.y === explain.y &&
              section.x === explain.x + explain.width + COLUMN_GAP,
          );
          if (next) {
            const shifted = snapshot.sections.filter(
              (section) => onFirst(section.page) && section.y === explain.y && section.x >= next.x,
            );
            const ids = new Set(shifted.map((section) => section.id));
            for (const section of shifted)
              updateIdeaSection(doc, section.id, { x: section.x + delta });
            for (const note of snapshot.notes) {
              if (note.sectionId && ids.has(note.sectionId))
                updateIdeaNote(doc, note.id, { x: note.x + delta });
            }
          }
        }
      }
    }
    state.set('studyDoodleWidthVersion', DOODLE_WIDTH_VERSION);
  }, 'problem-canvas-doodle-width');
  return widen;
}
