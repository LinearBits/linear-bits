export function buildReviewChapters(course, navigation, pack) {
  const chaptersById = new Map(navigation.chapters.map((chapter) => [chapter.id, chapter]));
  const problemsById = new Map((pack.problems ?? []).map(({ meta }) => [meta.id, meta.title]));

  return course.topics.map((topic) => {
    const chapter = chaptersById.get(topic.id);
    const lessons = topic.lessons ?? [];
    return {
      id: topic.id,
      title: chapter?.title ?? topic.title,
      summary: chapter?.summary ?? topic.summary ?? '',
      description: chapter?.description,
      lessons,
      problems: (topic.problems ?? []).map((problem) => ({
        ...problem,
        title: problemsById.get(problem.id) ?? problem.id,
      })),
      checkpoints: topic.checkpoints ?? [],
      labs: lessons.filter((lesson) =>
        lesson.blocks.some((block) => block.kind === 'code' && block.run),
      ).length,
    };
  });
}
