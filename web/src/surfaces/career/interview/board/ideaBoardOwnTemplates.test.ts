import { describe, expect, it } from 'vitest';
import * as Y from 'yjs';
import {
  addIdeaLink,
  addIdeaNote,
  addIdeaSection,
  readIdeaBoard,
  updateIdeaNote,
  updateIdeaSection,
  type IdeaBoardSnapshot,
  type IdeaNotePreset,
} from './ideaBoardDocument';
import { BOARD_PRESETS } from './ideaBoardPresets';
import {
  boardTemplateParts,
  boardTemplateRefusal,
  boardTemplateSnapshot,
  readBoardTemplate,
} from './ideaBoardOwnTemplates';

const PICTURE = 'data:image/png;base64,iVBORw0KGgo=';

function board() {
  const doc = new Y.Doc();
  const section = addIdeaSection(doc, { x: 4000, y: 2000 })!;
  updateIdeaSection(doc, section, { title: 'Went well' });
  const inside = addIdeaNote(doc, { x: 4040, y: 2080 }, 'Sam Doe', section, {
    title: 'Shipped on time',
    body: 'Pairing helped',
    meta: { minutes: 5, owner: 'user-9', session: 'ABC123', lastRun: '{"ok":true}', pin: 171 },
  })!;
  updateIdeaNote(doc, inside, { assignee: 'Sam Doe', status: 'done', priority: true });
  const loose = addIdeaNote(doc, { x: 5200, y: 2080 }, 'Sam Doe', null, {
    kind: 'decision',
    title: 'Try it?',
    meta: { options: 'Yes\nNo', choice: 'Yes', decidedAt: 1_700_000_000_000 },
  })!;
  addIdeaLink(doc, inside, loose, { relation: 'leads' });
  return { doc, section, inside, loose, content: readIdeaBoard(doc) };
}

const add = (doc: Y.Doc, preset: IdeaNotePreset) =>
  addIdeaNote(doc, { x: 0, y: 0 }, 'Sam Doe', null, preset)!;

describe('boardTemplateParts', () => {
  it('lists each section and the cards outside one', () => {
    const { content, section } = board();
    expect(boardTemplateParts({ content, title: '' })).toEqual([
      { key: section, label: 'Went well', cards: 1 },
      { key: 'loose', label: 'Cards outside a section', cards: 1 },
    ]);
  });

  it('keeps to the selection, a selected section with all its cards', () => {
    const { content, section, loose } = board();
    const parts = (noteIds: string[], sectionIds: string[]) =>
      boardTemplateParts({ content, title: '', selection: { noteIds, sectionIds } });
    expect(parts([], [section])).toEqual([{ key: section, label: 'Went well', cards: 1 }]);
    expect(parts([loose], [])).toEqual([{ key: 'loose', label: 'Cards', cards: 1 }]);
  });
});

describe('boardTemplateSnapshot', () => {
  it('keeps the layout and the words but not the people, answers or live session', () => {
    const { content, section } = board();
    const { blueprint, leftOut } = boardTemplateSnapshot({ content, title: '' }, [
      section,
      'loose',
    ]);
    expect(leftOut).toEqual([]);
    expect(blueprint.sections.map((item) => item.title)).toEqual(['Went well']);
    const inside = blueprint.notes.find((note) => note.title === 'Shipped on time')!;
    expect(inside).toMatchObject({ body: 'Pairing helped', priority: true, meta: { minutes: 5 } });
    expect(inside.sectionKey).toBe(blueprint.sections[0]!.key);
    expect(blueprint.notes.find((note) => note.title === 'Try it?')!.meta).toEqual({
      options: 'Yes\nNo',
    });
    expect(blueprint.links).toHaveLength(1);
    const json = JSON.stringify(blueprint);
    for (const secret of ['Sam Doe', 'user-9', 'ABC123', 'done', section])
      expect(json).not.toContain(secret);
  });

  it('centers the copy so a board far from the origin comes back whole', () => {
    const { content, section } = board();
    const { blueprint } = boardTemplateSnapshot({ content, title: '' }, [section, 'loose']);
    expect(readBoardTemplate(blueprint, { interviewTools: true })).toMatchObject({
      sections: blueprint.sections,
      notes: blueprint.notes,
      links: blueprint.links,
    });
    const xs = [...blueprint.sections, ...blueprint.notes].map((item) => Math.abs(item.x));
    expect(Math.max(...xs)).toBeLessThan(2000);
  });

  it('drops links to cards that were not kept', () => {
    const { content, section } = board();
    const { blueprint } = boardTemplateSnapshot({ content, title: '' }, [section]);
    expect(blueprint.notes.map((note) => note.title)).toEqual(['Shipped on time']);
    expect(blueprint.links).toEqual([]);
  });

  it('leaves uploads and private cards behind and says so', () => {
    const { doc } = board();
    add(doc, { kind: 'image', title: 'Whiteboard photo', media: PICTURE });
    const secret = add(doc, { title: 'My private note' });
    const read = readIdeaBoard(doc);
    const content: IdeaBoardSnapshot = {
      ...read,
      notes: read.notes.map((note) =>
        note.id === secret ? { ...note, visibility: 'private' as const } : note,
      ),
    };
    const { blueprint, leftOut } = boardTemplateSnapshot({ content, title: '' }, ['loose']);
    expect(leftOut).toEqual(['1 private card', '1 uploaded picture']);
    expect(JSON.stringify(blueprint)).not.toContain('data:image');
    expect(JSON.stringify(blueprint)).not.toContain('My private note');
    expect(blueprint.notes.some((note) => note.title === 'Whiteboard photo')).toBe(true);
  });

  it('keeps interviewer panels, which hold no words, and hides them from a candidate', () => {
    const { doc } = board();
    add(doc, { kind: 'interview', title: 'Notes', meta: { panel: 'notes' } });
    const read = readIdeaBoard(doc);
    const content = {
      ...read,
      notes: read.notes.map((note) =>
        note.kind === 'interview' ? { ...note, visibility: 'host' as const } : note,
      ),
    };
    const { blueprint } = boardTemplateSnapshot({ content, title: '' }, ['loose']);
    const kinds = (interviewTools: boolean) =>
      readBoardTemplate(blueprint, { interviewTools })!.notes.map((note) => note.kind);
    expect(kinds(true)).toContain('interview');
    expect(kinds(false)).not.toContain('interview');
  });

  it('says how far over the limit a large board is', () => {
    const { doc } = board();
    for (let index = 0; index < 20; index++)
      add(doc, { title: `Card ${index}`, body: 'long '.repeat(400) });
    const content = readIdeaBoard(doc);
    expect(() => boardTemplateSnapshot({ content, title: '' }, ['loose'])).toThrow(
      /^This is \d+(\.\d)? times what a template holds\. Keep fewer sections/,
    );
  });
});

describe('boardTemplateRefusal', () => {
  it('explains an empty and an all-private board', () => {
    const empty = readIdeaBoard(new Y.Doc());
    expect(boardTemplateRefusal({ content: empty, title: '' })).toMatch(/nothing here to save/);
    const { content } = board();
    const hidden = {
      ...content,
      notes: content.notes.map((note) => ({ ...note, visibility: 'private' as const })),
      sections: content.sections.map((item) => ({ ...item, visibility: 'private' as const })),
    };
    expect(boardTemplateRefusal({ content: hidden, title: '' })).toMatch(/private/);
    expect(boardTemplateRefusal({ content, title: '' })).toBeNull();
  });
});

describe('readBoardTemplate', () => {
  it('refuses what is not a board', () => {
    for (const payload of [null, 'text', {}, { sections: [], notes: [] }, { notes: 'x' }])
      expect(readBoardTemplate(payload, { interviewTools: true })).toBeNull();
  });

  it('reads a copy of every built-in template back unchanged', () => {
    for (const { sections, notes, links } of BOARD_PRESETS) {
      const copy = JSON.parse(JSON.stringify({ sections, notes, links })) as object;
      const back = readBoardTemplate(copy, { interviewTools: true })!;
      expect(back.notes.map((note) => [note.title, note.x, note.y, note.body])).toEqual(
        notes.map((note) => [note.title, note.x, note.y, note.body || undefined]),
      );
      expect(back.sections).toHaveLength(sections.length);
      expect(back.links).toHaveLength(links.length);
    }
  });
});
