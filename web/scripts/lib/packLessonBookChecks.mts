// The lesson book standard for course-pack lessons, checked when the private
// pack catalog is built. Every lesson opens as a two-page notebook book: its
// text page needs a `prose` block and its code page a `code` block. The
// optional `book` extras must fit the same doodle layout rules as a problem's
// doodle explainer, so they render the way they type-check.
import { getDojoGame } from '@/content/dojo/dojoRegistry';
// The full corpus (the static catalog only snapshots the free items).
import { learnerCatalog } from '@/plugins/authoringCatalog.testSupport';
import {
  check,
  maxLen,
  stepProblems,
} from '@/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpecRules';
import type { SpecStep } from '@/surfaces/learning/learn/studio/notebook/scribble/spec/scribbleSpec';
import type { PackLesson } from '@linearbits/sdk/plugin';

const FRAMED = new Set(['array', 'grid', 'graph', 'plot']);
const MOODS = new Set(['happy', 'smug', 'worried']);
const blank = (text: string | undefined) => !text?.trim();

/** The client drops a step with blank text, so the gate refuses one. */
function stepTextProblems(problems: string[], where: string, step: SpecStep) {
  check(
    problems,
    !blank(step.id) && !blank(step.label) && !blank(step.title) && !blank(step.tone),
    `${where}: needs an id, label, title and tone`,
  );
  check(
    problems,
    step.body.length > 0 && step.body.every((paragraph) => !blank(paragraph)),
    `${where}: needs non-blank body paragraphs`,
  );
}

function quizProblems(problems: string[], quiz: NonNullable<PackLesson['book']>['quiz']) {
  if (!quiz) return;
  check(problems, quiz.length >= 3 && quiz.length <= 6, `quiz: ${quiz.length} questions (3–6)`);
  quiz.forEach((question, index) => {
    const at = `quiz question ${index + 1}`;
    check(problems, Boolean(question.prompt?.trim()), `${at}: needs a prompt`);
    check(
      problems,
      question.choices.length >= 2 &&
        question.choices.length <= 4 &&
        question.choices.every((choice) => choice.trim().length > 0),
      `${at}: needs 2–4 non-empty choices`,
    );
    check(
      problems,
      Number.isInteger(question.answerIndex) &&
        question.answerIndex >= 0 &&
        question.answerIndex < question.choices.length,
      `${at}: answerIndex ${question.answerIndex} is not a choice`,
    );
    check(problems, Boolean(question.explanation?.trim()), `${at}: needs an explanation`);
  });
  check(
    problems,
    new Set(quiz.map((question) => question.answerIndex)).size > 1,
    'quiz: every answer sits in the same position',
  );
}

/** Problems with one pack lesson's book; `itemIds` holds every id a `similar` may name. */
export function lessonBookProblems(lesson: PackLesson, itemIds: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  const blocks = lesson.blocks;
  check(
    problems,
    blocks.some((block) => block.kind === 'prose'),
    'needs a prose block for its text page',
  );
  // A prose or callout block renders as one paragraph: list markers would show
  // as literal text and blank lines collapse, so those belong in their own blocks.
  blocks.forEach((block, index) => {
    if (block.kind !== 'prose' && block.kind !== 'callout') return;
    check(
      problems,
      !/^\s*(?:[*-]|\d+\.)\s/m.test(block.text),
      `block ${index + 1}: move its bullet lines into a list block`,
    );
    check(
      problems,
      !/\n\s*\n/.test(block.text),
      `block ${index + 1}: split its paragraphs into separate prose blocks`,
    );
  });
  const codes = blocks.flatMap((block) => (block.kind === 'code' ? [block.code] : []));
  check(problems, codes.length > 0, 'needs a code block for its code page');

  const book = lesson.book;
  if (!book) return problems;

  if (book.definition) {
    check(problems, Boolean(book.definition.keyword.trim()), 'definition: needs a keyword');
    maxLen(problems, 'definition keyword', book.definition.keyword, 40);
    check(
      problems,
      book.definition.examples.length >= 1 && book.definition.examples.length <= 4,
      `definition: ${book.definition.examples.length} examples (1–4)`,
    );
    book.definition.examples.forEach((example) => {
      check(problems, !blank(example), 'definition: an example is blank');
      maxLen(problems, 'definition example', example, 50);
    });
  }

  if (book.anatomy) {
    check(problems, !blank(book.anatomy.title), 'anatomy: needs a title');
    check(problems, !blank(book.anatomy.caption), 'anatomy: needs a caption');
    check(
      problems,
      Array.isArray(book.anatomy.lines) &&
        book.anatomy.lines.length > 0 &&
        book.anatomy.lines.every((line) => !blank(line.code)),
      'anatomy: needs at least one non-blank code line',
    );
  }

  if (book.nestedCircles) {
    check(
      problems,
      !blank(book.nestedCircles.title) &&
        !blank(book.nestedCircles.outer) &&
        !blank(book.nestedCircles.aside) &&
        !blank(book.nestedCircles.caption) &&
        Array.isArray(book.nestedCircles.chain) &&
        book.nestedCircles.chain.length > 0 &&
        book.nestedCircles.chain.every((entry) => !blank(entry)),
      'nestedCircles: needs title, outer, chain, aside and caption',
    );
  }

  if (book.verbFlow) {
    check(
      problems,
      !blank(book.verbFlow.title) &&
        !blank(book.verbFlow.format) &&
        !blank(book.verbFlow.output) &&
        !blank(book.verbFlow.caption) &&
        Array.isArray(book.verbFlow.verbs) &&
        book.verbFlow.verbs.length > 0 &&
        book.verbFlow.verbs.every(
          (entry) => !blank(entry.verb) && !blank(entry.value) && !blank(entry.render),
        ),
      'verbFlow: needs title, format, verbs, output and caption',
    );
  }

  quizProblems(problems, book.quiz);

  if (book.comic) {
    check(
      problems,
      blocks.some((block) => block.kind === 'callout' && block.tone === 'warn'),
      'comic: the lesson has no warn callout to draw it over',
    );
    check(problems, Boolean(book.comic.title.trim()), 'comic: needs a title');
    check(problems, book.comic.panels.length === 2, 'comic: needs exactly two panels');
    book.comic.panels.forEach((panel, index) => {
      const at = `comic panel ${index + 1}`;
      check(problems, panel.speaker === (index === 0 ? 'a' : 'b'), `${at}: speaker order is a, b`);
      check(problems, MOODS.has(panel.mood), `${at}: mood ${panel.mood}`);
      check(
        problems,
        [panel.code, panel.output, panel.bubble].every((text) => text.trim().length > 0),
        `${at}: needs code, output and a bubble`,
      );
    });
  }

  if (book.animation) {
    const step = book.animation as SpecStep;
    check(
      problems,
      FRAMED.has(step.scene.kind) &&
        'frames' in step.scene &&
        (step.scene.frames as unknown[]).length >= 2,
      'animation: needs an array, grid, graph or plot scene with 2+ frames',
    );
    stepTextProblems(problems, 'animation', step);
    stepProblems(problems, step, 0, null);
  }

  if (book.doodles) {
    const steps = book.doodles.steps as SpecStep[];
    check(problems, !blank(book.doodles.title), 'doodles: needs a title');
    maxLen(problems, 'doodles title', book.doodles.title, 40);
    steps.forEach((step, index) => stepTextProblems(problems, `doodles step ${index + 1}`, step));
    maxLen(problems, 'doodles kicker', book.doodles.kicker, 80);
    check(
      problems,
      steps.length >= 5 && steps.length <= 12,
      `doodles: ${steps.length} steps (5–12)`,
    );
    check(
      problems,
      new Set(steps.map((step) => step.id)).size === steps.length,
      'doodles: duplicate step ids',
    );
    const codeSteps = steps.filter((step) => step.scene.kind === 'code').length;
    check(problems, codeSteps === 1, `doodles: ${codeSteps} code steps (exactly 1)`);
    check(
      problems,
      steps.at(-1)?.scene.kind === 'code',
      'doodles: the last step must be the code step',
    );
    const last = steps.at(-1)?.scene;
    const shown = last?.kind === 'code' ? last.code.trimEnd() : '';
    const match = codes.find((code) => code.trimEnd() === shown) ?? codes[0] ?? '';
    steps.forEach((step, index) =>
      stepProblems(
        problems,
        step,
        index,
        step.scene.kind === 'code'
          ? { text: match, source: "one of the lesson's code blocks" }
          : null,
      ),
    );
  }

  if (book.game !== undefined) {
    check(problems, Boolean(getDojoGame(book.game)), `game: "${book.game}" is not a Dojo game`);
  }

  if (book.similar) {
    check(
      problems,
      book.similar.length >= 1 && book.similar.length <= 6,
      `similar: ${book.similar.length} ids (1–6)`,
    );
    check(
      problems,
      new Set(book.similar).size === book.similar.length,
      'similar: lists an id twice',
    );
    for (const id of book.similar) {
      check(problems, id !== lesson.id, 'similar: lists the lesson itself');
      check(
        problems,
        itemIds.has(id) || Boolean(learnerCatalog.getItem(id)),
        `similar: "${id}" is not an item in this pack or the catalog`,
      );
    }
  }
  return problems;
}

/** Throws with every lesson-book problem in a pack's courses. */
export function checkPackLessonBooks(pack: {
  id: string;
  courses: readonly {
    topics: readonly {
      lessons?: readonly PackLesson[];
      problems: readonly { id: string }[];
      checkpoints?: readonly { id: string }[];
    }[];
  }[];
}): void {
  const topics = pack.courses.flatMap((course) => course.topics);
  const itemIds = new Set(
    topics.flatMap((topic) => [
      ...(topic.lessons ?? []).map((lesson) => lesson.id),
      ...topic.problems.map((problem) => problem.id),
      ...(topic.checkpoints ?? []).map((checkpoint) => checkpoint.id),
    ]),
  );
  const failures = topics.flatMap((topic) =>
    (topic.lessons ?? []).flatMap((lesson) =>
      lessonBookProblems(lesson, itemIds).map((problem) => `lesson ${lesson.id}: ${problem}`),
    ),
  );
  if (failures.length) {
    throw new Error(
      `Pack ${pack.id} does not meet the lesson book standard (docs/EXTENDING.md):\n  ${failures.join('\n  ')}`,
    );
  }
}
