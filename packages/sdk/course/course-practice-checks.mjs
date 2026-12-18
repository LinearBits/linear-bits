import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createCourseReviewManifest } from './course-review-manifest.mjs';

function resolveJavaTool(tool) {
  const javaHome = process.env.JAVA_HOME;
  const candidates = [
    ...(javaHome ? [join(javaHome, 'bin', tool)] : []),
    `/opt/homebrew/opt/openjdk/bin/${tool}`,
    `/usr/local/opt/openjdk/bin/${tool}`,
    tool,
  ];
  return (
    candidates.find((candidate) => !candidate.startsWith('/') || existsSync(candidate)) ?? tool
  );
}

const JAVAC_BIN = resolveJavaTool('javac');
const JAVA_BIN = resolveJavaTool('java');

function run(command, args, cwd, input) {
  const result = spawnSync(command, args, { cwd, input, encoding: 'utf8', timeout: 60_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.replaceAll('\r\n', '\n');
}

export function checkCoursePractice({ pack, curriculum, practice, references, review }) {
  const topics = curriculum.courses.flatMap(({ topics }) => topics);
  const problems = topics.flatMap(({ problems }) => problems);
  const ids = new Set(problems.map(({ id }) => id));
  const lessons = topics.flatMap(({ lessons }) => lessons ?? []);
  const itemIds = new Set([...ids, ...lessons.map(({ id }) => id)]);
  if (review) {
    test('review manifest matches the course source and study assets', () => {
      assert.deepEqual(
        review,
        createCourseReviewManifest({ pack, curriculum, practice, references }),
      );
      for (const lesson of review.lessons) {
        assert.deepEqual(
          lesson.assets,
          ['animate', 'comic', 'definition', 'doodles', 'game', 'quiz'],
          lesson.id,
        );
        assert.ok(lesson.similarIds.length, `${lesson.id} needs related items`);
      }
      for (const problem of review.problems) {
        assert.deepEqual(
          problem.assets,
          ['animate', 'brief', 'doodles', 'reference', 'solution'],
          problem.id,
        );
        assert.deepEqual(problem.animationIds, [problem.id], problem.id);
        assert.ok(problem.similarIds.length, `${problem.id} needs related items`);
      }
    });
  }
  test('ships its practice statements, diagrams, references and links', () => {
    assert.ok(practice.length > 0);
    assert.deepEqual(new Set(practice.map(({ meta }) => meta.id)), ids);
    assert.deepEqual(new Set(pack.problems.map(({ meta }) => meta.id)), ids);
    assert.deepEqual(new Set(Object.keys(references)), ids);
    for (const lesson of lessons) {
      assert.ok(lesson.book?.definition?.keyword?.trim(), `${lesson.id} needs book.definition`);
      assert.ok(
        lesson.book?.definition?.examples?.length >= 1,
        `${lesson.id} needs definition examples`,
      );
      assert.ok(lesson.book?.comic?.panels?.length === 2, `${lesson.id} needs book.comic`);
      assert.ok(lesson.book?.quiz?.length >= 3, `${lesson.id} needs book.quiz`);
      assert.ok(
        lesson.book?.animation?.scene?.frames?.length >= 2,
        `${lesson.id} needs book.animation`,
      );
      assert.ok(lesson.book?.doodles?.steps.length >= 5, lesson.id);
      assert.ok(lesson.book?.game?.trim(), `${lesson.id} needs book.game`);
      assert.ok(lesson.book.similar?.length, lesson.id);
      for (const related of lesson.book.similar) assert.ok(itemIds.has(related), related);
    }
    for (const exercise of practice) {
      const { id } = exercise.meta;
      const client = pack.problems.find((problem) => problem.meta.id === id);
      const topic = topics.find(({ id }) => id === exercise.topicId);
      const installed = topic?.problems.find((problem) => problem.id === id);
      assert.ok(installed, id);
      assert.ok(exercise.similar.length > 0, id);
      assert.ok(
        exercise.similar.every((related) => related !== id && ids.has(related)),
        id,
      );
      assert.deepEqual(client.study.similar, exercise.similar, id);
      assert.deepEqual(
        client.study.brief,
        { statement: exercise.statement, example: exercise.sample },
        id,
      );
      assert.ok(
        exercise.trace.length >= 2 && exercise.trace.every((frame) => frame.rows.length),
        id,
      );
      assert.ok(references[id].cases.length >= 2, id);
      assert.equal(installed.doodles.steps.at(-1).scene.code, installed.solutions[0].code, id);
    }
  });
  for (const exercise of practice) {
    const { id } = exercise.meta;
    const { cases } = references[id];
    const [{ language, file, code }] = problems.find((problem) => problem.id === id).solutions;
    test(`reference solution for ${id}`, () => {
      const dir = mkdtempSync(join(tmpdir(), 'linear-practice-'));
      try {
        writeFileSync(join(dir, file), code);
        if (language === 'go') run('go', ['build', '-o', 'exercise', file], dir);
        if (language === 'java') run(JAVAC_BIN, [file], dir);
        const [command, ...args] = {
          go: [join(dir, 'exercise')],
          java: [JAVA_BIN, '-cp', dir, 'Main'],
          python: ['python3', file],
        }[language];
        for (const example of [exercise.sample, ...cases]) {
          assert.equal(run(command, args, dir, example.stdin), example.stdout, example.stdin);
        }
      } finally {
        rmSync(dir, { recursive: true });
      }
    });
  }
}
