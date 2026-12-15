import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  ideaBoardMaps,
  updateIdeaNote,
  updateIdeaSection,
} from './ideaBoardDocument';
import { applyBoardBlueprint, blueprintBounds, type BlueprintBoard } from './ideaBoardPresets';
import { problemCanvasBlueprint, sharedProblemCanvasBlueprint } from './problemCanvasBlueprint';

const mocks = vi.hoisted(() => ({
  animations: [{ id: 'three-sum-core', title: '3Sum' }] as { id: string; title: string }[],
  room: true,
}));

vi.mock('@/content/problemAnimations', () => ({
  listProblemAnimations: () => mocks.animations,
}));
vi.mock('./ideaRoomNode', () => ({
  problemRoomPreset: (id: string, _item: unknown, title: string) =>
    mocks.room ? { kind: 'room', title: `${title} room`, referenceId: id, color: 'mint' } : null,
}));

const ITEM = {
  id: 'three-sum-core',
  title: '3Sum',
  pluginId: 'three-sum-core',
  tags: ['arrays'],
} as unknown as Item;

describe('problemCanvasBlueprint', () => {
  it('omits scratch and game from the default canvas and shared import', () => {
    for (const blueprint of [problemCanvasBlueprint(ITEM), sharedProblemCanvasBlueprint(ITEM)]) {
      expect(blueprint.sections.map((section) => section.key)).not.toContain('write');
      expect(blueprint.sections.map((section) => section.key)).not.toContain('practise');
      expect(blueprint.notes.map((note) => note.key)).not.toContain('scratch');
      expect(blueprint.notes.map((note) => note.key)).not.toContain('game');
    }
  });

  it('lays out two sections per row with larger doodle and memory cards', () => {
    const blueprint = problemCanvasBlueprint(ITEM, { doodle: true });
    expect(blueprint.sections.map((section) => section.title)).toEqual([
      'Read it',
      'Watch it run',
      'Explain it',
      'Remember it',
    ]);
    const kinds = Object.fromEntries(blueprint.notes.map((note) => [note.key, note.kind]));
    expect(kinds).toEqual({
      problem: 'problem',
      similar: 'similar',
      animation: 'animation',
      'anim-code': 'anim-code',
      doodle: 'doodle',
      room: 'room',
      scene: 'scene-link',
    });
    const problem = blueprint.notes.find((note) => note.key === 'problem')!;
    expect(problem).toMatchObject({ referenceId: 'three-sum-core', meta: { view: 'page' } });
    expect(problem.width).toBe(520);
    expect(blueprint.sections.find((section) => section.key === 'read')?.width).toBe(568);
    const code = blueprint.notes.find((note) => note.key === 'anim-code')!;
    const animation = blueprint.notes.find((note) => note.key === 'animation')!;
    const doodle = blueprint.notes.find((note) => note.key === 'doodle')!;
    const room = blueprint.notes.find((note) => note.key === 'room')!;
    const scene = blueprint.notes.find((note) => note.key === 'scene')!;
    expect(code.kind).toBe('anim-code');
    expect(code.sectionKey).toBe('watch');
    expect(code.x).toBeGreaterThan(animation.x + animation.width!);
    expect(code.y).toBe(animation.y);
    expect(blueprint.sections.slice(0, 2).map((section) => section.y)).toEqual([0, 0]);
    expect(blueprint.sections.slice(2).map((section) => section.y)).toEqual([
      blueprint.sections[2]!.y,
      blueprint.sections[2]!.y,
    ]);
    expect(blueprint.sections[2]!.y).toBeGreaterThan(
      Math.max(...blueprint.sections.slice(0, 2).map((section) => section.y + section.height)),
    );
    expect([doodle.width, doodle.height]).toEqual([720, 480]);
    expect([room.width, room.height]).toEqual([800, 540]);
    expect([scene.width, scene.height]).toEqual([800, 540]);
    expect(blueprint.links.map((link) => `${link.from}->${link.to}`)).toEqual([
      'problem->animation',
      'animation->anim-code',
      'problem->room',
    ]);
    // Every card sits inside its section.
    for (const note of blueprint.notes) {
      const section = blueprint.sections.find((entry) => entry.key === note.sectionKey)!;
      expect(note.x).toBeGreaterThanOrEqual(section.x);
      expect(note.y + (note.height ?? 0)).toBeLessThanOrEqual(section.y + section.height);
    }
    expect(blueprintBounds(blueprint)).toMatchObject({ x: 0, y: 0 });
  });

  it('leaves out the parts a problem does not have', () => {
    mocks.animations = [];
    mocks.room = false;
    const blueprint = problemCanvasBlueprint(ITEM);
    expect(blueprint.notes.map((note) => note.key)).toEqual(['problem', 'similar', 'scene']);
    expect(blueprint.sections.map((section) => section.key)).toEqual(['read', 'remember']);
    expect(blueprint.links).toEqual([]);
  });
});

describe('laying the study layout out on two devices', () => {
  function docBoard(doc: Y.Doc): BlueprintBoard {
    const maps = ideaBoardMaps(doc);
    return {
      checkpoint: () => {},
      get notes() {
        return [...maps.notes.keys()];
      },
      get sections() {
        return [...maps.sections.keys()];
      },
      get links() {
        return [...maps.links.keys()];
      },
      addSection: (point: { x: number; y: number }, options?: { id?: string }) =>
        addIdeaSection(doc, point, options?.id),
      updateSection: (id: string, change: Parameters<typeof updateIdeaSection>[2]) =>
        updateIdeaSection(doc, id, change),
      addNote: (
        point: { x: number; y: number },
        sectionId: string | null,
        preset: Parameters<typeof addIdeaNote>[4],
        options?: { id?: string },
      ) => addIdeaNote(doc, point, 'me', sectionId, preset, options?.id),
      updateNote: (id: string, change: Parameters<typeof updateIdeaNote>[2]) =>
        updateIdeaNote(doc, id, change),
      updateNoteBlocks: () => {},
      addLink: (
        source: string,
        target: string,
        style?: Parameters<typeof addIdeaLink>[3],
        label?: string,
        options?: { id?: string },
      ) => addIdeaLink(doc, source, target, style, label, options?.id),
    } as unknown as BlueprintBoard;
  }

  const ids = {
    note: (key: string) => `study:${key}`,
    section: (key: string) => `study-section:${key}`,
    link: (from: string, to: string) => `study-link:${from}:${to}`,
  };

  it('leaves the similar-problems card out while that switch is off', () => {
    const blueprint = problemCanvasBlueprint(ITEM, { doodle: true, similar: false });
    expect(blueprint.notes.map((note) => note.key)).not.toContain('similar');
    expect(blueprint.notes.map((note) => note.key)).toContain('problem');
  });

  it('merges into one layout, not two stacked ones', () => {
    const blueprint = problemCanvasBlueprint(ITEM, {});
    const here = new Y.Doc();
    const there = new Y.Doc();
    applyBoardBlueprint(docBoard(here), blueprint, { x: 0, y: 0 }, ids);
    applyBoardBlueprint(docBoard(there), blueprint, { x: 0, y: 0 }, ids);
    Y.applyUpdate(here, Y.encodeStateAsUpdate(there));
    const maps = ideaBoardMaps(here);
    expect(maps.notes.size).toBe(blueprint.notes.length);
    expect(maps.sections.size).toBe(blueprint.sections.length);
    expect(maps.links.size).toBe(blueprint.links.length);
    // Laying out again on the same canvas adds nothing either.
    applyBoardBlueprint(docBoard(here), blueprint, { x: 0, y: 0 }, ids);
    expect(maps.notes.size).toBe(blueprint.notes.length);
  });
});
