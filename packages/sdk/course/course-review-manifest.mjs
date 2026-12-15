export function createCourseReviewManifest({ pack, curriculum, practice, references }) {
  const topics = curriculum.courses.flatMap(({ topics }) => topics);
  const exercises = new Map(practice.map((exercise) => [exercise.meta.id, exercise]));
  const registrations = new Map((pack.problems ?? []).map((problem) => [problem.meta.id, problem]));
  const variants = new Map(
    (pack.variants ?? []).map(({ problemId, animations }) => [problemId, animations]),
  );

  return {
    schema: 1,
    packId: pack.id,
    lessons: topics.flatMap(({ lessons }) =>
      (lessons ?? []).map((lesson) => {
        const book = lesson.book ?? {};
        const notebook = lesson.notebookContent ?? {};
        const definition = book.definition ?? notebook.definition;
        const comic = book.comic ?? lesson.notebookComic ?? notebook.comic;
        const quiz = book.quiz ?? notebook.quiz?.questions;
        const assets = [
          ...(book.animation?.scene?.frames?.length >= 2 ? ['animate'] : []),
          ...(comic?.panels?.length ? ['comic'] : []),
          ...(definition?.keyword && definition.examples?.length ? ['definition'] : []),
          ...(book.doodles?.steps?.length ? ['doodles'] : []),
          ...(book.game ? ['game'] : []),
          ...(quiz?.length ? ['quiz'] : []),
        ];
        return { id: lesson.id, assets, similarIds: [...(book.similar ?? [])] };
      }),
    ),
    problems: topics.flatMap(({ problems }) =>
      problems.map((problem) => {
        const { id } = problem;
        const registration = registrations.get(id);
        const exercise = exercises.get(id);
        const study = registration?.study;
        const animationIds = variants.get(id) ?? (registration ? [registration.meta.id] : []);
        const assets = [
          ...(registration && exercise?.trace?.length >= 2 ? ['animate'] : []),
          ...(study?.brief?.statement?.trim() && study.brief.example ? ['brief'] : []),
          ...(study?.doodles && problem.doodles?.steps?.length ? ['doodles'] : []),
          ...(references[id]?.cases?.length ? ['reference'] : []),
          ...(problem.solutions?.some(({ code }) => code?.trim()) ? ['solution'] : []),
        ];
        return {
          id,
          owner: 'course',
          animationIds: [...animationIds],
          similarIds: [...(study?.similar ?? [])],
          assets,
        };
      }),
    ),
    checkpoints: topics.flatMap(({ checkpoints }) => (checkpoints ?? []).map(({ id }) => id)),
  };
}
