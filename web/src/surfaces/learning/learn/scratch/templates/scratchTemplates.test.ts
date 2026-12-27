import { describe, expect, it } from 'vitest';
import {
  resolveTemplateValues,
  templateProblems,
  templateVariables,
} from '@linearbits/shared/templates';
import { decodeSystemElements } from '@/surfaces/career/interview/board/ideaSystemModel';
import {
  blocksFromMarkdown,
  blocksJsonFromMarkdown,
  plainTextFromNoteBlocks,
} from '@/store/persistence/scratchNoteBlocks';
import { SCRATCH_TEMPLATES } from '@/store/persistence/scratchTemplates';
import { SCRATCH_LIBRARY, SCRATCH_TEMPLATE_CATEGORIES } from './scratchLibrary';
import {
  fillableScratchTemplate,
  keepScratchParts,
  scratchBoard,
  scratchPadFromTemplate,
  scratchTemplateFields,
  scratchTemplatePayload,
  scratchTemplateProblem,
  scratchTemplateVariables,
  type ScratchPadSource,
  type ScratchPadTemplate,
} from './scratchTemplateModel';

const NOW = new Date(2026, 11, 26, 9);
/** A blank can be plural: "bloom filters works" reads wrong, and so does "what does {{topic}} do". */
const VERB_AFTER_BLANK =
  /\}\}(<\/[a-z]+>)? (is|was|has|does|works|needs|keeps|takes|makes|gives|leaves|stops|behaves|exists|comes|costs|asks|charges|gets|shows|solves|pays)\b|\b(does|was) \{\{/;
const ofType = (type: string) => SCRATCH_LIBRARY.filter((item) => item.payload.type === type);

function fill(template: ScratchPadTemplate, answers: Readonly<Record<string, string>> = {}) {
  const variables = templateVariables(fillableScratchTemplate(template));
  const typed = Object.fromEntries(
    variables.flatMap((item) =>
      item.defaultValue || item.optional ? [] : [[item.key, `my ${item.key}`]],
    ),
  );
  const resolved = resolveTemplateValues({ variables, typed: { ...typed, ...answers }, now: NOW });
  const values = Object.fromEntries(
    Object.entries(resolved).map(([key, item]) => [key, item.value]),
  );
  return scratchPadFromTemplate(template, values);
}

const pad = (source: Partial<ScratchPadSource>): ScratchPadSource => ({
  title: 'My pad',
  type: 'code',
  codeLang: 'python',
  tags: ['graphs'],
  content: 'print(1)',
  ...source,
});

const asTemplate = (source: ScratchPadSource): ScratchPadTemplate => {
  const payload = keepScratchParts(
    scratchTemplatePayload(source),
    new Set(['content', 'title', 'tags']),
    'Mine',
  );
  return { id: 'mine', title: 'Mine', payload, variables: scratchTemplateVariables(payload) };
};

describe('scratch library', () => {
  it('has unique ids, a group for each pad, and still holds the six starters', () => {
    const ids = SCRATCH_LIBRARY.map((item) => item.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(SCRATCH_LIBRARY.map((item) => item.category))).toEqual(
      new Set(SCRATCH_TEMPLATE_CATEGORIES.map((item) => item.id)),
    );
    expect(ids).toEqual(expect.arrayContaining(SCRATCH_TEMPLATES.map((item) => item.id)));
  });

  it.each(ofType('markdown').map((item) => [item.id, item] as const))(
    'note %s fills in and uses only marks a note can show',
    (_id, template) => {
      expect(templateProblems(fillableScratchTemplate(template).payload)).toEqual([]);
      expect(
        templateVariables(fillableScratchTemplate(template))
          .map((item) => item.key)
          .sort(),
      ).toEqual((template.variables ?? []).map((item) => item.key).sort());
      expect(template.payload.content).not.toMatch(VERB_AFTER_BLANK);
      const { title, content } = fill(template);
      expect(title).not.toMatch(/\[\[|\{\{/);
      expect(content).not.toMatch(/\[\[|\{\{/);
      for (const block of blocksFromMarkdown(content)) {
        if (block.type === 'code') continue;
        expect(block.content, template.id).not.toMatch(
          /\*\*|`|^\||^#|^\[[ x]\]|^-|\p{Extended_Pictographic}/u,
        );
      }
    },
  );

  it.each(ofType('whiteboard').map((item) => [item.id, item] as const))(
    'board %s is one the whiteboard accepts whole',
    (id, template) => {
      if (id === 'system-design') {
        expect(template.payload.content).toBe('');
        return;
      }
      const board = scratchBoard(template.payload)!;
      const shapes = board.sysElements ?? [];
      expect(decodeSystemElements(JSON.stringify(shapes))).toEqual(shapes);
      expect(new Set(shapes.map((item) => item.id)).size).toBe(shapes.length);
      for (const item of shapes) {
        expect(item.x + item.width, item.id).toBeLessThanOrEqual(1000);
        expect(item.y + item.height, item.id).toBeLessThanOrEqual(640);
        // About 6.8 units a letter, and a label that is wider runs out of its shape.
        expect(item.label.length * 6.8, item.label).toBeLessThanOrEqual(item.width);
      }
      for (const stroke of board.strokes ?? []) {
        expect(stroke).toMatch(/^#[0-9a-f]{6}\|2\.5\|-?\d+,-?\d+( -?\d+,-?\d+)+$/);
      }
    },
  );

  it('changes a note with the answers', () => {
    const review = SCRATCH_LIBRARY.find((item) => item.id === 'code-review-list')!;
    expect(fill(review, { area: 'screen' }).content).toMatch(/fits on a phone/);
    expect(fill(review, { area: 'data' }).content).toMatch(/Old rows still load/);
    expect(fill(review, { area: 'data' }).content).not.toMatch(/fits on a phone/);
  });
});

describe('a pad saved as a template', () => {
  it('copies code exactly, even when it looks like a gap to fill', () => {
    const content = 'row = rows[[0]]\nstyle = {{color}}\n';
    const template = asTemplate(pad({ content }));
    expect(template.variables).toEqual([]);
    expect(scratchPadFromTemplate(template)).toEqual({
      title: 'My pad',
      type: 'code',
      codeLang: 'python',
      tags: ['graphs'],
      content,
    });
  });

  it('keeps the blocks of a note, gives them new ids, and fills the gaps in it safely', () => {
    const content = blocksJsonFromMarkdown(
      '# About {{topic}}\n- [ ] Read {{topic}}\n```python\nx = {{raw}}\n```',
    );
    const template = asTemplate(pad({ type: 'markdown', content }));
    expect(template.variables?.map((item) => item.key)).toEqual(['topic']);
    const made = scratchPadFromTemplate(template, { topic: 'a < b' });
    expect(plainTextFromNoteBlocks(made.content)).toBe('About a < b\n[ ] Read a < b\nx = {{raw}}');
    const blocks = JSON.parse(made.content) as { id: string; content: string }[];
    expect(blocks[0]?.content).toBe('About a &lt; b');
    const before = new Set((JSON.parse(content) as { id: string }[]).map((item) => item.id));
    expect(blocks.some((item) => before.has(item.id))).toBe(false);
  });

  it('keeps double brackets in a code span of a note, and still fills a blank there', () => {
    const text = 'Read <code>rows[[0]]</code> and <code>x = {{input}}</code>';
    const content = JSON.stringify([{ id: 'a', type: 'paragraph', content: text, props: {} }]);
    const template = asTemplate(pad({ type: 'markdown', content }));
    expect(template.variables?.map((item) => item.key)).toEqual(['input']);
    const made = scratchPadFromTemplate(template, { input: '7' });
    expect((JSON.parse(made.content) as { content: string }[])[0]?.content).toBe(
      'Read <code>rows[[0]]</code> and <code>x = 7</code>',
    );
  });

  it('copies a drawing whole and says what is in it', () => {
    const source = SCRATCH_LIBRARY.find((item) => item.id === 'state-map')!.payload.content!;
    const template = asTemplate(pad({ type: 'whiteboard', content: source, tags: [] }));
    expect(scratchPadFromTemplate(template).content).toBe(source);
    expect(scratchTemplateFields(template.payload).map((item) => [item.key, item.display])).toEqual(
      [
        ['content', '8 shapes, 8 lines'],
        ['title', 'My pad'],
      ],
    );
  });

  it('says why an empty or very large pad cannot be saved', () => {
    expect(scratchTemplateProblem(pad({}))).toBeNull();
    expect(scratchTemplateProblem(pad({ content: '  ' }))).toMatch(/is empty/);
    expect(scratchTemplateProblem(pad({ type: 'whiteboard', content: '{"elements":[]}' }))).toMatch(
      /is empty/,
    );
    expect(
      scratchTemplateProblem(pad({ type: 'markdown', content: blocksJsonFromMarkdown('') })),
    ).toMatch(/is empty/);
    expect(scratchTemplateProblem(pad({ content: 'x'.repeat(46_000) }))).toBe(
      'This code is 2.1 times the size a template can hold. Remove some of it, or duplicate the pad instead.',
    );
  });
});
