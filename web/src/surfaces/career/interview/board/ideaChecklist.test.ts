import { describe, expect, it } from 'vitest';
import { draftRawFromPlainText, draftRawPlainText } from '@linearbits/draft-editor/raw';
import {
  checklistBlocksFromNote,
  checklistOf,
  checklistProgress,
  checklistRichFromNote,
  toggleChecklistBlocks,
  toggleChecklistLines,
  toggleChecklistRich,
} from './ideaChecklist';

const rich = JSON.stringify([
  { id: 'p', type: 'paragraph', content: 'Plan', props: {} },
  { id: 'a', type: 'check-list', content: 'Clarify &amp; scope', props: { checked: true } },
  { id: 'b', type: 'check-list', content: '<b>Brute</b> force', props: {} },
]);

describe('idea checklists', () => {
  it('reads check-list blocks and their progress', () => {
    const list = checklistOf({ blocksJson: rich, body: '' });
    expect(list.source).toBe('blocks');
    expect(list.items).toEqual([
      { id: 'a', text: 'Clarify & scope', checked: true },
      { id: 'b', text: 'Brute force', checked: false },
    ]);
    expect(checklistProgress(list.items)).toEqual({ done: 1, total: 2, ratio: 0.5 });
  });

  it('falls back to markdown task lines in a plain body', () => {
    const list = checklistOf({
      blocksJson: '[]',
      body: 'Notes\n- [x] Ship\n- [ ] Test\n* [X] Demo',
    });
    expect(list.source).toBe('plain');
    expect(list.items.map((item) => [item.text, item.checked])).toEqual([
      ['Ship', true],
      ['Test', false],
      ['Demo', true],
    ]);
  });

  it('toggles one item or all of them', () => {
    const flipped = checklistOf({ blocksJson: toggleChecklistBlocks(rich, 'b'), body: '' });
    expect(flipped.items.every((item) => item.checked)).toBe(true);
    const cleared = checklistOf({ blocksJson: toggleChecklistBlocks(rich, null, false), body: '' });
    expect(cleared.items.some((item) => item.checked)).toBe(false);
    expect(toggleChecklistLines('- [ ] A\n- [x] B', 'line-0')).toBe('- [x] A\n- [x] B');
    expect(toggleChecklistLines('- [ ] A\n- [x] B', null, false)).toBe('- [ ] A\n- [ ] B');
  });

  it('turns body lines into unchecked check-list blocks', () => {
    const json = checklistBlocksFromNote({
      blocksJson: '[]',
      body: '1. Read the prompt\n- Ask about <limits>\n\n',
    });
    const list = checklistOf({ blocksJson: json, body: '' });
    expect(list.items.map((item) => [item.text, item.checked])).toEqual([
      ['Read the prompt', false],
      ['Ask about <limits>', false],
    ]);
  });

  it('reads and toggles task lines typed into block paragraphs', () => {
    const json = JSON.stringify([
      { id: 'h', type: 'heading', content: 'Plan', props: {} },
      { id: 'p1', type: 'paragraph', content: '- [ ] Clarify', props: {} },
    ]);
    const list = checklistOf({ blocksJson: json, body: '' });
    expect(list).toEqual({
      source: 'blocks',
      items: [{ id: 'p1', text: 'Clarify', checked: false }],
    });
    const toggled = checklistOf({ blocksJson: toggleChecklistBlocks(json, 'p1'), body: '' });
    expect(toggled.items[0]!.checked).toBe(true);
  });

  it('keeps headings and lines past 40 when making a checklist', () => {
    const body = Array.from({ length: 45 }, (_, index) => `Step ${index + 1}`).join('\n');
    const parsed = JSON.parse(checklistBlocksFromNote({ blocksJson: '[]', body })) as {
      type: string;
    }[];
    expect(parsed).toHaveLength(45);
    expect(parsed.filter((block) => block.type === 'check-list')).toHaveLength(40);
    const rich = JSON.stringify([
      { id: 'h', type: 'heading', content: 'Plan', props: {} },
      { id: 'p', type: 'paragraph', content: 'Do it', props: {} },
    ]);
    const kept = JSON.parse(checklistBlocksFromNote({ blocksJson: rich, body: '' })) as {
      type: string;
    }[];
    expect(kept.map((block) => block.type)).toEqual(['heading', 'check-list']);
  });

  describe('Draft documents', () => {
    const draft = JSON.stringify({
      blocks: [
        {
          key: 'h',
          type: 'header-one',
          text: 'Plan',
          depth: 0,
          inlineStyleRanges: [],
          entityRanges: [],
        },
        {
          key: 'a',
          type: 'unstyled',
          text: '- [x] Clarify',
          depth: 0,
          inlineStyleRanges: [],
          entityRanges: [],
        },
        {
          key: 'b',
          type: 'unstyled',
          text: '[ ] Brute force',
          depth: 0,
          inlineStyleRanges: [],
          entityRanges: [],
        },
        {
          key: 'c',
          type: 'unstyled',
          text: 'Notes',
          depth: 0,
          inlineStyleRanges: [],
          entityRanges: [],
        },
      ],
      entityMap: {},
    });

    it('reads `- [ ]` and bare `[ ]` lines with block keys as ids, before any blocks', () => {
      const list = checklistOf({
        rich: draft,
        blocksJson: '[{"id":"x","type":"check-list"}]',
        body: '',
      });
      expect(list).toEqual({
        source: 'draft',
        items: [
          { id: 'a', text: 'Clarify', checked: true },
          { id: 'b', text: 'Brute force', checked: false },
        ],
      });
    });

    it('flips one marker or all of them inside the block text', () => {
      const one = checklistOf({ rich: toggleChecklistRich(draft, 'b'), blocksJson: '', body: '' });
      expect(one.items.map((item) => item.checked)).toEqual([true, true]);
      expect(draftRawPlainText(toggleChecklistRich(draft, 'b'))).toContain('[x] Brute force');
      const none = checklistOf({
        rich: toggleChecklistRich(draft, null, false),
        blocksJson: '',
        body: '',
      });
      expect(none.items.map((item) => item.checked)).toEqual([false, false]);
      expect(toggleChecklistRich('nope', 'a')).toBe('nope');
    });

    it('turns a Draft note into `- [ ]` lines, keeping headings and existing items', () => {
      const made = checklistRichFromNote({ rich: draft, blocksJson: '', body: '' });
      expect(draftRawPlainText(made)).toBe('Plan\n- [x] Clarify\n[ ] Brute force\n- [ ] Notes');
      const styled = JSON.stringify({
        blocks: [
          {
            key: 's',
            type: 'unordered-list-item',
            text: '1. Ship it',
            depth: 1,
            inlineStyleRanges: [{ offset: 3, length: 4, style: 'BOLD' }],
            entityRanges: [],
          },
        ],
        entityMap: {},
      });
      const parsed = JSON.parse(
        checklistRichFromNote({ rich: styled, blocksJson: '', body: '' }),
      ) as {
        blocks: {
          type: string;
          text: string;
          inlineStyleRanges: { offset: number; length: number }[];
        }[];
      };
      expect(parsed.blocks[0]).toMatchObject({
        type: 'unstyled',
        text: '- [ ] Ship it',
        inlineStyleRanges: [{ offset: 6, length: 4 }],
      });
    });

    it('builds the checklist from the plain body when the note has no Draft text', () => {
      const made = checklistRichFromNote({ rich: '', blocksJson: '[]', body: '- Read\n\n2) Ask' });
      expect(draftRawPlainText(made)).toBe('- [ ] Read\n- [ ] Ask');
      expect(draftRawPlainText(checklistRichFromNote({ rich: '', blocksJson: '', body: '' }))).toBe(
        '- [ ] First step',
      );
      expect(
        checklistOf({ rich: draftRawFromPlainText('x'), blocksJson: '', body: '' }).items,
      ).toEqual([]);
    });
  });
});
