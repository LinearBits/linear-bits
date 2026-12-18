import { buildReviewChapters } from './course-chapters.mjs';
import {
  formatAnkiTsv,
  formatCheatSheetMarkdown,
  formatGlossaryMarkdown,
  plainText,
  slug,
} from './course-study-formatters.mjs';

export { formatAnkiTsv, formatCheatSheetMarkdown, formatGlossaryMarkdown };

function resolvePackNavigation({ course, courseSource, presentation, icon = 'BookOpen' }) {
  const sourceCourse = courseSource?.course ?? {
    id: course.id,
    title: course.title,
    ...(course.summary ? { summary: course.summary } : {}),
    icon,
    topics: course.topics.map((topic) => ({
      id: topic.id,
      title: topic.title,
      ...(topic.summary ? { summary: topic.summary } : {}),
      items: (topic.lessons ?? []).map(({ id }) => ({ id, kind: 'reading' })),
    })),
  };
  const topics = sourceCourse.topics.filter((topic) =>
    topic.items.some((item) => item.kind === 'reading'),
  );
  const topicIds = new Set(topics.map((topic) => topic.id));
  for (const chapterId of Object.keys(presentation.chapters)) {
    if (!topicIds.has(chapterId)) throw new Error(`Unknown course chapter ${chapterId}`);
  }
  for (const stop of [presentation.accent.c1, presentation.accent.c2]) {
    if (!/^#[0-9a-f]{6}$/i.test(stop)) throw new Error(`Invalid course accent ${stop}`);
  }
  return {
    courseId: sourceCourse.id,
    title: sourceCourse.title,
    summary: presentation.summary,
    icon: sourceCourse.icon ?? icon,
    accent: presentation.accent,
    chapters: topics.map((topic) => {
      const meta = presentation.chapters[topic.id];
      return {
        id: topic.id,
        title: meta?.title ?? topic.title,
        summary: meta?.summary ?? topic.summary ?? '',
        description: meta?.description ?? '',
        icon: meta?.icon ?? 'BookOpen',
      };
    }),
  };
}

function normalizeQuizQuestion(raw, index, ownerId, topicId, topicTitle) {
  const choices = (raw.choices ?? []).map((choice, pos) => {
    const label = typeof choice === 'string' ? choice : (choice.label ?? '');
    const correct =
      typeof choice === 'object' && choice !== null && 'correct' in choice
        ? Boolean(choice.correct)
        : pos === raw.answerIndex;
    return { label, correct };
  });
  return {
    id: raw.id ?? `${ownerId}-q${index + 1}`,
    ownerId,
    topicId,
    topicTitle,
    prompt: raw.prompt ?? '',
    choices,
    explanation: raw.explain ?? raw.explanation ?? '',
  };
}

function collectLessonArtifacts(unit, acc) {
  const unitDefinitions = [];
  const unitRules = [];
  let minutesTotal = 0;

  for (const lesson of unit.lessons ?? []) {
    const minutes = Number.isFinite(lesson.estimatedMinutes) ? lesson.estimatedMinutes : 8;
    minutesTotal += minutes;
    const href = `items/${lesson.id}.html`;
    acc.orderedItems.push({
      id: lesson.id,
      title: lesson.title,
      kind: 'lesson',
      topicId: unit.id,
      topicTitle: unit.title,
      href,
      minutes,
      prereqs: lesson.prereqs ?? [],
    });

    const book = lesson.book ?? {};
    const notebook = lesson.notebookContent ?? {};
    const definition = book.definition ?? notebook.definition;
    const anatomy = book.anatomy ?? notebook.anatomy;
    const comic = book.comic ?? lesson.notebookComic ?? notebook.comic;
    const quizQuestions = book.quiz ?? notebook.quiz?.questions ?? [];
    const keyPoints = (lesson.blocks ?? [])
      .filter((b) => b.kind === 'keyPoints')
      .flatMap((b) => b.points ?? []);
    const labBlock = (lesson.blocks ?? []).find((b) => b.kind === 'code' && b.run);

    acc.searchIndex.push({
      id: lesson.id,
      kind: 'lesson',
      title: lesson.title,
      summary: plainText(lesson.summary || definition?.keyword || ''),
      keywords: [definition?.keyword ?? '', ...(lesson.tags ?? []), ...keyPoints.map(plainText)]
        .filter(Boolean)
        .join(' '),
      href,
      topicTitle: unit.title,
    });

    if (definition?.keyword) {
      const key = definition.keyword.trim().toLowerCase();
      const entry = {
        id: slug(definition.keyword),
        term: definition.keyword.trim(),
        summary: plainText(lesson.summary || anatomy?.caption || lesson.title),
        examples: [...(definition.examples ?? [])],
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        topicId: unit.id,
        topicTitle: unit.title,
        href,
      };
      if (!acc.glossaryMap.has(key)) acc.glossaryMap.set(key, entry);
      unitDefinitions.push(entry);

      acc.flashcards.push({
        id: `fc-def-${lesson.id}`,
        category: 'Definition',
        topicId: unit.id,
        topicTitle: unit.title,
        front: `Define "${definition.keyword}" in the context of ${unit.title} and give an example.`,
        back: `${plainText(lesson.summary || lesson.title)}\nExamples: ${(definition.examples ?? []).join(' · ')}`,
        hint: lesson.title,
        href,
      });
    }

    if (anatomy?.lines?.length) {
      const annotated = anatomy.lines.filter((line) => line.note);
      if (annotated.length > 0) {
        acc.flashcards.push({
          id: `fc-anat-${lesson.id}`,
          category: 'Code Anatomy',
          topicId: unit.id,
          topicTitle: unit.title,
          front: `What role does \`${annotated[0].code.trim()}\` play in "${lesson.title}"?`,
          back: `${plainText(annotated[0].note)}${anatomy.caption ? ` — ${plainText(anatomy.caption)}` : ''}`,
          hint: anatomy.title || unit.title,
          href,
        });
      }
    }

    if (comic?.panels?.length === 2) {
      const [bad, good] = comic.panels;
      acc.bugDrills.push({
        id: `bug-${lesson.id}`,
        title: comic.title || lesson.title,
        topicId: unit.id,
        topicTitle: unit.title,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        href,
        buggyBubble: plainText(bad.bubble),
        buggyCode: bad.code,
        buggyOutput: bad.output,
        fixedBubble: plainText(good.bubble),
        fixedCode: good.code,
        fixedOutput: good.output,
      });
      acc.flashcards.push({
        id: `fc-bug-${lesson.id}`,
        category: 'Mistake & Fix',
        topicId: unit.id,
        topicTitle: unit.title,
        front: `Spot the pitfall (${comic.title}):\n${bad.code}\nOutput: ${bad.output}`,
        back: `${plainText(good.bubble)}\nFix:\n${good.code}\nOutput: ${good.output}`,
        hint: plainText(bad.bubble),
        href,
      });
    }

    for (const point of keyPoints) {
      unitRules.push({ text: plainText(point), lessonTitle: lesson.title, href });
    }

    quizQuestions.forEach((q, idx) => {
      acc.examBank.push({
        ...normalizeQuizQuestion(q, idx, lesson.id, unit.id, unit.title),
        sourceKind: 'lesson-quiz',
        href,
      });
    });

    if (labBlock) {
      acc.labsCatalog.push({
        id: labBlock.id ?? `${lesson.id}-lab`,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        topicId: unit.id,
        topicTitle: unit.title,
        href,
        lang: labBlock.lang ?? 'text',
        caption: plainText(labBlock.caption ?? lesson.title),
        code: labBlock.code,
        stdin: labBlock.run.stdin ?? '',
        expectedStdout: labBlock.run.expectedStdout ?? '',
        challenge: plainText(labBlock.run.challenge ?? ''),
      });
    }
  }

  return { unitDefinitions, unitRules, minutesTotal };
}

function collectProblemArtifacts(unit, memoryCards, acc) {
  let minutesTotal = 0;
  for (const problem of unit.problems ?? []) {
    const minutes = Number.isFinite(problem.estimatedMinutes) ? problem.estimatedMinutes : 15;
    minutesTotal += minutes;
    const href = problem.ownedPage === false ? problem.externalHref : `items/${problem.id}.html`;
    acc.orderedItems.push({
      id: problem.id,
      title: problem.title,
      kind: 'problem',
      topicId: unit.id,
      topicTitle: unit.title,
      href,
      minutes,
      prereqs: problem.prereqs ?? [],
    });
    acc.searchIndex.push({
      id: problem.id,
      kind: 'problem',
      title: problem.title,
      summary: plainText(problem.summary || problem.gist || ''),
      keywords: `${problem.difficulty ?? ''} ${(problem.tags ?? []).join(' ')}`,
      href,
      topicTitle: unit.title,
    });

    const card = problem.memoryCard ?? memoryCards[problem.memoryCardId] ?? memoryCards[problem.id];
    if (card?.recognitionCue && card?.invariant) {
      acc.flashcards.push({
        id: `fc-mc-${problem.id}`,
        category: 'Pattern Recall',
        topicId: unit.id,
        topicTitle: unit.title,
        front: `${problem.title} — Recognition cue:\n${plainText(card.recognitionCue)}`,
        back: `Invariant: ${plainText(card.invariant)}\nMoves: ${(card.moves ?? []).map(plainText).join(' → ')}${card.pitfall ? `\nPitfall: ${plainText(card.pitfall)}` : ''}`,
        hint: card.anchor ? plainText(card.anchor) : unit.title,
        href,
      });
    }
  }
  return minutesTotal;
}

function collectCheckpointArtifacts(unit, acc) {
  let minutesTotal = 0;
  for (const checkpoint of unit.checkpoints ?? []) {
    const minutes = Number.isFinite(checkpoint.estimatedMinutes) ? checkpoint.estimatedMinutes : 10;
    minutesTotal += minutes;
    const href = `items/${checkpoint.id}.html`;
    acc.orderedItems.push({
      id: checkpoint.id,
      title: checkpoint.title,
      kind: 'checkpoint',
      topicId: unit.id,
      topicTitle: unit.title,
      href,
      minutes,
      prereqs: checkpoint.prereqs ?? [],
    });
    acc.searchIndex.push({
      id: checkpoint.id,
      kind: 'checkpoint',
      title: checkpoint.title,
      summary: plainText(
        checkpoint.summary || `${checkpoint.questions?.length ?? 0} graded questions`,
      ),
      href,
      topicTitle: unit.title,
    });
    (checkpoint.questions ?? []).forEach((q, idx) => {
      acc.examBank.push({
        ...normalizeQuizQuestion(q, idx, checkpoint.id, unit.id, unit.title),
        sourceKind: checkpoint.drawCount ? 'quest' : 'checkpoint',
        passPct: checkpoint.passPct ?? 100,
        href,
      });
    });
  }
  return minutesTotal;
}

function appendToolkitArtifacts(courseId, toolkit, acc) {
  if (!toolkit) return;
  for (const deck of toolkit.referenceDecks ?? []) {
    for (const card of deck.cards ?? []) {
      const key = card.title.trim().toLowerCase();
      if (!acc.glossaryMap.has(key)) {
        acc.glossaryMap.set(key, {
          id: slug(card.id || card.title),
          term: card.title,
          summary: card.rules?.[0] ?? deck.summary,
          examples: [card.signature, card.complexity].filter(Boolean),
          lessonId: card.itemId ?? '',
          lessonTitle: deck.title,
          topicId: deck.id,
          topicTitle: card.category || deck.title,
          href: card.itemId ? `items/${card.itemId}.html` : 'workbench.html#reference',
        });
      }
      acc.flashcards.push({
        id: `fc-ref-${card.id}`,
        category: 'Domain Reference',
        topicId: deck.id,
        topicTitle: card.category || deck.title,
        front: `${card.title}${card.signature ? ` (${card.signature})` : ''} — key invariant & complexity?`,
        back: `${(card.rules ?? []).join(' · ')}${card.complexity ? `\nComplexity: ${card.complexity}` : ''}${card.gotcha ? `\nGotcha: ${card.gotcha}` : ''}`,
        hint: card.category || deck.title,
        href: 'workbench.html#reference',
      });
    }
  }
  acc.searchIndex.push({
    id: `${courseId}-workbench`,
    kind: 'tool',
    title: `${toolkit.title} (Interactive Workbench)`,
    summary: toolkit.subtitle,
    keywords: [
      toolkit.decisionTree?.title,
      ...(toolkit.calculators ?? []).map((c) => c.title),
      ...(toolkit.comparisonMatrices ?? []).map((m) => m.title),
      ...(toolkit.idiomTranslators ?? []).map((t) => t.title),
      ...(toolkit.memoryInspectors ?? []).map((m) => m.title),
      ...(toolkit.refactorClinics ?? []).map((r) => r.title),
    ]
      .filter(Boolean)
      .join(' '),
    href: 'workbench.html',
    topicTitle: 'Workbench',
  });
}

function countToolkitTools(toolkit) {
  if (!toolkit) return 0;
  return (
    1 +
    (toolkit.calculators?.length ?? 0) +
    (toolkit.comparisonMatrices?.length ?? 0) +
    (toolkit.idiomTranslators?.length ?? 0) +
    (toolkit.memoryInspectors?.length ?? 0) +
    (toolkit.refactorClinics?.length ?? 0) +
    (toolkit.referenceDecks?.length ?? 0) +
    ((toolkit.realWorldScenarios?.length ?? 0) > 0 ? 1 : 0)
  );
}

export function compileNormalizedStudyData({
  courseId,
  courseTitle,
  courseSummary,
  units,
  memoryCards = {},
  toolkit = null,
}) {
  const acc = {
    flashcards: [],
    glossaryMap: new Map(),
    cheatSections: [],
    bugDrills: [],
    examBank: [],
    labsCatalog: [],
    roadmap: [],
    searchIndex: [],
    orderedItems: [],
  };

  for (const unit of units) {
    const unitLessons = unit.lessons ?? [];
    const unitProblems = unit.problems ?? [];
    const unitCheckpoints = unit.checkpoints ?? [];
    acc.searchIndex.push({
      id: unit.id,
      kind: 'topic',
      title: unit.title,
      summary: plainText(unit.summary || unit.description || ''),
      href: unit.href,
      topicTitle: unit.title,
    });

    const lessonResult = collectLessonArtifacts(unit, acc);
    const estimatedMinutes =
      lessonResult.minutesTotal +
      collectProblemArtifacts(unit, memoryCards, acc) +
      collectCheckpointArtifacts(unit, acc);

    if (lessonResult.unitDefinitions.length > 0 || lessonResult.unitRules.length > 0) {
      acc.cheatSections.push({
        topicId: unit.id,
        topicTitle: unit.title,
        topicHref: unit.href,
        summary: plainText(unit.summary || unit.description || ''),
        definitions: lessonResult.unitDefinitions,
        rules: lessonResult.unitRules.slice(0, 18),
      });
    }

    acc.roadmap.push({
      id: unit.id,
      title: unit.title,
      summary: plainText(unit.summary || unit.description || ''),
      href: unit.href,
      lessonCount: unitLessons.length,
      problemCount: unitProblems.length,
      checkpointCount: unitCheckpoints.length,
      labCount: unitLessons.filter((l) => (l.blocks ?? []).some((b) => b.kind === 'code' && b.run))
        .length,
      estimatedMinutes,
      itemIds: [
        ...unitLessons.map((l) => l.id),
        ...unitProblems.map((p) => p.id),
        ...unitCheckpoints.map((c) => c.id),
      ],
    });
  }

  appendToolkitArtifacts(courseId, toolkit, acc);

  const glossary = [...acc.glossaryMap.values()].sort((a, b) => a.term.localeCompare(b.term));
  const totalMinutes = acc.roadmap.reduce((sum, r) => sum + r.estimatedMinutes, 0);

  return {
    schema: 1,
    courseId,
    courseTitle,
    courseSummary: plainText(courseSummary),
    stats: {
      topics: acc.roadmap.length,
      lessons: acc.roadmap.reduce((sum, r) => sum + r.lessonCount, 0),
      problems: acc.roadmap.reduce((sum, r) => sum + r.problemCount, 0),
      checkpoints: acc.roadmap.reduce((sum, r) => sum + r.checkpointCount, 0),
      labs: acc.labsCatalog.length,
      flashcards: acc.flashcards.length,
      glossaryTerms: glossary.length,
      bugDrills: acc.bugDrills.length,
      examQuestions: acc.examBank.length,
      estimatedMinutes: totalMinutes,
      toolkitTools: countToolkitTools(toolkit),
    },
    flashcards: acc.flashcards,
    glossary,
    cheatsheet: {
      courseId,
      courseTitle,
      sections: acc.cheatSections,
      referenceDecks: toolkit?.referenceDecks ?? [],
    },
    bugDrills: acc.bugDrills,
    examBank: acc.examBank,
    labsCatalog: acc.labsCatalog,
    roadmap: acc.roadmap,
    orderedItems: acc.orderedItems,
    searchIndex: acc.searchIndex,
    toolkit,
  };
}

export function compilePackStudySuite({ course, chapters, pack, practice = [], toolkit = null }) {
  const practicesById = new Map(practice.map((ex) => [ex.meta.id, ex]));
  const problemsById = new Map((pack.problems ?? []).map((p) => [p.meta.id, p]));
  const units = chapters.map((chapter) => ({
    id: chapter.id,
    title: chapter.title,
    summary: chapter.summary,
    description: chapter.description,
    href: `chapters/${chapter.id}.html`,
    lessons: chapter.lessons ?? [],
    problems: (chapter.problems ?? []).map((problem) => {
      const ex = practicesById.get(problem.id);
      const reg = problemsById.get(problem.id);
      return {
        ...problem,
        summary: ex?.meta?.summary ?? reg?.meta?.summary ?? problem.narrative ?? '',
        difficulty: ex?.meta?.difficulty ?? reg?.meta?.difficulty ?? '',
      };
    }),
    checkpoints: chapter.checkpoints ?? [],
  }));
  return compileNormalizedStudyData({
    courseId: course.id,
    courseTitle: course.title,
    courseSummary: course.summary ?? '',
    units,
    toolkit,
  });
}

/** Resolves navigation, checkpoint passPct marks, and normalized chapter summaries for a course pack. */
export function buildCoursePackChapters({
  curriculum,
  pack,
  presentation,
  courseSource = null,
  chapterCheckpoints = [],
  icon = 'BookOpen',
}) {
  const [course] = curriculum.courses;
  const navigation = resolvePackNavigation({ course, courseSource, presentation, icon });
  const passPct = new Map(
    [...(courseSource?.checkpoint ? [courseSource.checkpoint] : []), ...chapterCheckpoints].map(
      ({ id, passPct: pct }) => [id, pct],
    ),
  );
  const mapCheckpoint = (checkpoint) =>
    passPct.has(checkpoint.id)
      ? { ...checkpoint, passPct: passPct.get(checkpoint.id) }
      : checkpoint;

  const reviewCurriculum = {
    ...curriculum,
    courses: curriculum.courses.map((entry) => ({
      ...entry,
      topics: entry.topics.map((topic) => ({
        ...topic,
        checkpoints: (topic.checkpoints ?? []).map(mapCheckpoint),
      })),
    })),
  };

  const chapters = buildReviewChapters(reviewCurriculum.courses[0], navigation, pack);

  return { course, navigation, chapters, reviewCurriculum };
}

/** Compiles the complete study suite directly from a TypeScript course pack's exports. */
export function compileCoursePackStudySuite({
  curriculum,
  pack,
  presentation,
  courseSource = null,
  chapterCheckpoints = [],
  practice = [],
  toolkit = null,
  icon = 'BookOpen',
}) {
  const { course, chapters } = buildCoursePackChapters({
    curriculum,
    pack,
    presentation,
    courseSource,
    chapterCheckpoints,
    icon,
  });
  return compilePackStudySuite({ course, chapters, pack, practice, toolkit });
}
