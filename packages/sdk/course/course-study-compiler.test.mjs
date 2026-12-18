import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { prepareCoursePackPages } from './course-pages.mjs';
import { buildCourseDataAsset } from './course-study-pages.mjs';
import {
  buildCoursePackChapters,
  compileCoursePackStudySuite,
  formatAnkiTsv,
} from './course-study-compiler.mjs';
import { runCoursePackCli } from './course-cli.mjs';
import { assembleCourseReviewClient } from '../scripts/build-course-client.mjs';

test('Anki keeps code syntax literal when importing flashcards as HTML', () => {
  const tsv = formatAnkiTsv({
    courseId: 'java',
    courseTitle: 'Java & Data',
    flashcards: [
      {
        front: 'List<Integer>\tkeys',
        back: 'left < right\r\nleft && right > 0',
        category: 'Code Anatomy',
        topicId: 'collections',
      },
    ],
  });
  expect(tsv).toBe(
    '#separator:tab\n#html:true\n#deck:Java & Data\n' +
      'List&lt;Integer&gt;  keys\tleft &lt; right<br>left &amp;&amp; right &gt; 0\tjava code-anatomy collections\n',
  );
});

test('generated course-review-client.js stays in sync with modular course-client/*.js', () => {
  const disk = readFileSync(new URL('./course-review-client.js', import.meta.url), 'utf8');
  expect(disk).toBe(assembleCourseReviewClient());
});

test('the study compiler, CLI and static site share course chapter normalization', ({
  onTestFinished,
}) => {
  const pack = { id: 'demo', apiVersion: 1, version: '1.0.0', displayName: 'Demo', problems: [] };
  const curriculum = {
    packId: 'demo',
    version: '1.0.0',
    courses: [
      {
        id: 'demo-course',
        title: 'Demo Course',
        summary: 'Summary',
        topics: [
          {
            id: 't1',
            title: 'Topic 1',
            problems: [],
            lessons: [
              {
                id: 'l1',
                title: 'Lesson 1',
                contentVersion: '1.0.0',
                blocks: [
                  { kind: 'prose', text: 'Intro' },
                  { kind: 'code', lang: 'go', code: 'x := 1', run: { expectedStdout: '1' } },
                ],
                book: { definition: { keyword: 'Demo', examples: ['x := 1'] } },
              },
            ],
            checkpoints: [
              {
                id: 'cp1',
                title: 'CP 1',
                contentVersion: '1.0.0',
                questions: [
                  {
                    id: 'q1',
                    prompt: 'Q?',
                    choices: [
                      { id: 'a', label: 'A', correct: true },
                      { id: 'b', label: 'B', correct: false },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
  };
  const presentation = {
    summary: 'Demo',
    accent: { c1: '#112233', c2: '#445566' },
    chapters: { t1: { description: 'First topic' } },
  };
  const coursePack = {
    curriculum,
    pack,
    presentation,
    chapterCheckpoints: [{ topicId: 't1', id: 'cp1', title: 'CP 1', passPct: 80 }],
  };
  const { chapters, reviewCurriculum } = buildCoursePackChapters(coursePack);
  expect(chapters[0].labs).toBe(1);
  expect(reviewCurriculum.courses[0].topics[0].checkpoints[0].passPct).toBe(80);
  const suite = compileCoursePackStudySuite(coursePack);
  expect(suite.stats.flashcards).toBe(1);
  expect(runCoursePackCli(coursePack, ['stats', '--json'])).toBe(0);

  const root = mkdtempSync(join(tmpdir(), 'linearbits-course-'));
  onTestFinished(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'package.json'), JSON.stringify({ version: pack.version }));
  prepareCoursePackPages({ ...coursePack, root, mode: 'site' });
  expect(readFileSync(join(root, 'preview/assets/course-data.js'), 'utf8')).toBe(
    buildCourseDataAsset(suite),
  );
});
