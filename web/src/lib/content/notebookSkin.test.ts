import { describe, expect, it } from 'vitest';
import { staticCatalog } from '@/content/staticCatalog';
import { buildCatalogWithMath, packLessons } from '@/plugins/authoringCatalog.testSupport';
import { NOTEBOOK_LESSON_AUTHORING_CONTENT } from '@/surfaces/learning/learn/studio/notebook/notebookLessonAuthoringContent.testSupport';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';
import { NOTEBOOK_SKIN_LESSON_IDS } from '@/surfaces/learning/learn/studio/notebook/notebookSkinLessonIds';
import { NOTEBOOK_LESSON_CONTENT } from '@/surfaces/learning/learn/studio/notebook/notebookLessonContent';

const authoringCatalog = buildCatalogWithMath({ keepAliasedItems: true });

describe('notebookSkin', () => {
  it('puts every lesson in the notebook book (the lesson book standard)', () => {
    expect(isNotebookSkinLesson('go-tiny-program-shape-output')).toBe(true);
    expect(isNotebookSkinLesson('go-tiny-variables-zero-values')).toBe(true);
    expect(isNotebookSkinLesson('java-micro-program-shape-output')).toBe(true);
    expect(isNotebookSkinLesson('java-micro-io-exceptions-tests')).toBe(true);
    expect(isNotebookSkinLesson('python-micro-complete-script-output')).toBe(true);
    expect(isNotebookSkinLesson('python-micro-io-exceptions-assertions')).toBe(true);
    expect(isNotebookSkinLesson('arrays-two-pointer-sorted')).toBe(true);
    expect(isNotebookSkinLesson('ext-math-limits-intuition')).toBe(true);
    expect(isNotebookSkinLesson('')).toBe(false);
  });

  it('gates exactly the real java and python micro-coding lessons', () => {
    const gatedMicroIds = [...NOTEBOOK_SKIN_LESSON_IDS]
      .filter((id) => id.startsWith('java-micro-') || id.startsWith('python-micro-'))
      .sort();
    const specIds = packLessons
      .filter((spec) => spec.id.startsWith('java-micro-') || spec.id.startsWith('python-micro-'))
      .map((spec) => spec.id)
      .sort();
    expect(gatedMicroIds).toEqual(specIds);
  });

  it('has authored notebook content for every gated lesson', () => {
    for (const id of NOTEBOOK_SKIN_LESSON_IDS) {
      expect(authoringCatalog.getItem(id), `missing authored lesson ${id}`).toBeDefined();
      const content = NOTEBOOK_LESSON_AUTHORING_CONTENT[id];
      expect(content, `missing notebook content for ${id}`).toBeTruthy();
      expect(content?.definition?.keyword).toBeTruthy();
      expect(content?.quiz?.questions.length).toBeGreaterThan(0);
    }
  });

  it('has no orphaned authoring entries outside the gate', () => {
    for (const id of Object.keys(NOTEBOOK_LESSON_AUTHORING_CONTENT)) {
      expect(NOTEBOOK_SKIN_LESSON_IDS.has(id), `registry entry ${id} is not gated`).toBe(true);
    }
  });

  it('keeps every authoring entry within the notebook content invariants', () => {
    for (const [id, content] of Object.entries(NOTEBOOK_LESSON_AUTHORING_CONTENT)) {
      const at = (part: string) => `${id} ${part}`;

      expect(content.definition?.keyword.trim(), at('definition.keyword')).toBeTruthy();
      expect(content.definition?.examples.length, at('definition.examples')).toBeGreaterThan(0);
      expect(content.definition?.examples.length, at('definition.examples')).toBeLessThanOrEqual(4);

      expect(content.anatomy?.title.trim(), at('anatomy.title')).toBeTruthy();
      expect(content.anatomy?.caption.trim(), at('anatomy.caption')).toBeTruthy();
      const lines = content.anatomy?.lines ?? [];
      expect(lines.length, at('anatomy.lines')).toBeGreaterThan(0);
      expect(lines.length, at('anatomy.lines')).toBeLessThanOrEqual(8);
      expect(lines.filter((line) => line.note).length, at('anatomy notes')).toBeGreaterThanOrEqual(
        2,
      );

      const questions = content.quiz?.questions ?? [];
      expect(questions.length, at('quiz.questions')).toBe(3);
      for (const question of questions) {
        expect(question.choices.length, at(`quiz "${question.prompt}"`)).toBe(4);
        expect(question.answerIndex, at(`quiz "${question.prompt}"`)).toBeGreaterThanOrEqual(0);
        expect(question.answerIndex, at(`quiz "${question.prompt}"`)).toBeLessThan(
          question.choices.length,
        );
        expect(question.explanation.trim(), at(`quiz "${question.prompt}"`)).toBeTruthy();
      }
      const answerSpread = new Set(questions.map((question) => question.answerIndex));
      expect(answerSpread.size, at('quiz answer positions all identical')).toBeGreaterThan(1);

      const panels = content.comic?.panels ?? [];
      expect(content.comic?.title.trim(), at('comic.title')).toBeTruthy();
      expect(panels.length, at('comic.panels')).toBe(2);
      expect(panels[0]?.speaker, at('comic panel order')).toBe('a');
      expect(panels[1]?.speaker, at('comic panel order')).toBe('b');
      expect(panels[0]?.bubble.trim(), at('distinct comic dialogue')).not.toBe(
        panels[1]?.bubble.trim(),
      );
      for (const panel of panels) {
        expect(panel.bubble.trim(), at('comic bubble')).toBeTruthy();
        expect(panel.code.trim(), at('comic code')).toBeTruthy();
        expect(panel.output.trim(), at('comic output')).toBeTruthy();
      }

      if (content.nestedCircles) {
        expect(content.nestedCircles.chain.length, at('nestedCircles.chain')).toBe(2);
        expect(content.nestedCircles.outer.trim(), at('nestedCircles.outer')).toBeTruthy();
        expect(content.nestedCircles.aside.trim(), at('nestedCircles.aside')).toBeTruthy();
      }
      if (content.verbFlow) {
        expect(content.verbFlow.verbs.length, at('verbFlow.verbs')).toBe(3);
        expect(content.verbFlow.output.trim(), at('verbFlow.output')).toBeTruthy();
      }
    }
  });

  it('keeps paid notebook lessons and dressing out of the public runtime', () => {
    expect(Object.keys(NOTEBOOK_LESSON_CONTENT)).toEqual([]);
    expect(staticCatalog.items.filter((item) => NOTEBOOK_SKIN_LESSON_IDS.has(item.id))).toEqual([]);
  });
});
